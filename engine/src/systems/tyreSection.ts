// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Quat,Vec} from '../content/schema'
import {dot,mul,right} from '../kernel/math'
import {forkAxle,toVehicle} from './riding'
import {cornerSteer} from './cabin'

type Spec=NonNullable<Entity['ride']>

/** The hub steers about its authored pivot. The tread can be offset
 * towards either flank. A ball of tyre radius would run into the wall a
 * few metres too early on a shallow approach. */
export function tyreSection(s:Spec,i:number,yaw:number,pitch:number,roll:number,steer:number){
  const tri=s.cabin?.trike
  if(tri&&i<2){
    const axle=toVehicle(forkAxle(s,steer),yaw,pitch,roll)
    return tread(s.frontRadius??s.wheelRadius,tri.front.width,tri.front.offsetX,axle)
  }
  const section=tri?tri.rear[i-2]:s.cabin?.tyres?.[i]
  if(!section)return
  const axle=toVehicle(right(cornerSteer(s,steer,i)),yaw,pitch,roll)
  return tread(i<2?s.frontRadius??s.wheelRadius:s.wheelRadius,section.width,section.outset*(i%2?1:-1),axle)
}

/** Keep the rolling arc on the road. A spherical broad sweep is too
 * wide only when its actual witness lies beyond a wheel's two sidewalls.
 * Rotate the front axle around the inclined fork, not around world Y. */
export function bikeSection(s:Spec,front:boolean,yaw:number,pitch:number,roll:number,steer:number,witness:Vec){
  const section=s.tyres?.[front?0:1]
  if(!section)return
  const axle=toVehicle(front?forkAxle(s,steer):[1,0,0],yaw,pitch,roll)
  // The tread still carries a lip approached diagonally. The sidewall
  // takes over only if the axle component dominates the rolling plane.
  const side=dot(witness,axle),radius=front?s.frontRadius??s.wheelRadius:s.wheelRadius
  if(Math.abs(side)<=radius*Math.SQRT1_2||Math.abs(side-section.offsetX)<=section.width*.5+.001)return
  return tread(radius,section.width,section.offsetX,axle)
}

function tread(r:number,width:number,xOffset:number,axle:Vec){
  const half=width*.5,fillet=Math.min(.15*r,.32*half)
  const shape=new R.RoundCylinder(half-fillet,r-fillet,fillet)
  const offset=mul(axle,xOffset)
  // Rapier extrudes a cylinder along +Y. Rotate that axis onto the axle.
  const [x,y,z]=axle,k=1/Math.sqrt(2*Math.max(1e-12,1+y))
  const rotation:Quat=y<=-1+1e-12?[1,0,0,0]:[z*k,0,-x*k,(1+y)*k]
  const extent=Math.abs(y)*shape.halfHeight+Math.hypot(x,z)*shape.radius+fillet
  return {shape,rotation,offset,axle,lift:extent-r-offset[1]}
}
export type TyreSection=NonNullable<ReturnType<typeof tyreSection>>

/** Vertical separation in excess of the radius. Project the rounded
 * cylinder along a verified support normal, including axle offset. */
export function deckLift(normal:Vec,r:number,section?:TyreSection){
  if(normal[1]===1)return section?.lift??0
  if(!section)return r*(1/normal[1]-1)
  const {shape,axle,offset}=section
  const side=Math.abs(dot(axle,normal))
  const d=side*shape.halfHeight+Math.sqrt(Math.max(0,1-side*side))*shape.radius+shape.borderRadius
  return d/normal[1]-r-offset[1]
}
