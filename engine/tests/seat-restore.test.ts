// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Actor,Save} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {planTransfer} from '../src/systems/transfer'

await ready()
const campus=compile(loadSources('campus'),'campus')

function finish(w:World){
  assert(w.actor.transition)
  for(let i=0;i<330&&w.actor.transition;i++)w.step()
  assert(!w.actor.transition)
}

function sit(w:World,id:string){
  const seat=w.seats.resolve(id)!
  w.physics.ensure(seat.p)
  const approach=planTransfer(w.physics,{p:seat.p,yaw:seat.yaw,pitch:0},'stand',seat.host,id,seat.p,seat.yaw)
  assert(approach,id)
  w.run({type:'visit',p:approach.walk,yaw:look(approach.walk,seat.p)},'agent')
  w.advance(18)
  assert(w.actor.grounded)
  w.run({type:'sit',id},'agent')
  w.advance(4)
  assert.equal(w.actor.transition?.kind,'sit',id)
}

function roundTrip(w:World){
  const data:Save=JSON.parse(JSON.stringify(w.save()))
  const expected=structuredClone(data.state.actor)
  assert.equal(w.resume(data),'exact')
  assert.deepEqual(data.state.actor,expected)
  assert.deepEqual(JSON.parse(JSON.stringify(w.actor)),expected)
}

test('restore / both bench slopes, the apron, the pond and a level seat resume in all three phases',()=>{
  const w=new World(campus,true)
  try{
    for(const id of ['street.hall.east-1.right','street.hall.west-1.left','street.apron.1.left',
      'street.pond.right','street.east.1.left']){
      sit(w,id)
      roundTrip(w)
      finish(w)
      w.advance(12)
      assert.equal(w.actor.seated?.slot,id)
      roundTrip(w)
      w.run({type:'stand'},'agent')
      w.advance(4)
      assert.equal(w.actor.transition?.kind,'stand',id)
      roundTrip(w)
      finish(w)
      assert.equal(w.actor.seated,null)
      w.advance(15)
      assert(w.actor.grounded)
    }
  }finally{w.dispose()}
})

test('restore / the uphill pond seat rejects a displaced dock, wrong gaze, host and neighbour',()=>{
  const w=new World(campus,true),id='street.pond.right'
  try{
    const reject=(edit:(a:Actor)=>void)=>{
      const before=w.save(),bad=structuredClone(before)
      edit(bad.state.actor)
      assert.throws(()=>w.resume(bad),/invalid-seat/)
      assert.deepEqual(w.save(),before)
    }
    sit(w,id)
    reject(a=>{a.transition!.dock[0]+=.0301})
    reject(a=>{a.transition!.yaw+=.0101})
    reject(a=>{a.transition!.id='street.pond.left'})
    finish(w)
    w.advance(12)
    assert.equal(w.actor.seated?.slot,id)
    // Move just beyond tolerance towards the flat support. A yaw-only
    // reconstruction would accept this forged position on the rolled bench.
    const {e,slot}=w.seats.byKey.get(id)!
    const flat=e.p[1]+slot.at[1]-slot.height
    const direction=Math.sign(flat-w.actor.p[1])
    assert(Math.abs(flat-w.actor.p[1])>.01)
    reject(a=>{a.p[1]+=.0301*direction})
    reject(a=>{a.seated!.host='street.apron.1'})
    reject(a=>{a.seated!.yaw-=.0101})
    w.run({type:'stand'},'agent')
    w.advance(4)
    assert.equal(w.actor.transition?.kind,'stand')
    reject(a=>{a.transition!.dock[2]+=.0301})
    reject(a=>{a.transition!.yaw-=.0101})
  }finally{w.dispose()}
})
