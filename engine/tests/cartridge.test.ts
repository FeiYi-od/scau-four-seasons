// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {supplyOffset} from '../src/systems/cartridge'
import type {Vec} from '../src/content/schema'
import {dist} from '../src/kernel/math'

test('the toy insert clears the local socket, waits for the palm, then seats with a small rebound',()=>{
  for(const [axis,away] of [
    [[-1,0,0],[-.115,-.128,0]],[[0,-1,0],[0,-.145,0]],[[2,0,0],[.115,-.128,0]]
  ] as [Vec,Vec][]){
    for(const p of [-1,0,.32,.83,1,2])assert.deepEqual(supplyOffset(p,axis),[0,0,0])
    for(const p of [.49,.55,.61])assert(dist(supplyOffset(p,axis),away)<1e-9)
    const depth=dist(supplyOffset(.811,axis),[0,0,0])
    assert(depth>.002&&depth<.003)
    for(let i=0;i<1000;i++)assert(dist(supplyOffset(i/1000,axis),supplyOffset((i+1)/1000,axis))<.002)
  }
  assert.deepEqual(supplyOffset(.6,[0,0,0]),[0,0,0])
})
