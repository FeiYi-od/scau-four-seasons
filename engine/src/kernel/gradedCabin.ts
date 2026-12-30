// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import type {Entity,Vec} from '../content/schema'
import {northBasin} from '../content/zhuyuanCourt'
import {chassisCenter,hubX,pilot} from '../systems/cabin'
import {toVehicle,vehicleBody,vehicleFoot} from '../systems/riding'
import {roadFit,type RoadFit} from '../systems/suspension'
import {DT,type Vehicle} from './protocol'
import {plane,vadd} from './math'
import type {World} from './world'

// The midpoint can still be on unedited soil while a stationary car
// straddles the eight infilled columns. Keep the seat (or the unattended
// body) at the saved XZ. Never treat a genuinely falling axle as parked.
export function courtyardCabin(w:World,e:Entity,v:Vehicle,foot:Vec,body:Vec,rider?:Vec):RoadFit|undefined{
  const [x,,z]=foot,r=e.ride!
  if(!r.cabin||r.cabin.trike||!v.springs||v.speed||v.steer||v.fall||v.coast||v.axles?.air||
     x< -208||x> -190||z<256||z>272)return
  // On a twisted surface the solver can still be compressing a pair
  // of opposite wheels. Each axle must have an independent firm contact.
  const falling=v.axles?.falling
  if(falling&&!((!falling[0]&&!falling[3])||(!falling[1]&&!falling[2])))return
  const p=w.physics,s=p.stream?.data,entries=s?.layers?.relief?.entries
  if(!s||!entries||!entries.spec.recipes?.includes(northBasin)||
     w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
     w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
     entries.spec.previous!==huashanPath.parent)return
  const hubs=(q:Vec,pose:Pick<Vehicle,'pitch'|'roll'|'springs'>,before:boolean)=>{
    let changed=false
    for(let i=0;i<4;i++){
      const radius=i<2?r.frontRadius??r.wheelRadius:r.wheelRadius
      const local:Vec=[hubX(r,i),radius+pose.springs![i],(i<2?r.frontHub!:r.rearHub!)[2]]
      const [u,y,t]=vadd(q,toVehicle(local,v.yaw,pose.pitch,pose.roll))
      const prior=s.height(u,t,s.grid,entries.heights),grade=s.height(u,t)
      if(s.isWet(u,t)||Math.abs(y-radius-(before?prior:grade))>(before ? .08 : .004))return false
      if(s.levels(u,t).some(a=>!a.id.startsWith('surface.ground.')&&
          a.y>=Math.min(prior,grade)-.08&&a.y<=Math.max(prior,grade)+.08))return false
      if(u> -204&&u< -194&&t>260&&t<268&&grade-prior>.004)changed=true
    }
    return changed
  }
  if(!hubs(foot,v,true))return
  p.ensure(foot)
  let pose:Pick<Vehicle,'yaw'|'pitch'|'roll'|'springs'>={pitch:0,roll:0,yaw:v.yaw}
  for(let pass=0;pass<10;pass++){
    const [u,,t]=pass===0?foot:rider?chassisCenter(rider,r,pose):vehicleFoot(body,r,v.yaw,pose.pitch,pose.roll)
    const base:Vec=[u,s.height(u,t),t]
    const fit=roadFit(p,r,base,base,v.yaw,pose,0,0,DT,0,true)
    if(typeof fit==='string'||fit.axles?.air)return
    pose={...fit,yaw:v.yaw}
    const gap=rider?plane(pilot(fit.p,r,pose),rider):plane(vehicleBody(fit.p,r,v.yaw,fit.pitch,fit.roll),body)
    if(gap<.00001&&hubs(fit.p,fit,false))return fit
  }
}
