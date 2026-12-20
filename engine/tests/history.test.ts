// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {History} from '../src/kernel/events'
import {Playback,preflight} from '../src/kernel/replay'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import type {Recording} from '../src/kernel/protocol'

test('immutable event payloads and observer snapshots cannot corrupt the next listener',()=>{
  const h=new History(),data={points:[[1,2,3]]}
  let seen=0
  h.subscribe(events=>{
    assert.throws(()=>Object.assign(events[0].data!,{points:[[2]]}))
    assert.throws(()=>Object.assign(events,{0:null}))
    assert.throws(()=>h.restore(5),/observer-read-only/)
    seen++
  })
  h.subscribe(events=>{if(JSON.stringify(events[0].data)==='{"points":[[1,2,3]]}')seen++})
  h.emit({tick:1,type:'hello',origin:'system',subject:'door',data})
  data.points[0][0]=7
  h.flush()
  assert.equal(seen,2)
  assert.equal(h.seq,1)
})
test('retention, filtering, paging and missing parents are explicit',()=>{
  const h=new History(4)
  for(let i=1;i<=6;i++)h.emit({origin:'physics',type:'contact',subject:i%2?'a':'b',tick:i,cause:i>1?i-1:undefined})
  h.flush()
  const first=h.since(0,{subject:'a'},1)
  assert.equal(first.truncated,true)
  assert.equal(first.cursor,3)
  assert.equal(first.more,true)
  const last=h.since(first.cursor,{subject:'a'},1)
  assert.deepEqual(last.events.map(x=>x.id),[5])
  assert.equal(last.cursor,6)
  assert.equal(last.more,false)
  assert.deepEqual(h.trace(5).path.map(e=>e.id),[3,4,5])
  assert.deepEqual(h.trace(5).children,[6])
  assert.equal(h.trace(5).missing,2)
  assert.throws(()=>h.since(-1))
  h.restore(1)
  assert.equal(h.since(6).truncated,true)
  assert.equal(h.since().epoch,1)
})

await ready()
const map=compile(loadSources('workshop'),'workshop')
test('a malformed or privileged recording cannot consume a checkpoint',()=>{
  const w=new World(map)
  try{
    w.advance(5)
    const save=w.save()
    const log:Recording={version:map.version,base:save,ticks:10,steps:[
      {origin:'agent',cmd:{type:'jump'},tick:5},{origin:'agent',cmd:{type:'time',hour:3},tick:4}]}
    assert.throws(()=>new Playback(w,log),/invalid-timeline/)
    log.steps[1].tick=7;log.steps[1].origin='debug'
    assert.throws(()=>new Playback(w,log),/invalid-origin/)
    assert.throws(()=>w.request({type:'time',hour:2},'rule'),/invalid-origin/)
    log.steps[1].origin='agent';log.steps[1].cmd={type:'debug.pose',p:[1,2,3],yaw:0}
    assert.throws(()=>preflight(map,log),/debug-only/)
    assert.deepEqual(w.save(),save)
  }finally{w.dispose()}
})
test('review advances at fixed steps with cloned inputs and exact bounds',()=>{
  const w=new World(map)
  try{
    const log:Recording={version:map.version,ticks:9,steps:[{origin:'agent',cmd:{type:'time',hour:14},tick:2}]}
    const stream=new Playback(w,log)
    log.steps.length=0
    stream.advance(3)
    assert.equal(w.state.hour,14)
    assert.equal(stream.remaining,6)
    assert.throws(()=>stream.advance(7),/invalid-interval/)
    stream.advance(6)
    assert.equal(w.state.tick,9)
    const event=w.events.since(0,{type:'time.changed'}).events[0]
    assert.deepEqual(w.events.trace(event.id).path.map(e=>e.type),['command.requested','time.changed'])
    const obj=w.nearby(20)[0]
    obj.p[0]+=20
    assert.notEqual(w.position(obj.id)[0],obj.p[0])
  }finally{w.dispose()}
})
