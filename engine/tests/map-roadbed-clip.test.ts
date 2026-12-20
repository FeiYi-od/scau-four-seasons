// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {subtract,clearance} from '../scripts/inspection/roadbed/edges'
import type {Vec} from '../src/content/schema'

const pavement:Vec[]=[[0,1,0],[0,1.2,2],[2,1.4,0]]
test('roadbed / clip a quay crossing the pavement without flattening its slope',()=>{
  const stone:Vec[]=[[.5,4,-1],[.5,4,3],[3,4,0]]
  const pieces=subtract(pavement,stone)
  assert.ok(pieces.length)
  for(const p of pieces){
    assert.ok(clearance(p,stone)>.01)
    for(const [x,y,z] of p){
      assert.ok(x<.5)
      assert.ok(Math.abs(y-(1+.2*x+.1*z))<1e-7)
    }
  }
  assert.deepEqual(subtract(pavement,pavement),[])
  assert.deepEqual(subtract(pavement,[[3,1,0],[3,1,1],[4,1,0]]),[pavement])
})
test('roadbed / keep pavement on both sides of a narrow water cut and a projected vertical wall',()=>{
  for(const obstacle of [
    [[.3,0,-1],[.31,0,-1],[.31,0,2]],
    [[.3,0,-1],[.3,2,-1],[.3,0,2]]
  ] as Vec[][]){
    const pieces=subtract(pavement,obstacle)
    assert.ok(pieces.length>=2)
    assert.ok(pieces.every(p=>clearance(p,obstacle)>.01))
    assert.ok(pieces.flat().some(([x])=>x>1.9))
    assert.ok(pieces.flat().some(([x])=>x<.1))
  }
})
