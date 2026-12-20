import R from '@dimforge/rapier3d-compat'
import type {Effect,Entity,Match,Rule,Vec,WorldDef} from '../content/schema'
import {delta,euler,plane,vadd,yawQ} from '../kernel/math'
import {bottom,envelope,insideLathe,latheBounds,latheMesh,type Rotational} from '../content/lathe'
import {delayTicks,feedback} from './feedback'
import {World} from '../kernel/world'
import {walkIssue,residentSpace} from './residentSpace'
import {footSpace,planTransfer} from '../systems/transfer'
import type {Proposal} from './edits'
import {ensure} from './rehearse'

// Use the actual profile for placement checks. The space under the
// lip of a bowl is available, the bowl's central floor is solid.
function fittingClearance(w:World,entity:Entity,b:Rotational){
  const {r,min,max}=latheBounds(b),radial=Math.max(.95,1-.004/r),vertical=Math.max(.95,1-.008/(max-min)),mid=(max+min)/2
  const {vertices,indices}=latheMesh(b)
  for(let i=0;i<vertices.length;i+=3){
    vertices[i]*=radial;vertices[i+2]*=radial
    vertices[i+1]=(vertices[i+1]-mid)*vertical+mid
  }
  const profile=new R.TriMesh(vertices,indices)
  return w.physics.blocked(entity.p,profile,[entity.id],yawQ(entity.yaw??0))
}
// Shell/surface intersection cannot see one solid completely enclosed
// by another. Once it reports clear, a single interior sample per body
// distinguishes containment from disjoint volumes, including a hollow lip.
function buried(w:World,e:Entity){
  function inside(container:Entity,b:Rotational,item:Entity){
    const [u,v,t,s]=b.rotation?euler(b.rotation):yawQ(container.yaw??0)
    const [x,y,z]=delta(sample(item),container.p)
    const a=2*(t*y-v*z),c=2*(v*x-u*y),d=2*(u*z-t*x)
    return insideLathe(b,[x+s*a+t*d-v*c,y+s*d+u*c-t*a,z+s*c+v*a-u*d])
  }
  // For arbitrary origins use the axis midway between the two caps.
  function sample(o:Entity){
    const b=o.body!
    if(b.shape!=='lathe')return w.position(o.id)
    const [x,y,z,t]=b.rotation?euler(b.rotation):yawQ(o.yaw??0)
    return vadd(o.p,[2*(x*y-z*t),1-2*(x*x+z*z),2*(y*z+x*t)],(b.profile[0][0]+b.profile.at(-1)![0])/2)
  }
  const b=e.body!
  for(const o of w.def.entities){
    if(o.id===e.id||!o.body)continue
    if(b.shape==='lathe'&&inside(e,b,o)||o.body.shape==='lathe'&&inside(o,o.body,e))return o.id
  }
}
export function cost(d:WorldDef){
  let dynamic=0,props=0,slots=0,zones=0,subjects=1
  for(const e of d.entities){
    if(e.body?.mode==='dynamic')dynamic++
    if(e.view&&!e.view.asset)props++
    if(e.seat)slots+=e.seat.slots.length
    if(e.zone)zones++
    if(e.body&&e.body.mode!=='fixed'&&!e.slide)subjects++
  }
  return {dynamic,props,slots,zonePairs:zones*subjects}
}
function writes(op:Effect){
  switch(op.op){
    case 'season':return {key:'world/season',value:op.value}
    case 'weather':return {key:'world/weather',value:op.mode+':'+String(op.seconds??2.4)}
    case 'gate':return {key:'gate/'+op.entity,value:op.mode}
    case 'flag':return {key:'state/'+op.key,value:op.value}
    case 'increment':return {key:'state/'+op.key,value:'increment'}
    case 'measure':return {key:'state/'+op.key,value:'measure/'+op.keep+'/'+op.field}
  }
}
type Filter=NonNullable<Match['where']>[string]
function intersects(x:Filter,y:Filter){
  if(typeof x!=='object'&&typeof y!=='object')return x===y
  const range=(v:Filter)=>typeof v==='number'?{gte:v,lte:v}:typeof v==='object'?v:null
  const a=range(x),b=range(y)
  return a&&b&&(a.gte??-Infinity)<=(b.lte??Infinity)&&(b.gte??-Infinity)<=(a.lte??Infinity)
}
function overlap(a:Match,b:Match){
  if(a.type!==b.type||a.subject&&b.subject&&a.subject!==b.subject||
    a.target&&b.target&&a.target!==b.target||a.origin&&b.origin&&a.origin!==b.origin)return false
  return Object.entries(a.where??{}).every(([key,v])=>!b.where||!Object.hasOwn(b.where,key)||intersects(v,b.where[key]))
}

