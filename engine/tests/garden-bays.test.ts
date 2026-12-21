// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {look,right,vadd} from '../src/kernel/math'
import {toVehicle,vehicleFoot} from '../src/systems/riding'
import {cabinEntries} from '../src/systems/cabin'

await ready()
const def=compile(loadSources('campus'),'campus')

test('garden bays / exposed slab under the whole parked chassis, board, drive and coast past a rolling exit',()=>{
  const w=new World(def,true)
  try{
    const start=w.save()
    for(const id of ['fleet.cove','fleet.so7','fleet.cycle','fleet.moped']){
      w.load(start)
      const e=w.defs.get(id)!,v=w.state.vehicles[id],s=e.ride!
      assert(e.body?.shape==='box')
      const [width,,length]=e.body.size
      const foot=vehicleFoot(w.position(id),s,v.yaw,v.pitch,v.roll)
      w.physics.ensure(foot)
      // A short downcast could find the old slab *under* 2.7 m of new
      // ground. Inspect these outdoor bays from above the entire relief.
      for(const x of [-.5,0,.5])for(const z of [-.5,0,.5]){
        const q=vadd(foot,toVehicle([width*x,0,length*z],v.yaw,0))
        const top=w.physics.support(q,4,.1,['player',id])
        const expected=id==='fleet.cove'?'arena.deck.east':'arena.floor'
        assert(top&&top.id===expected&&Math.abs(top.y-q[1])<.015,JSON.stringify({id,q,top}))
      }
      const walk=s.cabin?cabinEntries(foot,s,v)[0]:vadd(foot,right(v.yaw),-.82)
      w.run({type:'debug.pose',p:walk,yaw:look(walk,foot)},'debug');w.advance(18)
      assert.equal(w.focus()?.id,id)
      w.run({type:'ride',id})
      assert(w.actor.transition,id)
      w.advance(w.actor.transition.duration+3)
      assert.equal(w.actor.riding,id)
      w.run({type:'move',forward:1,right:0});w.advance(156)
      assert(v.speed>3&&v.odometer>3,id)
      w.run({type:'dismount'})
      assert(w.actor.transition?.rolling,id)
      w.advance(w.actor.transition.duration)
      assert(!w.actor.riding&&!w.actor.transition&&v.coast,id)
      const departure=v.odometer
      w.advance(24)
      assert(v.coast&&v.speed>2&&v.odometer>departure+.5,id)
      assert.equal(w.events.since(start.seq,{type:'vehicle.impact',subject:id}).events.length,0,id)
    }
  }finally{w.dispose()}
})
