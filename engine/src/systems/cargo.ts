// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import {type Physics,chassisMass} from '../kernel/physics'
import {DT} from '../kernel/protocol'
import {dot,forward,mul,vec,xyz} from '../kernel/math'

/** A position-driven chassis otherwise pushes like an infinite mass.
 * Limit only its commanded relative approach, leaving spin, recoil, lift
 * and friction to Rapier's real contact points. */
export function cargo(p:Physics,e:Entity,ids:string[],yaw:number,pitch:number,speed:number,occupied:boolean){
  if(!speed||!ids.length||e.body?.shape!=='box')return
  const sign=Math.sign(speed),u=Math.abs(speed),axis=mul(forward(yaw,pitch),sign)
  const driver=p.object(e.id),at=driver.translation(),q=driver.rotation(),hull=driver.collider(0).shape
  const radius=Math.hypot(...e.body.size)/2+u*DT+.003
  const inertia=chassisMass(e,occupied)
  let limit=u,block:string|undefined,delayed=false
  for(const id of ids){
    const {body:o,radius:reach,half}=p.looseBounds(id),pos=o.translation()
    const range=radius+reach
    if((at.x-pos.x)**2+(at.y-pos.y)**2+(at.z-pos.z)**2>range*range)continue
    const detail=p.baskets.frame(e.id)
    const other=o.collider(0).shape,spin=o.rotation(),prediction=u*DT+.002
    let hit=detail?null:hull.contactShape(at,q,other,pos,spin,prediction)
    if(detail)for(const part of detail){
      const test=part.shape.contactShape(part.translation(),part.rotation(),other,pos,spin,prediction)
      if(test&&(!hit||test.distance<hit.distance))hit=test
    }
    if(!hit)continue
    const n=vec(hit.normal1),toward=dot(n,axis)
    if(toward<.002)continue
    const gap=Math.max(0,hit.distance),distance=gap/toward
    if(distance>u*DT+.001)continue
    const m=o.mass(),closing=u*toward-dot(n,vec(o.linvel()))
    if(closing>0){
      // Equal normal velocity at compression, with motion constrained to
      // the vehicle's rolling axis. An unspent gap is not contact yet.
      const compression=Math.max(0,u-closing*toward*m/(inertia+m*toward*toward))
      const truncated=compression*DT<distance-.002
      const allowed=truncated?(distance-.0015)/DT:compression
      if(allowed<limit){limit=allowed;delayed=truncated;block=undefined}
    }
    const space=pushRoom(p,id,e.id,occupied,n,Math.max(0,u*DT*toward-hit.distance)+.002)
    if(space!==undefined){
      const remaining=Math.max(0,(hit.distance+space-.0006)/toward/DT)
      if(remaining<limit){limit=remaining;block=id}
    }
    p.refineContact(Math.max(limit,Math.abs(dot(n,vec(o.linvel()))))*DT,half)
  }
  return limit<u?{speed:sign*limit,block,delayed}:undefined
}

// Trace the displacement through touching loads to the first non-yielding
// surface. A crate abutting another crate can move until either is pinned.
// Ignore tangential resting contact with the floor under both of them.
export function pushRoom(p:Physics,id:string,driver:string,occupied:boolean,n:Vec,d:number){
  const seen=new Set(occupied?[driver,'player']:[driver])
  let used=0
  while(used<d){
    const o=p.object(id),b=o.collider(0),at=o.translation(),q=o.rotation()
    seen.add(id)
    const hit=p.world.castShape(at,q,xyz(n),b.shape,0,d-used,true,undefined,undefined,undefined,o,c=>{
      if(seen.has(p.id(c)))return false
      const near=c.contactShape(b.shape,at,q,.002)
      return !near||dot(vec(near.normal1),n)<-.15
    })
    if(!hit)return
    used+=hit.time_of_impact
    if(!hit.collider.parent()?.isDynamic())return used
    id=p.id(hit.collider)
  }
}