// A rule in another pack may depend on the same flag or door. Match the
// runtime's delay rounding, wildcard filters and mutually exclusive guards.
export function rules(d:WorldDef,touched:Set<string>){
  const changed=d.rules.filter(r=>touched.has(r.id))
  if(!changed.length)return []
  // Compare only different effects on the same resource at the same
  // offset from one event. Hundreds of independent devices often share
  // one topic but write entirely disjoint state.
  type Value=NonNullable<ReturnType<typeof writes>>['value']
  const targets=new Map<string,Map<Value,Rule[]>>()
  const pending:{r:Rule;key:string;value:Value;values:Map<Value,Rule[]>}[]=[]
  for(const r of d.rules)for(const op of r.do){
    const output=writes(op)
    if(!output)continue
    const {key,value}=output,resource=r.on.type+'/'+delayTicks(r)+'/'+key
    let values=targets.get(resource)
    if(!values)targets.set(resource,values=new Map())
    const writers=values.get(value)
    if(writers)writers.push(r)
    else values.set(value,[r])
    if(touched.has(r.id))pending.push({r,key,value,values})
  }
  for(const {r,key,value,values} of pending){
    if(values.size===1)continue
    for(const [otherValue,writers] of values)if(value!==otherValue)for(const other of writers){
      if(!overlap(r.on,other.on))continue
      if(r.when&&other.when?.key===r.when.key&&other.when.equals!==r.when.equals)continue
      ensure(false,'rule-conflict',{key,ids:[r.id,other.id],sources:[d.index[r.id],d.index[other.id]]})
    }
  }
  return feedback(d,changed)
}

function checkSeats(w:World,e:Entity){
  if(!e.seat||e.body?.shape!=='box')return []
  const [sx,sy,sz]=e.body.size
  return e.seat.slots.map((slot,i)=>{
    const id=e.id+'.'+slot.id
    const [x,y,z]=slot.at
    ensure(Math.abs(y-sy/2)<.03&&Math.abs(x)<sx/2&&Math.abs(z)<sz/2,'seat-surface',{id})
    for(const other of e.seat!.slots.slice(0,i))
      ensure(plane(slot.at,other.at)>=.38,'seat-spacing',{id,other:e.id+'.'+other.id})
    const {p,yaw}=w.seats.resolve(id)!
    const floor=w.physics.support(p,.16,.16,[e.id])
    ensure(floor&&Math.abs(p[1]-floor.y)<.085,'seat-height',{id,p,floor})
    const exit=planTransfer(w.physics,{p,yaw,pitch:0},'stand',e.id,id,p,yaw)
    ensure(exit,'seat-blocked',{id,p})
    const enter=planTransfer(w.physics,{p:exit.via,yaw,pitch:0},'sit',e.id,id,p,yaw)
    ensure(enter,'seat-blocked',{id,p})
    return {id,p,yaw,approach:exit.via}
  })
}
export function space(w:World,entity:Entity,previous?:Entity){
  const p=w.physics,{id,body}=entity,point=entity.p
  // Stored children belong to the physical envelope of their carrier.
  // After ejection they are individually checked like any free body.
  const slot=p.stored.get(id)
  if(slot)return {id,carrier:slot.carrier}
  p.ensure(point)
  const edge=p.outside(point)
  ensure(!edge,'outside',{id,edge,point})
  if(!body){
    if(entity.resident)return residentSpace(w,entity,previous)
    if(entity.anchor){
      const landing=footSpace(p,point)
      ensure(landing,'anchor-blocked',{id,point})
      return {id,landing}
    }
    return {id}
  }
  // Ignore the object's own collider. A four millimetre tolerance admits
  // numerical noise at a shared floor plane, without admitting wall contacts.
  const hit=(body.shape==='lathe'?fittingClearance(w,entity,body):
    body.shape==='box'?p.box(point,body.size,[id],entity.yaw??0,false,-.004):
    p.blocked(point,new R.Ball(Math.max(.001,body.radius-.004)),[id]))||buried(w,entity)
  ensure(!hit,'space-conflict',{id,point,blockedBy:hit,source:hit?w.def.index[hit]:undefined})
  const foot=vadd(point,[0,bottom(body),0])
  const floor=p.support(foot,.14,body.mode==='dynamic'?8:.1,[id])
  // The slab physically carrying the spawn can be the bottom of a new
  // world. It still has to pass the overlap and landing checks. Never
  // exempt other props, vehicles, seats or unrelated floating platforms.
  if(!floor&&body.mode==='fixed'&&body.shape==='box'&&!entity.seat&&
     w.def.index[id].pack===w.def.index[w.def.spawn].pack){
    const spawn=w.defs.get(w.def.spawn)!.p
    p.ensure(spawn)
    const support=p.support(spawn,.16,.38)
    if(support?.id===id&&Math.abs(support.y-spawn[1])<.38)
      return {id,supports:w.def.spawn,seats:[]}
  }
  ensure(floor,'unsupported',{id,foot})
  const seats=checkSeats(w,entity)
  return {id,floor,seats}
}

