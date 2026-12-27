// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Quat,Vec} from '../content/schema'
import type {Vehicle} from '../kernel/protocol'
import {G} from '../kernel/protocol'
import {clamp,delta,dot,mul,norm,right,vadd} from '../kernel/math'
import {forkPoint,toVehicle} from './riding'
import {rotateBy} from './handPose'

export type TipState={phase:'loose'|'down';since:number;cause:number;quiet:number}
type Update=NonNullable<NonNullable<Vehicle['coast']>['slide']>

/** The driving box includes the entire handlebar at *all* heights.
 * Rolling it would leave both tyres hovering a handlebar-width above
 * asphalt. Form a convex support hull from actual parts in body space.
 * No matrix or renderer is needed on a headless map. */
export function bikeHull(e:Entity,steer:number){
  const s=e.ride!,b=e.body
  if(b?.shape!=='box'||s.cabin)throw Error('invalid-bike-hull')
  const points:number[]=[]
  const point=(p:Vec)=>points.push(...delta(p,s.offset))
  const radius=s.wheelRadius,track=Math.min(b.size[0]*.09,s.pedals?.025:.044)
  for(const front of [true,false]){
    const hub=(front?s.frontHub:s.rearHub)??[0,radius,s.wheelbase*(front?-.5:.5)] as Vec
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8
      for(const hand of [-1,1]){
        const p=vadd(hub,[hand*track,radius*Math.cos(a),radius*Math.sin(a)])
        point(front?forkPoint(s,p,steer):p)
      }
    }
  }
  for(const side of [-1,1]){
    const grip:Vec=[side*Math.abs(s.grip[0]),s.grip[1],s.grip[2]]
    for(const dz of [-.022,.022])for(const dy of [-.02,.02])
      point(forkPoint(s,vadd(grip,[side*Math.max(.018,.496*b.size[0]-Math.abs(grip[0])),dy,dz]),steer))
    for(const dz of [-.105,.106])point(vadd(s.seat,[side*b.size[0]*(s.pedals?.14:.216),0,dz]))
    if(s.pedals)point([side*Math.abs(s.pedals.right[0]),s.pedals.pivot[1],s.pedals.pivot[2]])
    else{
      for(const dz of [-.16,.145])point([side*.205*b.size[0],radius*.81,dz])
      point([side*.225*b.size[0],s.seat[1]*.74,s.wheelbase*.55])
    }
    if(s.basket){
      const {floor,rim,height}=s.basket
      for(const end of [-1,1])point(forkPoint(s,vadd(floor,[side*rim[0]/2,height,end*rim[1]/2]),steer))
    }
  }
  const cloud=new Float32Array(points)
  const hull=R.ColliderDesc.convexHull(cloud)
  if(!hull)throw Error('invalid-support-hull')
  return {shape:hull.shape,cloud}
}

/** The kickstand resists until the centre of mass can rise over its
 * support edge. Use relative lateral momentum and the motion of the
 * steered end of the fork. A straight, centred shove can roll a bike
 * a long way without lifting it off its support. */
export function imbalance(e:Entity,v:Vehicle,slide:Update){
  const s=e.ride!,b=e.body
  if(!s||s.cabin||s.cart||b?.shape!=='box')return
  const linear:Vec=[slide.x,0,slide.z]
  const lateral=dot(linear,right(v.yaw)),fork=-slide.spin*s.wheelbase*.5
  const slip=lateral+fork*Math.cos(v.steer)
  const height=b.size[1]*(s.pedals?.46:.435)
  const span=b.size[0]*(s.pedals?.175:.241)
  const inertia=(b.size[1]**2+b.size[0]**2)/12
  const axial=inertia+height*height
  const barrier=2*G*(Math.hypot(height,span)-height)
  const available=(slip*height)**2/axial
  if(available<barrier&&!v.fall)return
  const tip=-Math.sign(slip)*Math.min(6.6,Math.sqrt(Math.max(0,available-barrier)/axial))
  const omega=toVehicle([0,0,tip],v.yaw,v.pitch)
  omega[1]+=slide.spin
  // Transfer part of the translation to roll; don't add an independent
  // burst of kinetic energy when detaching the chassis.
  const energy=dot(linear,linear)+(b.size[2]**2+b.size[0]**2)*slide.spin**2/12
  const scale=Math.sqrt(1-clamp((barrier+inertia*tip*tip)/(energy||1),0,.8))
  omega[1]-=slide.spin*(1-scale)
  return {linear:mul(linear,scale),angular:omega,lateral,available,barrier}
}

// The rider clears one side of the saddle. Redirect part of the
// remaining kinetic energy into roll away from that landing. Unlike a
// parked bicycle, the moving frame has no kickstand barrier to clear.
export function releasedBike(e:Entity,v:Vehicle,side:number){
  const s=e.ride!,h=Math.max(.25,s.offset[1]),inertia=h*h+s.wheelbase**2/12
  const speed=Math.abs(v.speed),available=.15*speed*speed
  const rate=Math.min(5,Math.sqrt(available/inertia))
  const lateral=-side*Math.min(.48,speed*.09)
  const along=Math.sign(v.speed)*Math.sqrt(Math.max(0,speed*speed-lateral*lateral-inertia*rate*rate))
  const linear=vadd(toVehicle([0,0,-along],v.yaw,v.pitch),right(v.yaw),lateral)
  return {linear,angular:toVehicle([0,0,side*rate],v.yaw,v.pitch),lateral,available,barrier:0}
}

/** Exact Y-X-Z attitude of a freely rotating frame. */
export function bikeAngles(q:Quat){
  const f=rotateBy([0,0,-1],q),u=rotateBy([0,1,0],q),r=rotateBy([1,0,0],q)
  const yaw=Math.atan2(-f[0],-f[2]),pitch=Math.atan2(f[1],Math.hypot(f[0],f[2]))
  return {yaw,pitch,roll:Math.atan2(r[1],u[1])}
}

export function calm(linear:Vec,angular:Vec){
  return norm(linear)<.045&&norm(angular)<.086
}
