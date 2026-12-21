// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {dist} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {canSeparateOnJoin,roomLanding} from '../src/online/placement'
import type {RoomActor} from '../src/online/types'
import {stops,venues} from '../src/online/venues'

await ready()
const campus=compile(loadSources('campus'),'campus')

test('room / auto separation cannot replace a solo route, return point or activity',()=>{
  const w=new World(campus)
  try{
    w.advance(20)
    assert.ok(canSeparateOnJoin(w))
    w.run({type:'mark',id:'campus.liuyi'})
    assert.equal(w.actor.destination,'campus.liuyi')
    assert.equal(canSeparateOnJoin(w),false)
    w.run({type:'travel',id:venues.badminton.id})
    w.advance(12)
    const origin=w.actor.returnPoint
    w.run({type:'badminton',op:'invite'})
    assert.equal(canSeparateOnJoin(w),false)
    assert.equal(w.actor.returnPoint,origin)
    assert.equal(w.state.badminton?.phase,'invite')
  }finally{w.dispose()}
})

test('room / simultaneous and staggered arrivals leave six distinct grounded spots',()=>{
  const w=new World(campus)
  try{
    for(const {id} of Object.values({...venues,...stops})){
      const at=w.landing(w.defs.get(id)!),peers:RoomActor[]=[]
      for(let slot=0;slot<6;slot++){
        const me='p'+slot
        const p=slot?roomLanding(w,at,slot,peers,me):at.p
        assert.ok(p,id+' '+me)
        if(slot)assert.deepEqual(roomLanding(w,at,slot,[],me),p)
        w.run(slot?{type:'visit',p,yaw:at.yaw,pitch:at.pitch}:{type:'travel',id})
        w.advance(25)
        const foot=w.actor.p
        assert.ok(w.actor.grounded&&dist(foot,p)<.04,id+' '+me)
        assert.ok(peers.every(a=>dist(foot,a.p)>.81))
        peers.push({id:me,name:me,p:[...foot],yaw:0,mode:'foot',speed:0})
      }
    }
  }finally{w.dispose()}
})
