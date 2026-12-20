// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import {z} from 'zod'
import type {Vec} from '../content/schema'
import {insideLathe} from '../content/lathe'
import type {World} from '../kernel/world'
import {ITEM as itemGroup} from '../kernel/physics'
import {clamp,delta,forward,rot,vadd,vec,xyz,yawQ} from '../kernel/math'
import {rotateBy} from '../systems/handPose'

const coord=z.number().min(-100000).max(100000)
const length=z.number().min(.01).max(12)
export const placementSchema=z.strictObject({
  schema:z.literal(1).optional(),
  at:z.tuple([coord,coord,coord]).optional().describe('World X, approximate support Y, Z in metres'),
  forward:z.number().min(0).max(100000).optional().describe('Horizontal metres ahead of the player. Default 2. Omit when using at.'),
  shape:z.enum(['sphere','box']).optional(),
  size:z.tuple([length,length,length]).optional().describe('Box full lengths X, Y, Z in metres'),
  radius:z.number().min(.005).max(6).optional().describe('Sphere radius in metres. Default 0.15.'),
  yaw:coord.optional().describe('Object rotation about +Y in radians. Default 0.')
})
const request=placementSchema
  .refine(q=>!q.at||q.forward===undefined,'Choose at or forward')
  .refine(q=>q.shape==='box'?!!q.size&&q.radius===undefined:!q.size,'A box needs size only. A sphere takes radius only.')

type Footprint={at:Vec;id:string|null;y:number|null;slope:number|null}
type Hit={id:string;point:Vec;normal:Vec;slope:number}
type Top=[string,number,number,number,number,number,number]
type Failure='outside'|'unloaded'|'unsupported'|'occupied'|'edge'|'slope'|'uneven'|'submerged'
// A people-only stair ramp
// must never appear to carry an object above the actual tread.
const search=.5,level=.001,limit=8
const degrees=([,y]:Vec)=>Math.acos(clamp(y,-1,1))*180/Math.PI

// Inspect the whole projected rectangle, including a neighbouring tile at
// the edge. A decoded atlas or a disconnected deck alone proves no coverage.
// Fully cut tiles (e.g. a permanent slab) may have no ground collider at all.
function coverage(w:World,at:Vec,rx:number,rz:number){
  const stream=w.physics.stream
  if(!stream)return
  const {data,active}=stream,h=data.shape,[x,,z]=at
  if(!data.inBounds(x-rx,z-rz)||!data.inBounds(x+rx,z+rz))return {reason:'outside' as const}
  for(let i=Math.floor((x-rx)/h.tile);i<=Math.floor((x+rx)/h.tile);i++)
    for(let j=Math.floor((z-rz)/h.tile);j<=Math.floor((z+rz)/h.tile);j++){
      const key=i*65536+j,suffix=i+'.'+j,ground='surface.ground.'+suffix
      if(!active.has(ground)){
        const firstX=(i*h.tile-h.x)/h.step,firstZ=(j*h.tile-h.z)/h.step,n=h.tile/h.step
        for(let b=firstZ;b<firstZ+n;b++)for(let a=firstX;a<firstX+n;a++)
          if(!data.omitted(b*(data.cols-1)+a))return {reason:'unloaded' as const,missing:ground}
      }
      const trunk='surface.trunk.'+suffix
      if(data.forest.has(key)&&!active.has(trunk))return {reason:'unloaded' as const,missing:trunk}
      for(const row of data.pages.get(key)??[]){
        if(active.has(row.key))continue
        // A fully retired page is absent by design. Do not decode anything
        // here, not even to decide whether a distant tile could be empty.
        const retired=data.layers?.cuts?.all.some(s=>s.physical.some(r=>r.id===row.key&&
          r.drop.reduce((n,[,count])=>n+count,0)===r.faces))
        if(!retired)return {reason:'unloaded' as const,missing:row.key}
      }
    }
}

