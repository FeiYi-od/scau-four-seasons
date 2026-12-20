// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {raiseTime,screenLift,stepHandset,stowTime} from '../src/ui/handset'
test('device leaves the pocket and reaches the chest before the screen opens at any refresh',()=>{
  for(const hz of [24,30,60,90,120,144,240]){
    let u=0
    for(let i=1;i<=Math.ceil(hz*raiseTime);i++){
      const old=u
      u=stepHandset(old,1/hz,true)
      assert.ok(u>old&&u<=1)
      assert.ok(screenLift(u)>=screenLift(old))
      if(u<=.63)assert.equal(screenLift(u),0)
    }
    assert.equal(screenLift(u),1)
    for(let i=0;i<Math.ceil(hz*stowTime);i++)u=stepHandset(u,1/hz,false)
    assert.equal(u,0)
  }
})
test('P, P during the draw, page change, no elapsed time and reduced motion',()=>{
  for(const u of [.01,.38,.64,.83,.98]){
    const back=stepHandset(stepHandset(u,raiseTime*.01,true),stowTime*.01,false)
    assert.ok(Math.abs(back-u)<1e-9)
    assert.equal(stepHandset(u,0,false),u)
    assert.equal(stepHandset(u,0,true,true),1)
    assert.equal(stepHandset(u,0,false,true),0)
  }
})

import {HandsetTouch} from '../src/view/handsetTouch'
test('phone gestures / low and high presentation rates reach the glass and then rest',()=>{
  for(const hz of [9,13,24,30,60,90,144,240]){
    const f=new HandsetTouch()
    f.point(.91,.12)
    let contact=false,elapsed=0
    while(f.current&&elapsed<2){
      const u=f.current.phase
      if(u>=.47&&u<=.55)contact=true
      assert.equal(f.current.x,.91)
      f.advance(0)
      assert.equal(f.current?.phase,u)
      f.advance(1/hz)
      elapsed+=1/hz
    }
    assert(contact,'missed glass '+hz)
    assert(elapsed>=.62-1e-8&&elapsed<.62+2/hz+1e-8)
    assert.equal(f.current,undefined)
  }
})
test('phone gestures / no backlog, invalid coordinates, interruption and reduced motion',()=>{
  const f=new HandsetTouch()
  const invalid=new HandsetTouch()
  invalid.point(NaN,.8)
  assert(!invalid.current)
  f.point(.24,.88)
  for(let i=0;i<100;i++)f.point(i/99,-1)
  for(let i=0;i<45;i++)f.advance(.01)
  assert.deepEqual([f.current?.x,f.current?.y],[1,0])
  f.advance(0,true)
  assert(!f.current)
  for(let i=1;i<=58;i++){
    const p=new HandsetTouch()
    p.point(.12,.35)
    for(let j=0;j<i;j++)p.advance(.01)
    const phase=p.current!.phase
    p.point(0,0);p.cancel()
    for(let j=0;j<23;j++){
      p.advance(.01)
      if(p.current)assert(phase<.5?p.current.phase<phase:p.current.phase>phase)
    }
    assert(!p.current)
  }
})

test('phone gestures / the glass waits for the fingertip even if another button supersedes it',()=>{
  const taps=new HandsetTouch()
  assert(!taps.beforeContact)
  taps.point(.4,.6)
  for(let i=0;i<22;i++)taps.advance(.01)
  assert(taps.beforeContact)
  for(let i=0;i<9;i++)taps.advance(.01)
  assert(!taps.beforeContact)
  taps.point(.53,.47)
  assert(taps.beforeContact)
  for(let i=0;i<37;i++)taps.advance(.01)
  assert(taps.beforeContact)
  taps.cancel()
  assert(!taps.beforeContact)
})
