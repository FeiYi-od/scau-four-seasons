// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {ambience} from '../src/systems/acoustics'
import {vehicleSignals} from '../src/view/vehicleLighting'
import {driveLane,driver} from '../scripts/qa/cabin-lane'
import {designs} from '../scripts/qa/vehicle-designs'

await ready()
const scooters=designs(compile(loadSources('campus'),'campus').entities)
  .filter(e=>e.ride&&!e.ride.cabin&&!e.ride.cart&&!e.ride.pedals)
assert(scooters.length)
for(const vehicle of scooters)test(vehicle.id+' / the hub unloads while braking or aloft and re-engages in reverse',()=>{
  const w=driveLane(vehicle,{dir:1,degrees:90,distance:53}),v=w.state.vehicles[driver]
  const pedal=(forward:number,brake=false)=>w.run({type:'move',forward,right:0,brake},'player')
  const signal=()=>vehicleSignals(w.state,driver)
  try{
    w.advance(HZ*2)
    const powered=ambience(w)
    assert(v.speed>0&&powered.rolling?.load===1&&!powered.skid)
    assert.equal(powered.rolling.turns,v.speed/(2*Math.PI*vehicle.ride!.wheelRadius))
    pedal(.14)
    const lift=ambience(w)
    assert(lift.rolling?.load===0&&lift.rolling.retard&&!lift.skid)
    assert(!signal().brake)
    pedal(-1)
    const counter=ambience(w)
    assert(v.speed>0&&counter.rolling?.load===0&&counter.rolling.retard===1&&counter.skid>0)
    assert(signal().brake)
    for(let i=0;i<HZ*3&&v.speed>0;i++)w.step()
    assert.equal(v.speed,0)
    assert(!ambience(w).rolling?.load)
    w.advance(HZ)
    assert(v.speed<0&&ambience(w).rolling?.load===1&&!signal().brake)
    pedal(1)
    assert(signal().brake&&ambience(w).rolling?.retard)
    pedal(1,true)
    const stop=ambience(w)
    assert(!stop.rolling?.load&&stop.skid===stop.tyre)
    pedal(1)
    w.advance(HZ*2)
    assert(v.speed>0)
    v.steer=.24
    for(const air of [1,2,3]){
      v.axles={air,front:0,rear:0}
      const before=structuredClone(v),b=ambience(w)
      assert.deepEqual(v,before)
      assert.equal(b.rolling!.load,air&2?0:1)
      assert(b.rolling!.turns>0)
      if(air&1)assert.equal(b.skid,0)
      if(air===3)assert.equal(b.tyre,0)
    }
  }finally{w.dispose()}
})