function describe(w:World,id:string,point:Vec){
  const e=w.defs.get(id),body=e?.body,stream=w.physics.stream
  const atlas=w.def.atlas,page=stream?.active.has(id)?stream.data:undefined,layer=page?.layers?.source(id)
  const source=w.def.index[id]??(page&&atlas?{pack:null,map:w.def.id,file:layer?.path??atlas.contact.path,
    pointer:'/tiles/'+page.cell(point[0],point[2]),origin:atlas.source}:null)
  const mode=id==='player'?'player' as const:body?.mode??'fixed'
  const size:Vec|undefined=body?.shape==='box'?body.size:body?.shape==='ball'?[2*body.radius,2*body.radius,2*body.radius]:undefined
  const bodyPose=w.physics.object(id)
  const p=bodyPose?w.physics.p(id):e?.p
  const velocity=bodyPose?w.physics.velocity(id):undefined
  return {id,pack:source?.pack??null,source,mode,material:w.surfaceAt(id,point),point,p,size,velocity,
    ...page&&{page:{id,layer:layer?.name,sha256:layer?.sha256??atlas?.contact.sha256}}}
}

// Candidate for a base-manifest lookup, never proof of registration.
// A runtime may include additional packs absent from the published base.
function gamekit(w:World,hit:Hit|null,hx:number,hz:number,yaw:number){
  const e=hit&&w.defs.get(hit.id),b=e?.body
  if(!hit||!e||e.seat||!b||b.mode!=='fixed'||b.shape!=='box'||b.rotation||Math.min(b.size[0],b.size[2])<.75)
    return {status:'ineligible' as const,top:null}
  const [x,y,z]=e.p,[sx,sy,sz]=b.size
  const top:Top=[e.id,x,y+sy/2,z,sx/2,sz/2,e.yaw??0]
  // A round prop is checked as its enclosing square by the offline tool.
  const dx=hit.point[0]-x,dz=hit.point[2]-z,c=Math.cos(top[6]),s=Math.sin(top[6])
  const co=Math.abs(Math.cos(top[6]-yaw)),si=Math.abs(Math.sin(top[6]-yaw))
  const fits=Math.abs(hit.point[1]-top[2])<=.002&&Math.abs(c*dx-s*dz)+co*hx+si*hz<=top[4]&&
    Math.abs(s*dx+c*dz)+si*hx+co*hz<=top[5]
  return {status:'unverified' as const,top,fits}
}

function sample(w:World,fixed:R.Collider[],at:Vec):Hit|null{
  const [x,y,z]=at
  // Start just outside the inclusive search interval, never exactly on
  // a top face (which can give a zero-time hit with no usable normal).
  const reach=search+.002
  const ray=new R.Ray({x,y:y+reach,z},{x:0,y:-1,z:0})
  let best:Hit|null=null,dist=Infinity
  for(const c of fixed){
    const h=c.castRayAndGetNormal(ray,2*reach,true)
    if(!h||h.normal.y<=0)continue
    const id=w.physics.id(c),e=w.defs.get(id),b=e?.body
    // Recover the authored top exactly after a successful Rapier hit.
    // Do not round a terrain triangle or substitute a different floor.
    const measured=y+reach-h.timeOfImpact
    const top=e&&b?.shape==='box'&&!b.rotation?e.p[1]+b.size[1]/2:undefined
    const height=top!==undefined&&Math.abs(measured-top)<.0002?top:measured
    const d=Math.abs(height-y)
    if(d>search+1e-5||d>dist+1e-5||best&&Math.abs(d-dist)<=1e-5&&id>=best.id)continue
    const normal=vec(h.normal)
    best={id,point:[x,height,z],normal,slope:degrees(normal)}
    dist=d
  }
  return best
}

/** Inspect only live colliders. No commands, stepping, teleportation, model
 * loads or mutation of the contact stream. Returned data owns every vector. */
