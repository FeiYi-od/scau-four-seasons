// SPDX-License-Identifier: MIT
// A portable lane with a measured bumper-to-obstacle distance. Keep the
// authored rig without map data, parked coordinates or vehicle identity.
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import type {Surface} from '../../src/content/materials'
import type {Entity,Pack,Vec} from '../../src/content/schema'
import {vadd} from '../../src/kernel/math'
import {World} from '../../src/kernel/world'
import {toVehicle,vehicleBody,vehicleClearance,vehicleFoot} from '../../src/systems/riding'

type Obstacle='wall'|'post'|'curb'|'shoulder'
export type Lane={degrees:number;dir:1|-1;side?:1|-1;distance?:number;obstacle?:Obstacle;height?:number;gap?:number;surface?:Surface;fixture?:Entity}
export const driver='lane.car'
const box=(id:string,p:Vec,size:Vec,yaw=0):Entity=>({id,name:id,p,yaw,body:{mode:'fixed',shape:'box',size}})

export function driveLane(source:Entity,{degrees,dir,side=1,distance=dir<0?4:12,obstacle='wall',height=2,gap,surface,fixture}:Lane){
  const car=structuredClone(source),s=car.ride!,yaw=dir<0?Math.PI:0
  assert(car.body?.shape==='box')
  delete car.view;delete car.tags;delete s.access;delete s.parkPitch
  const p:Vec=[0,.003,0],angle=side*degrees*Math.PI/180
  car.id=driver;car.yaw=yaw;car.p=vehicleBody(p,s,yaw,0)
  s.parking=['lane.bay'];s.noRide=[]
  const entry:Vec=s.cabin?s.cabin.entry.find(q=>q[0]*dir*side<0)!:[-.72*dir*side,0,0]
  const at=vadd(p,toVehicle(entry,yaw,0))
  at[1]=.016
  const [w,,l]=car.body.size
  const width=obstacle==='curb'?8:obstacle==='wall'?.3:.42
  const length=obstacle==='post'?.42:obstacle==='shoulder'?5:150
  if(obstacle==='shoulder')assert(gap!==undefined&&degrees===0)
  const centre:Vec=obstacle==='shoulder'?[side*((gap??0)+width*.5),height*.5,-l*.5-distance-length*.5]:
    [side*(w+width*Math.cos(angle))*.5,height*.5,-l*.5-distance-side*width*Math.sin(angle)*.5]
  const pack:Pack={schema:1,map:'lane',id:'lane',title:'斜擦试车道',spawn:'lane.start',entities:[
    {id:'lane.start',name:'起点',p:at,anchor:{target:[0,s.cabin?1.25:.72,0]}},
    {id:'lane.bay',name:'车位',p,anchor:{target:[0,0,-3]}},car,
    box('lane.floor',[0,-.25,-14],[170,.5,230]),
    fixture?structuredClone(fixture):box('lane.'+obstacle,centre,[width,height,length],angle)
  ]}
  if(surface)pack.entities.at(-1)!.body!.surface=surface
  const wld=new World(compile([{data:pack,file:'lane.json'}],'lane'))
  wld.advance(12)
  wld.run({type:'use'},'player')
  assert.equal(wld.actor.transition?.host,driver)
  wld.advance(wld.actor.transition.duration+2)
  assert.equal(wld.actor.riding,driver)
  wld.request({type:'move',forward:dir,right:0},'player')
  return wld
}

/** Check the real, rounded kinematic translation, not the proposed pose. */
export function witness(w:World,id=driver){
  const v=w.state.vehicles[id],e=w.defs.get(id)!
  const p=vehicleFoot(w.position(id),e.ride!,v.yaw,v.pitch,v.roll)
  const collision=vehicleClearance(w.physics,e,p,v.yaw,v.pitch,v.steer,w.actor.riding===id,v.roll)
  return {p,speed:v.speed,metres:v.odometer,yaw:v.yaw,pitch:v.pitch,roll:v.roll,collision}
}
