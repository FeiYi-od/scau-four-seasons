// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {plane} from '../src/kernel/math'

await ready()
const campus=compile(loadSources('campus'),'campus')

test('loose cargo off the route leaves far directions alone, on the route it forces a real detour',()=>{
  const w=new World(campus,true)
  try{
    w.advance(24)
    for(const cmd of ['summon','ride'] as const)w.run({type:cmd,id:'fleet.blue'},'agent')
    w.advance(w.actor.transition!.duration+2)
    const nav=w.space.navigation,road=nav.outdoor!,g=road.roads
    const plan=()=>nav.to('campus.plot.205495150')
    const baseline=plan()
    assert(baseline.reachable&&baseline.parking&&baseline.advisory)
    const move=(x:number,z:number)=>{
      const y=road.surfaceAt(x,z)+.249
      assert(w.run({type:'debug.place',id:'freight.crate',p:[x,y,z]},'debug').some(e=>e.type==='debug.moved'))
      const avoid=nav.avoid()
      assert(avoid?.has(g.cell(x,z)))
      const snapshot=JSON.stringify([w.state,w.events.seq,w.recording])
      const trip=plan()
      assert(trip.reachable)
      const clear=(points:typeof trip.points)=>points.every((b,i)=>!i||road.clear(points[i-1],b,{avoid,riding:true}))
      assert(clear(trip.points))
      assert.equal(JSON.stringify([w.state,w.events.seq,w.recording]),snapshot)
      return {trip,blocked:!clear(baseline.points)}
    }
    for(const [x,z] of [[147,476],[95,469],[95,471]]){
      const {trip,blocked}=move(x,z)
      assert(!blocked)
      assert.deepEqual(trip,baseline)
    }
    const {trip,blocked}=move(147,480)
    assert(blocked)
    assert.notDeepEqual(trip.points,baseline.points)
    assert.deepEqual(trip.advisory,baseline.advisory)
    assert(trip.parking&&plane(trip.parking,baseline.parking)<.01)
    assert.deepEqual(move(147,476).trip,baseline)
  }finally{w.dispose()}
})

test('a transient block at a diagonal corner or a destination still uses the live mask',()=>{
  const w=new World(campus)
  try{
    const road=w.space.navigation.outdoor!,g=road.roads
    const a=road.point(g.cell(113,481)),b=road.point(g.cell(114,482))
    const diagonal=road.route(a,b)
    assert(diagonal&&diagonal.points.length===2)
    for(const k of [g.cell(114,481),g.cell(113,482),g.cell(114,482)]){
      const avoid=new Set([k])
      const trip=road.route(a,b,{avoid},new Set())
      assert(trip)
      assert.notDeepEqual(trip.points,diagonal.points)
      assert(trip.points.every((p,i)=>road.clear(i?trip.points[i-1]:p,p,{avoid})))
    }
  }finally{w.dispose()}
})