export function placement(w:World,raw:unknown={}){
  const q=request.parse(raw),p=w.physics
  const at=q.at??vadd(w.actor.p,forward(w.actor.yaw),q.forward??2),yaw=q.yaw??0
  const r=q.radius??.15,shape=q.shape??'sphere',sphere=shape==='sphere'
  const size:Vec=q.size??[r*2,r*2,r*2]
  const [hx,hy,hz]=size.map(n=>n/2),c=Math.cos(yaw),s=Math.sin(yaw)
  const rx=sphere?r:Math.abs(c)*hx+Math.abs(s)*hz,rz=sphere?r:Math.abs(c)*hz+Math.abs(s)*hx
  const footprint:Footprint[]=[],blockers:ReturnType<typeof describe>[]=[]
  let hit:Hit|null=null
  const finish=(reason?:Failure,center:Vec|null=null,missing?:string)=>{
    const support=hit&&{...describe(w,hit.id,hit.point),normal:hit.normal,slope:hit.slope,water:p.waterAt(hit.point)}
    const status:'clear'|'blocked'|'unknown'=reason==='unloaded'?'unknown':reason?'blocked':'clear'
    return structuredClone({schema:1,map:w.def.id,version:w.def.version,tick:w.state.tick,ok:!reason,status,reason,missing,
      at,shape,size,radius:sphere?r:undefined,yaw,center,support,gamekit:gamekit(w,hit,hx,hz,sphere?0:yaw),footprint,blockers})
  }
  if(Math.abs(at[0])+rx>100000||Math.abs(at[2])+rz>100000)return finish('outside')
  const area=coverage(w,at,rx,rz)
  if(area)return finish(area.reason,null,area.missing)
  const fixed=new Set<R.Collider>()
  const add=(o:R.Collider)=>{
    // Reserved seats still have a body parent, even while pinned.
    if(!o.parent()&&o.isEnabled()&&!o.isSensor()&&(o.collisionGroups()&itemGroup))fixed.add(o)
    return true
  }
  p.world.collidersWithAabbIntersectingAabb(xyz(vadd(at,[0,hy,0])),{x:rx,y:hy+search,z:rz},add)
  if(p.stream)for(const o of p.stream.pending)add(o)
  const fixtures=[...fixed]
  const check=(a:Vec)=>{
    const h=sample(w,fixtures,a)
    footprint.push({at:a,id:h?.id??null,y:h?.point[1]??null,slope:h?.slope??null})
    return h
  }
  hit=check(at)
  const [x,y,z]=hit?.point??at,center:Vec=[x,y+hy,z]
  if(Math.abs(center[1])>100000)return finish('outside')
  // Tolerate half a millimetre at the sphere skin or box sole. Keep
  // the full box width and test even the mesh that supported the item.
  const skin=.0005
  const solid=sphere?new R.Ball(r-skin):new R.Cuboid(hx,hy-skin/2,hz)
  const test=sphere?center:vadd(center,[0,skin/2,0]),pose=xyz(test),rotation=yawQ(yaw)
  const seen:string[]=[]
  // The engine also knows about moved bodies and reserved vehicle poses
  // which are not yet represented by the broad phase.
  while(seen.length<limit){
    const id=p.blocked(test,solid,seen,rotation,true)
    if(!id)break
    seen.push(id)
    blockers.push(describe(w,id,p.p(id)))
  }
  for(const o of fixtures){
    if(seen.length>=limit)break
    const id=p.id(o)
    if(seen.includes(id))continue
    const b=w.defs.get(id)?.body
    // A probe entirely inside a solid lathe may not touch its skin.
    if(!o.intersectsShape(solid,pose,rot(rotation))){
      if(b?.shape!=='lathe')continue
      const t=o.rotation()
      if(!insideLathe(b,rotateBy(delta(test,vec(o.translation())),[-t.x,-t.y,-t.z,t.w])))continue
    }
    seen.push(id)
    blockers.push(describe(w,id,vec(o.projectPoint(pose,false)?.point??pose)))
  }
  if(!hit)return finish(blockers.length?'occupied':'unsupported')
  if(sphere){
    for(let k=0;k<12;k++){
      const a=Math.PI*k/6
      check([x+r*Math.cos(a),y,z+r*Math.sin(a)])
    }
  }else{
    const nx=Math.min(6,Math.ceil(hx/.2)),nz=Math.min(6,Math.ceil(hz/.2))
    for(let i=-nx;i<=nx;i++)for(let j=-nz;j<=nz;j++)if(i||j){
      const u=hx*i/nx,v=hz*j/nz
      check([x+c*u+s*v,y,z-s*u+c*v])
    }
  }
  if(hit.slope>.25)return finish('slope')
  if(blockers.length)return finish('occupied')
  if(footprint.some(a=>a.y===null))return finish('edge')
  if(footprint.some(a=>a.slope!==null&&a.slope>.25))return finish('slope')
  if(footprint.some(a=>Math.abs(a.y!-y)>level))return finish('uneven')
  if(p.waterAt(hit.point))return finish('submerged')
  return finish(undefined,center)
}
