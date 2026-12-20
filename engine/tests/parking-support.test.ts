// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {vadd} from '../src/kernel/math'
import {vehicleFoot,vehicleClearance,toVehicle} from '../src/systems/riding'

await ready()

test('revised surfaces leave every parked shell clear and every cabin aisle on its original level',()=>{
  const def=compile(loadSources('campus'),'campus')
  const w=new World(def,true),p=w.physics
  try{
    const surveyed=w.rides.filter(e=>e.tags?.includes('shared'))
    assert(surveyed.length>0)
    for(const e of surveyed){
      const {id}=e,s=e.ride!,v=w.state.vehicles[id]
      const foot=vehicleFoot(w.position(id),s,v.yaw,v.pitch)
      p.refresh(foot);p.ensure(foot)
      // A new entrance stair can occupy just a few millimetres of a
      // parked fork. Only checking door/stand positions misses that.
      const hit=vehicleClearance(p,e,foot,v.yaw,v.pitch,0,true)
      assert.equal(hit,null,id+' parked against '+hit)
      // A low step under only one tyre can clear the shell and permit
      // boarding, yet block the first rolling tick in either direction.
      const xs=s.cabin?[-s.cabin.track/2,s.cabin.track/2]:[0]
      for(const x of xs)for(const hub of [s.frontHub!,s.rearHub!]){
        const at=vadd(foot,toVehicle([x,0,hub[2]],v.yaw,v.pitch))
        p.ensure(at)
        const surface=p.support(at,.15,.15,['player',id])
        assert(surface&&Math.abs(surface.y-at[1])<.02,id+' static wheel at '+at)
      }
      if(!s.cabin)continue
      const access=s.access!
      for(const q of [...access.trail??[],access.stand]){
        p.ensure(q)
        const surface=p.support(q,.24,.24,['player',id])
        assert(surface&&Math.abs(q[1]-surface.y)<.025,id+' path at '+q)
      }
    }
  }finally{w.dispose()}
})
