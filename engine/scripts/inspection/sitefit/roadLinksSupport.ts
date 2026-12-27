// SPDX-License-Identifier: MIT
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {z} from 'zod'
import type {XZ} from '../../../src/content/roads'
import type {Vec} from '../../../src/content/schema'
import type {RoadPlanner} from '../../../src/systems/roadPlanner'
import {gradeHit,roadSupport} from './roadSupport'
import {mm,separation,type Axis,type Joint,type Pin} from './roadLinksGeometry'

const sourceRow=z.object({id:z.union([z.number().int(),z.string()]),part:z.number().int().nonnegative(),
  tags:z.record(z.string(),z.string()),xy:z.array(z.tuple([z.number(),z.number()])).min(2)})
type Row=z.infer<typeof sourceRow>
type Table='roads'|'context_roads'
type Source={id:Row['id'];part?:number;scope:Table|'navigation';layer?:number;
  candidates?:{scope:Table;deviation:number}[];tags?:Record<string,string>;
  note?:'author-axis'|'no-source'|'source-mismatch'|'unknown-layer'|'ambiguous-source'}
const active=(v?:string)=>!!v&&v!=='no'

// Symmetric vertex-to-polyline deviation distinguishes clips with the
// same OSM part and one shared endpoint. Source XY is east/north.
function deviation(a:XZ[],b:XZ[]){
  const directed=(u:XZ[],v:XZ[])=>Math.max(...u.map(([x,z])=>{
    let best=Infinity
    for(let i=1;i<v.length;i++){
      const [e,n]=v[i-1],dx=v[i][0]-e,dz=v[i][1]-n
      const t=Math.max(0,Math.min(1,((x-e)*dx+(z-n)*dz)/(dx*dx+dz*dz||1)))
      best=Math.min(best,Math.hypot(x-e-t*dx,z-n-t*dz))
    }
    return best
  }))
  return mm(Math.max(directed(a,b),directed(b,a)))
}

// The archive preserves the original id + part. It is the authority for
// bridge/tunnel intent, not for present-day coordinates. Profile edits and
// signed approaches can move a vertex without renaming that road.
export function roadSources(path:string|URL=new URL('../../../../src/campus/terrain74/inputs/geo/base.json',import.meta.url)){
  const raw=readFileSync(path)
  const doc=z.object({roads:z.array(sourceRow),context_roads:z.array(sourceRow).optional()}).parse(JSON.parse(raw.toString()))
  const byId=new Map<string,{row:Row;scope:Table}[]>()
  for(const scope of ['roads','context_roads'] as const)for(const r of doc[scope]??[]){
    const key=r.id+'.'+r.part
    const rows=byId.get(key)??[]
    if(rows.some(q=>q.scope===scope))throw Error('Duplicate source road '+scope+'/'+key)
    rows.push({row:r,scope})
    byId.set(key,rows)
  }
  const identify=(road:Axis):Source=>{
    const key=road.id,rows=byId.get(key)
    if(!rows)return {id:key,scope:'navigation',note:key.startsWith('hs.')?'author-axis':'no-source'}
    const line=[road.edges[0].a,...road.edges.map(e=>e.b)]
    const candidates=rows.map(({row,scope})=>({scope,deviation:deviation(line,row.xy.map(([x,y])=>[x,-y]))}))
      .sort((a,b)=>a.deviation-b.deviation)
    const [best,next]=candidates
    const {id,part,tags}=rows.find(q=>q.scope===best.scope)!.row
    // Decline a tie or a remote namesake instead of picking by table order.
    if(next&&next.deviation<=Math.max(.025,2*best.deviation))
      return {id:key,scope:'navigation',note:'ambiguous-source',candidates}
    if(best.deviation>32||tags.highway&&tags.highway!==road.type)
      return {id:key,scope:'navigation',note:'source-mismatch',candidates}
    const layer=tags.layer!==undefined?Number(tags.layer):active(tags.bridge)||active(tags.tunnel)?NaN:0
    const source={scope:best.scope,id,part,tags,candidates}
    return Number.isInteger(layer)?{...source,layer}:{...source,note:'unknown-layer'}
  }
  return {identify,sha256:createHash('sha256').update(raw).digest('hex')}
}

export const gate={reachM:2,stepM:.25,gradeM:.235,routeM:.38}
type Hit={id:string;y:number}
const opt={walkClearance:true}
const same=(a:string,b?:string)=>b===a||b!==undefined&&a===b+'.0'
const level=(k:string)=>k.startsWith('surface.ground.')||k.startsWith('surface.garden-ridge.')||
  k.startsWith('surface.roadbed-')||k.startsWith('surface.land.')||k.startsWith('surface.floor.')
const face=({id,y}:Hit)=>({id,y:mm(y)})

