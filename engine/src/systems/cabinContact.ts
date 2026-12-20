// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import {DT,type Vehicle} from '../kernel/protocol'
import {clamp,delta,dot,forward,vadd,wave} from '../kernel/math'
import {advanceAxles,cabinShell,forkPoint,toVehicle,vehicleClearance,vehicleQ} from './riding'
import {roadFit} from './suspension'
import {tyreSection} from './tyreSection'
import {cornerSteer,hubX} from './cabin'
import type {Scrape} from './glancing'

type Boundary=(p:Vec,yaw:number,roll:number)=>string|undefined
type Pose={p:Vec;yaw:number;pitch:number;roll:number;steer:number}
type Impact=Pose&{tyre:boolean}
type Manifold={at:Vec;normal:Vec;distance:number;wheel?:number}

/** Resolve the primitive that actually hit at the first blocked fraction.
 * A road triangle or the outside shoulder of a tyre need not touch the
 * vehicle's largest box. Movable contacts keep their own collision path. */
export function cabinWitness(p:Physics,e:Entity,id:string,v:Vehicle,t:Impact):Manifold|undefined{
  if(e.body?.shape!=='box'||!e.ride?.cabin)return
  const s=e.ride,{yaw,pitch,roll,steer}=t
  const at=(offset:Vec)=>vadd(t.p,toVehicle(offset,yaw,pitch,roll))
  if(!t.tyre){
    const q=vehicleQ(yaw,pitch,roll)
    return cabinShell(s,e.body.size,(offset,[w,h,l])=>
      p.staticShapeContact(id,at(offset),new R.Cuboid(w*.5,h*.5,l*.5),q,true))
  }
  for(let i=0;i<4;i++){
    if(i===1&&s.cabin!.trike)continue
    const section=tyreSection(s,i,yaw,pitch,roll,steer)
    if(!section)continue
    const hub=at([hubX(s,i),(i<2?s.frontRadius??s.wheelRadius:s.wheelRadius)+(v.springs?.[i]??0),i<2?s.frontHub![2]:s.rearHub![2]])
    const hit=p.staticShapeContact(id,vadd(hub,section.offset),section.shape,section.rotation,true)
    if(hit&&Math.abs(hit.normal[1])<.32)return {...hit,wheel:i}
  }
}

function localPoint(impact:Impact,at:Vec):Vec{
  const d=delta(at,impact.p),{yaw,pitch,roll}=impact
  const local=(axis:Vec)=>dot(d,toVehicle(axis,yaw,pitch,roll))
  return [local([1,0,0]),local([0,1,0]),local([0,0,1])]
}

/** Resolve only the remaining time of this integration slice. For a
 * stationary surface the incoming contact velocity is v + omega x r.
 * A normal impulse at the actual lever arm also changes yaw. I/m is the
 * rectangular shell's yaw inertia per unit mass. Refit every tyre and
 * recheck all clearance before accepting the resulting pose. */
export function cabinGraze(p:Physics,e:Entity,id:string,v:Vehicle,from:Pose,t:Impact,desired:Pose,
 dt:number,change:number,loadRoll:number,occupied:boolean,pushable:string[],boundary:Boundary){
  const s=e.ride!,speed=v.speed,dir=Math.sign(speed)
  if(!speed||dt<=0||v.axles?.air===3||e.body?.shape!=='box')return
  const hit=cabinWitness(p,e,id,v,t)
  if(!hit||hit.distance<-.08||Math.abs(hit.normal[1])>.32)return
  const {at,normal}=hit,len=Math.hypot(normal[0],normal[2])
  if(!(len>.75))return
  const n:Vec=[normal[0]/len,0,normal[2]/len],axis=forward(from.yaw),incidence=dot(axis,n)
  const parallel=Math.sqrt(Math.max(0,1-incidence*incidence))
  // A head-on collision stops rather than using propulsion to turn an
  // otherwise stationary car. The same test applies to the rear bumper.
  if(parallel<=Math.abs(incidence)*.78)return
  const arc=advanceAxles(s,from.p,from.yaw,from.pitch,speed*dt,change)
  const offset=delta(at,t.p),lever=offset[2]*n[0]-offset[0]*n[2]
  // Include roll at the roof, pitch at the bumpers and steering at the
  // leading edge of each tyre. Centre velocity alone can point outwards
  // while the corner still rotates into the obstacle.
  const q=localPoint(t,at),{steer}=desired
  const placed=(pose:Pose)=>{
    let point=q
    if(hit.wheel!==undefined){
      const i=hit.wheel
      const hub:Vec=[hubX(s,i),(i<2?s.frontRadius??s.wheelRadius:s.wheelRadius)+(v.springs?.[i]??0),i<2?s.frontHub![2]:s.rearHub![2]]
      const turn=cornerSteer(s,pose.steer,i)-cornerSteer(s,t.steer,i)
      if(s.cabin!.trike&&i<2){
        const p=s.steeringPivot!
        point=vadd(hub,delta(forkPoint(s,vadd(p,delta(q,hub)),turn),p))
      }else point=vadd(hub,toVehicle(delta(q,hub),turn,0))
    }
    return vadd(pose.p,toVehicle(point,pose.yaw,pose.pitch,pose.roll))
  }
  // Separating wheels can still graze a surface within the contact skin.
  // Recheck clearance but never inject an impulse, or sound, on release.
  const incoming=Math.max(0,-dot(delta(placed({...desired,p:arc.p}),placed(from)),n))
  const [width,,length]=e.body.size,inertia=(width*width+length*length)/12
  const recoil=incoming*lever/(inertia+lever*lever)
  for(const [spin,margin] of [[recoil,.0016],[recoil,.006],[0,.009]]){
    const yaw=wave(arc.yaw+spin),angle=wave(yaw-from.yaw)
    const pad=Math.min(margin,Math.abs(speed)*DT*.2)
    const guess=vadd(arc.p,n,incoming-lever*spin+pad)
    if(p.outside(guess)||p.outside(vadd(guess,forward(yaw),.65*dir))||boundary(guess,yaw,from.roll))continue
    const fit=roadFit(p,s,from.p,guess,yaw,{...v,yaw:from.yaw,pitch:from.pitch},steer,speed,dt,loadRoll)
    if(typeof fit==='string'||boundary(fit.p,yaw,fit.roll)||vehicleClearance(p,e,fit.p,yaw,fit.pitch,steer,occupied,fit.roll,pushable))continue
    // Speed is longitudinal. Preserve its tangential projection as the
    // body aligns, with a small loss to friction while pressed against the
    // surface. Sliding sideways does not drive the axle or the odometer.
    const face=dot(forward(yaw),n),tangent=Math.sqrt(Math.max(0,1-face*face))
    const velocity=dir*Math.max(0,Math.abs(speed)*parallel/Math.max(parallel,tangent)-.18*incoming)
    const travel=clamp(dir*dot(delta(fit.p,from.p),forward(from.yaw+angle*.5,from.pitch)),0,Math.abs(speed)*dt)
    const scrape:Scrape|undefined=incoming?{id,at,normal:n,speed,normalSpeed:incoming/dt,...hit.wheel!==undefined&&{wheel:hit.wheel}}:undefined
    return {...fit,yaw,angle,velocity,travel,scrape}
  }
}
