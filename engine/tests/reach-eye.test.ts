// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {ReachEye} from '../src/view/reachEye'

test('pickup camera / no change for shelves, free grips or a gaze already forward of the guard',()=>{
  const lens=new ReachEye()
  for(let age=1;age<58;age++){
    assert.equal(lens.advance(1/90,.1,.35),0)
    assert.equal(lens.advance(1/90,.1,.35,{age,contact:24},.8),0)
    assert.equal(lens.advance(1/90,.61,.54,{age,contact:29},.12),0)
  }
})

test('pickup camera / accelerating or cancelling a low reach releases the eye smoothly at different frame rates',()=>{
  for(const fps of [30,60,90,120]){
    const lens=new ReachEye()
    const dt=1/fps
    let last=0
    for(let age=1;age<=23;age+=90/fps){
      const next=lens.advance(dt,.08,.32,{age,contact:29},.12)
      assert(next>=last&&next-last<=1.91*dt)
      last=next
    }
    assert(last>.2)
    for(let i=0;i<fps;i++){
      const next=lens.advance(dt,.08,.32)
      assert(next<=last&&last-next<=1.35*dt)
      last=next
    }
    assert.equal(last,0)
    assert(lens.advance(dt,.05,.32,{age:16,contact:18},.1)>0)
    lens.reset()
    assert.equal(lens.advance(dt,.05,.32),0)
  }
})