export function blocksTravel(w:World,base:WorldDef,changed:Entity[]){
  // Never turn an existing usable arrival into a blocked one. Older packs
  // may already contain unsuitable anchors, so only compare nearby changes.
  const bodies=changed.filter(e=>e.body||e.resident)
  if(!bodies.length)return
  let old:World|undefined
  try{
    for(const anchor of w.anchors){
      if(!anchor.anchor?.travel&&anchor.id!==w.def.spawn)continue
      const p:Vec=anchor.p
      if(!bodies.some(e=>plane(p,e.p)<8&&Math.abs(p[1]-e.p[1])<7))continue
      w.physics.ensure(p)
      if(footSpace(w.physics,p))continue
      old??=new World(base)
      old.physics.ensure(p)
      ensure(!footSpace(old.physics,p),'anchor-blocked',{id:anchor.id,point:p,source:w.def.index[anchor.id]})
    }
  }finally{old?.dispose()}
}

/** An object authored later can stand on a platform without a logical
 * reference to it. Undoing or moving that platform must not strand it.
 * Compare real old and new contacts, not just the existence of a floor
 * several metres below a loose item. */
export function retainedSupport(w:World,base:WorldDef,touched:Set<string>){
  const supports=base.entities.filter(e=>touched.has(e.id)&&e.body?.mode==='fixed')
  const solids=[...supports,...w.def.entities.filter(e=>touched.has(e.id)&&e.body?.mode==='fixed')]
  if(!solids.length)return
  const ids=new Set(supports.map(e=>e.id))
  let old:World|undefined
  try{
    for(const e of w.def.entities){
      const {body,id}=e
      if(!base.index[id]||!e.resident&&(touched.has(id)||!body||body.mode==='kinematic'||body.rotation))continue
      // A later solid can block the middle of a previously clear circuit.
      // Only revisit nearby routes and never veto an unrelated legacy defect.
      const walk=e.resident?.walk
      if(walk){
        const reach=Math.max(...walk.map(p=>plane(p,e.p)))+.4
        if(solids.some(s=>plane(s.p,e.p)<reach+Math.hypot(...envelope(s.body!))/2)){
          const issue=walkIssue(w,e,walk)
          if(issue&&!walkIssue(old??=new World(base),e,walk))throw issue
        }
      }
      const foot=body?vadd(e.p,[0,bottom(body),0]):e.p
      if(!supports.some(s=>{
        const b=s.body!
        return plane(foot,s.p)<(b.shape==='ball'?b.radius:Math.hypot(...envelope(b))/2)+.05
      }))continue
      old??=new World(base)
      old.physics.ensure(foot)
      const was=old.physics.support(foot,.034,.034,[id])
      if(!was||!ids.has(was.id))continue
      w.physics.ensure(foot)
      const now=w.physics.support(foot,.034,.034,[id])
      ensure(now&&Math.abs(now.y-was.y)<.035,'support-conflict',{id,foot,other:was.id,source:w.def.index[id]})
    }
  }finally{old?.dispose()}
}
export function diagnose(base:WorldDef,candidate:WorldDef,touched:Set<string>,budget:Proposal['budget']){
  const before=cost(base),after=cost(candidate)
  for(const key of Object.keys(after) as (keyof typeof after)[]){
    const limit=budget?.[key]
    ensure(limit===undefined||after[key]<=limit,'cost-budget',{key,limit,actual:after[key],previous:before[key]})
  }
  const warnings=rules(candidate,touched)
  const changed=candidate.entities.filter(e=>touched.has(e.id))
  const targets=new Set(touched)
  for(const e of [...base.entities,...changed])if(touched.has(e.id)){
    for(const slot of e.seat?.slots??[])targets.add(e.id+'.'+slot.id)
  }
  const edits=[...targets].map(id=>({
    id,before:base.index[id]??null,after:candidate.index[id]??null,
    referencedBy:[...new Set([...(base.refs[id]??[]),...(candidate.refs[id]??[])])]
  }))
  // Keep streaming and Rapier's broad-phase queries out of the replay world.
  const probe=new World(candidate)
  try{
    const placements=changed.map(e=>space(probe,e,e.resident?base.entities.find(row=>row.id===e.id):undefined))
    blocksTravel(probe,base,changed)
    retainedSupport(probe,base,touched)
    return {cost:{before,after},edits,placements,warnings}
  }finally{probe.dispose()}
}
