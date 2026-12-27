// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {edgeWeights} from '../src/content/pavingBed'

test('Qilin 54 · both retained returns hash the first child, including its blend',()=>{
  for(const [old,patch,weights,expected] of [
    [[21700,-5733,100,24500,-5895,-1000,18800,-6440,-1000],
      [23914,-5878,-914,24500,-5895,-1000,22364,-6044,-1000],[101,102,103],[102,102,102]],
    [[-21050,-4150,6900,-19850,-4409,8000,-19850,-4265,5850],
      [-20250,-4304,6864,-19850,-4307,6420,-19850,-4265,5850],[100,102,100],[101,101,100]]
  ] as [number[],number[],number[],number[]][]){
    const ink=Uint8Array.from(weights.flatMap(a=>[174,170,153,a])),out=ink.slice()
    edgeWeights(old,patch,0,ink,0,out,0)
    assert.deepEqual([out[3],out[7],out[11]],expected)
    assert.notEqual(out[3],ink[3])
  }
})
