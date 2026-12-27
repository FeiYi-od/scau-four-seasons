// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {RoomStream} from '../scripts/rooms/stream'
import {blendCue,validCue,type BodyCue} from '../src/online/cue'
import {expandDelta} from '../src/online/stream'
import {validFrame} from '../src/online/link'
import {RoomGame} from '../src/online/room'
import type {RoomFrame} from '../src/online/types'

function frame():RoomFrame{
  return {tick:3,actors:['a','b','c'].map((id,i)=>({id,name:id,p:[0,0,i],yaw:0,speed:0,mode:'foot'})),events:[]}
}
const grip:BodyCue=['edge',2,1,16,320,0,1540,321,-223,1540,340,223,1540,340,2430,2430,-60,870,0,21,0,0,0,0,0]
const jump:BodyCue=['air',4,226,1000,0,0,0,0]

test('room / posture-only changes, mixed gestures, a missed send and clearing use ordered deltas',()=>{
  const s=new RoomStream(),a=frame()
  s.prepare(a)!.commit()
  const b=structuredClone(a)
  b.tick+=3
  b.actors[0].action='wave'
  b.actors[1].cue=grip
  b.actors[2].action='wave'
  const skipped=s.prepare(b)!
  const c=structuredClone(b)
  c.tick+=3
  c.actors[0].actionId=2
  c.actors[1].cue=jump
  const next=s.prepare(c)!
  assert.equal(skipped.base,a.tick)
  assert.equal(next.base,a.tick)
  const legacy=expandDelta(a,JSON.parse(next.packed!))!
  assert.equal(legacy.actors[1].cue,undefined)
  assert.equal(legacy.actors[0].actionId,2)
  const got=expandDelta(a,JSON.parse(next.body!))!
  assert.deepEqual(got,c)
  assert.equal(a.actors[1].cue,undefined)
  next.commit()
  c.tick+=3
  assert.equal(s.prepare(c),undefined,'standing still should not repeat a posture')
  delete c.actors[1].cue
  const done=s.prepare(c)!
  assert.deepEqual(expandDelta(got,JSON.parse(done.body!)),c)
  assert.deepEqual(got.actors[1].cue,jump)
})
test('room / malformed cues cannot replace a rendered pose or reach a non-walking actor',()=>{
  const session=new RoomGame()
  session.add('a')
  const p={op:'pose',p:[1,0,1],yaw:0,speed:0,mode:'foot'}
  assert.ok(session.input('a',{...p,cue:grip}))
  assert.ok(!session.input('a',{...p,mode:'ride',cue:grip}))
  for(const cue of [['pose',-1,0],['air',0,0,0,0,NaN,0,0],['edge',0],['pose',1,Infinity],['hand',1200],
    [...grip,0],['edge',4,...grip.slice(2)],['pose',0,'0'],new Array(3)]){
    assert.ok(!validCue(cue))
    assert.ok(!session.input('a',{...p,cue}))
    assert.equal(expandDelta(frame(),['m',3,4,[],[],[[0,null,null,cue]]]),undefined)
    const f=frame()
    Object.assign(f.actors[0],{cue})
    assert.equal(validFrame(f),false)
  }
  assert.deepEqual(session.frame().actors[0].cue,grip)
  assert.ok(session.input('a',p))
  assert.equal(session.frame().actors[0].cue,undefined)
})
test('room / hand contact stays fixed between two accepted body heights',()=>{
  const b:typeof grip=[...grip]
  for(const i of [6,9,12])b[i]=Number(b[i])-240
  const mid=blendCue(grip,b,.5)!
  assert.equal(mid[9] as number+120,grip[9])
  assert.equal(mid[12] as number+120,grip[12])
  assert.equal(mid[1],grip[1])
  assert.deepEqual(blendCue(['pose',1000,200],undefined,.25),['pose',750,150])
})