// SurfaceData.levels() coalesces hits less than 5 mm apart. At a dry
// survey apron it retains the higher sheet, which may be the original
// ground. Use only that surviving ground contact, never an arbitrary
// nearby floor, a lower bed or a synthetic navigation deck.
export function mergedGround(layers:Hit[],signedY:number){
  return layers.find(q=>q.id.startsWith('surface.ground.')&&q.y>=signedY&&q.y-signedY<.005)
}

/** Keep the physical sheet, navigation's preferred level and the source
 * owner separate. Never give a lower crossing the height of a deck
 * sampled at the same XZ. A roof overhead is not a road deck. */
export function roadProbe(planner:RoadPlanner){
  const s=planner.data,g=planner.roads,relief=s.layers?.relief
  const viaduct=new Set(s.layers?.viaduct?.axes.map(a=>a.id))
  const span=relief?.spec.span
  const axes=new Map(g.meta.roads.map(r=>[r[0],r[4]]))
  // The signed slab can replace the old bed at a dry bridge end. Only
  // roads sharing that precise terminal may follow it onto the apron.
  function approach(id:string,way:string,xz:XZ){
    const a=axes.get(id),b=axes.get(way)
    return !!a&&!!b&&[a[0],a.at(-1)!].some(p=>separation(p,xz)<=gate.reachM+1e-6&&
      [b[0],b.at(-1)!].some(q=>separation(p,q)<1e-6))
  }
  const owner=(id:string)=>{
    const site=relief?.entries?.sites.get('relief-steps-'+id.split('.')[0])
    if(site&&/bridge\.py#|#(?:path_)?deck$/.test(site.source))return site.host
    if(id===span?.way)return span.key
    if(viaduct.has(id))return 'navigation.viaduct'
    const c=g.meta.crossings.find(c=>same(id,c.id))
    if(c)return 'ground.bridge.'+c.id
  }
  function sample(id:string,[x,z]:XZ){
    const grid=g.cell(x,z),inside=grid>=0&&s.inBounds(x,z)
    if(!inside)return {issue:'outside',levels:[],walk:false,floor:undefined}
    const layers=s.levels(x,z),raw=roadSupport(s,x,z)
    const signed=g.survey?.(x,z),upper=g.upper(x,z)
    // Older mounts predate signed crossings and expose only their own spans.
    const bridge=typeof g.crossingAt==='function'?g.crossingAt(x,z):g.bridge(x,z)
    const deck=signed?.way??bridge??(span&&layers.some(q=>q.id===span.key)?span.way:
      upper!==undefined?'navigation.viaduct':undefined)
    const own=same(id,deck)||deck==='navigation.viaduct'&&viaduct.has(id)
    const upperY=upper??raw.y,bed=s.height(x,z)
    const lower=gradeHit(layers.filter(h=>level(h.id)),bed)
    const preferred=layers.find(h=>h.id===raw.id&&!h.id.includes('roof')&&Math.abs(h.y-raw.y)<.005)
    const nearest=deck==='navigation.viaduct'?gradeHit(layers.filter(h=>h.id.includes('deck')),upperY):undefined
    const merged=!preferred&&signed&&signed.id===raw.id&&!s.isWet(x,z)?
      mergedGround(layers,signed.y):undefined
    const projected=nearest??preferred??merged
    // At a bridge end the apron may itself occupy the former ground
    // level. Never invent a separate lower floor without a real contact.
    const apron=!own&&!!signed&&signed.isBridge!==false&&!s.isWet(x,z)&&!lower&&
      approach(id,signed.way,[x,z])
    const foreign=!!deck&&!own&&!apron&&signed?.isBridge!==false
    const useLower=foreign&&lower&&Math.abs(lower.y-upperY)>.005
    const chosen=useLower?lower:projected
    const y=chosen?.y,nav=planner.surfaceAt(x,z),walk=planner.allowed(grid,opt)
    const issue=!chosen?'no-contact':foreign&&!lower?'unassigned-deck':
      s.isWet(x,z)&&(!own||!deck)?'wet':y!==undefined&&Math.abs(nav-y)>=gate.routeM?'planner-level':undefined
    return {levels:layers.map(face),floor:chosen&&face(chosen),bed:mm(bed),plannerY:mm(nav),deck,
      ...(deck?{own,apron,upperY:mm(upperY)}:{}),issue,walk,rawCost:g.at(x,z),footOnly:g.footOnly(x,z),
      riding:planner.allowed(grid,{riding:true,wide:true})}
  }
  type Sample=ReturnType<typeof sample>
  function strip(a:XZ,b:XZ,point:(t:number)=>XZ,take:(p:XZ)=>Sample,length:number){
    const count=Math.max(1,Math.ceil(length/gate.stepM))
    let last:Sample|undefined,jump=0,issue:string|undefined,at:XZ|undefined,walk=true
    for(let i=0;i<=count;i++){
      const p=i===0?a:i===count?b:point(i/count),q=take(p)
      if(last?.floor&&q.floor)jump=Math.max(jump,Math.abs(last.floor.y-q.floor.y))
      if(q.issue&&!issue){issue=q.issue;at=p.map(mm) as XZ}
      if(!q.walk)walk=false
      last=q
    }
    const from:Vec=[a[0],0,a[1]],to:Vec=[b[0],0,b[1]]
    const clear=walk&&planner.clear(from,to,opt)&&planner.clear(to,from,opt)
    return {jump:mm(jump),issue,at,clear,finish:last?.floor}
  }
  function inspect(road:Axis,p:Pin){
    const anchor=sample(road.id,p.xz)
    const arms=[-1,1].flatMap(dir=>{
      const run=Math.min(gate.reachM,road.closed?road.length/2:dir<0?p.m:road.length-p.m)
      if(run<.001)return []
      const at=(t:number)=>{
        const m=p.m+dir*t*run
        return road.at(road.closed?(m+road.length)%road.length:m)
      }
      const end=at(1),check=strip(p.xz,end,at,xz=>sample(road.id,xz),run)
      return [{dir,xz:end.map(mm) as XZ,...check}]
    })
    return {...p,anchor,arms}
  }
  // A gap has no owner by definition. Do not use a connector on a foreign
  // sheet just because a nearby lobe of that deck reaches the same XZ.
  function across(q:Joint){
    const a=q.a.xz,b=q.b.xz
    if(q.kind!=='near'||q.parallel)return
    const at=(t:number):XZ=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
    return strip(a,b,at,xz=>sample('',xz),q.gap)
  }
  return {owner,sample,inspect,across}
}

type Probe=ReturnType<typeof roadProbe>
type Side=ReturnType<Probe['inspect']>
type Strip=ReturnType<Probe['across']>
function outward(p:Side,q:Side){
  if(!p.end)return true
  const o=p.arms[0]?.xz
  if(!o)return false
  const [x,z]=p.xz,[u,v]=q.xz
  return (x-o[0])*(u-x)+(z-o[1])*(v-z)>=.8*separation(p.xz,q.xz)*separation(o,p.xz)
}

// Decisions describe the topology a contributing author should inspect.
// They grant no connection to the runtime graph, and no vehicle permission.
export function decide(q:Joint,a:Side,b:Side,s:Source,t:Source,span?:Strip){
  const x=a.anchor,y=b.anchor,ys=x.floor?.y,yt=y.floor?.y
  const dy=ys!==undefined&&yt!==undefined?mm(yt-ys):undefined
  const different=s.layer!==undefined&&t.layer!==undefined&&s.layer!==t.layer
  const shared=a.vertex!==undefined&&b.vertex!==undefined
  const declaredUpper=different?(Number(s.layer)>Number(t.layer)?a.id:b.id):undefined
  const terminal=(p:Side,r:Source)=>r.layer===0||!!p.end
  const transition=different&&shared&&terminal(a,s)&&terminal(b,t)
  const unresolved=(s.layer===undefined&&!!t.layer)||(t.layer===undefined&&!!s.layer)
  const flat=(p:Side)=>p.arms.length>0&&p.arms.every(i=>!i.issue&&i.jump<=gate.gradeM&&i.clear)
  const failures=[...new Set([x.issue,y.issue,span?.issue,
    (s.note==='no-source'||t.note==='no-source')&&'no-source',
    (s.note==='ambiguous-source'||t.note==='ambiguous-source')&&'ambiguous-source',
    (s.note==='source-mismatch'||t.note==='source-mismatch')&&'source-mismatch',
    (s.note==='unknown-layer'||t.note==='unknown-layer'||unresolved)&&'unknown-layer',
    different&&!transition&&q.kind!=='near'&&dy!==undefined&&Math.abs(dy)<.005&&'same-height-on-different-layers',
    !x.walk||!y.walk?'blocked-cell':undefined,
    (!flat(a)||!flat(b))&&'approach-check',
    span&&!span.clear&&'gap-cells',
    span&&span.jump>gate.gradeM&&'gap-step',
    dy!==undefined&&q.gap<=.05&&Math.abs(dy)>gate.gradeM&&'contact-step'
  ].filter((v):v is string=>!!v))]
  const trace={dy,declaredUpper,shared,failures}
  const select=(state:'shared'|'parallel'|'overlap'|'separate'|'review'|'gap'|'near',reason:string)=>
    ({...trace,state,reason})
  if(q.kind==='overlap')return select('overlap',a.id===b.id?'self-return':'coincident-run')
  if(q.parallel)return select('parallel','side-by-side')
  if(different&&!transition){
    if(!shared)return select('separate','source-levels')
    return select('review','midspan-level-change')
  }
  if(dy!==undefined&&Math.abs(dy)>gate.gradeM&&q.gap<=.05)return select('separate','different-floors')
  if(q.kind==='near'){
    if(outward(a,b)&&outward(b,a))return select('gap',q.gap<=.05?'survey-offset':'endpoint-gap')
    return select('near','off-axis')
  }
  if(!shared)return select('review','intersection-without-node')
  if(failures.length)return select('review','shared-node-check')
  return select('shared',transition?'signed-end-transition':'common-vertex')
}
