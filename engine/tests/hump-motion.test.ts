// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity} from '../src/content/schema'
import type {SpeedHump} from '../src/content/speedHumps'
import type {Vehicle} from '../src/kernel/protocol'
import {vehicleBody} from '../src/systems/riding'
import {HumpMotion} from '../src/view/vehicle/humpMotion'

const campus=compile(loadSources('campus'),'campus')
const bus=campus.entities.find(e=>e.id==='fleet.zijing')!
const bike=campus.entities.find(e=>e.id==='fleet.cycle')!
const strip:SpeedHump={id:'strip',kind:'small',center:[0,0,0],along:[0,1],
  height:.012,halfLength:.18,halfWidth:3,taper:.1}
const table:SpeedHump={...strip,id:'table',kind:'large',height:.036,halfLength:1.4,rampLength:.45}

// Feed a known wheel path to the view without advancing a second world.
function ride(e:Entity,z:number,x=0,speed=6){
  const v:Vehicle={speed,yaw:0,pitch:0,roll:0,steer:0,steerRate:0,lastBell:0,
    odometer:0,wheelTravel:0,frontTravel:0,support:0,side:1}
  return {e,v,body:vehicleBody([x,.003,z],e.ride!,0,0)}
}
function pass(e:Entity,h:SpeedHump,yaw=0,x=0,hz=60,first=true){
  const m=new HumpMotion()
  let up=0,down=0,bank=0
  for(let i=0;i<2*hz;i++){
    const {pitch,roll}=m.frame(1/hz,yaw,first,[h],ride(e,5-i*6/hz,x))!
    up=Math.max(up,pitch);down=Math.min(down,pitch);bank=Math.max(bank,Math.abs(roll))
    assert(Math.abs(pitch)<=.042&&Math.abs(roll)<=.022)
  }
  return {up,down,bank}
}

test('hump camera / short strips transmit through cycle wheels but barely through a bus',()=>{
  for(const hz of [30,60,120]){
    const cycle=pass(bike,strip,0,0,hz),heavy=pass(bus,strip,0,0,hz)
    assert(cycle.up>.004&&cycle.down<-.004)
    assert(heavy.up<.002&&heavy.down>-.002)
  }
})

test('hump camera / projection follows the rear seat, side view and single-track contact',()=>{
  const forward=pass(bus,table),back=pass(bus,table,Math.PI),chase=pass(bus,table,0,0,60,false)
  assert(forward.up>.005&&forward.down<-.005&&forward.bank===0)
  assert(Math.abs(forward.up+back.down)<1e-8&&Math.abs(forward.down+back.up)<1e-8)
  assert(chase.up>0&&chase.up<forward.up)
  assert(pass(bus,table,Math.PI/2).bank>.004)
  assert(pass(bus,table,0,3).bank>.003)
  assert.deepEqual(pass(bike,strip,0,3.4),{up:0,down:0,bank:0})
})

test('hump camera / creep, rest, leaving the seat and switching vehicles do not replay a jolt',()=>{
  const m=new HumpMotion()
  const sample=(r?:ReturnType<typeof ride>)=>m.frame(1/60,0,true,[strip],r)
  const front=-bike.ride!.frontHub![2]
  sample(ride(bike,4))
  assert.equal(sample(ride(bike,front,0,.2))!.pitch,0)
  assert(sample(ride(bike,front))!.pitch>0)
  for(let i=0;i<90;i++)sample(ride(bike,front,0,0))
  assert(Math.abs(sample(ride(bike,front,0,0))!.pitch)<1e-8)
  assert(sample(ride(bike,front))!.pitch>0)
  assert.equal(sample(ride(bus,0))!.pitch,0)
  assert.equal(sample(),undefined)
  assert.equal(sample(ride(bike,front))!.pitch,0)
})
