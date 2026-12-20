// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {vehicleFoot} from '../src/systems/riding'
import {driveLane,driver} from '../scripts/qa/cabin-lane'

await ready()
const campus=compile(loadSources('campus'),'campus')
for(const cabin of [false,true])test('different axle radii / no artificial pitch or unloading on level pavement '+(cabin?'four wheels':'bike'),()=>{
  const model=structuredClone(campus.entities.find(e=>cabin?e.ride?.cabin?.tyres:e.id==='fleet.blue')!)
  const s=model.ride!
  s.frontRadius=s.wheelRadius*(cabin?.69:1.08)
  s.frontHub![1]=s.frontRadius
  const w=driveLane(model,{degrees:90,dir:1,distance:68})
  try{
    for(let i=0;i<146;i++){
      w.step()
      const v=w.state.vehicles[driver],base=vehicleFoot(w.position(driver),s,v.yaw,v.pitch,v.roll)
      assert(Math.abs(v.pitch)<.0002)
      assert(Math.abs(base[1]-.003)<.0003)
      assert(!v.axles?.air)
      for(const compression of v.springs??[])assert(Math.abs(compression)<.0003)
    }
    assert(w.state.vehicles[driver].speed>1)
  }finally{w.dispose()}
})
