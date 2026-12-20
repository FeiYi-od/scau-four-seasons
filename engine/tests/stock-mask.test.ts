// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,Box3} from 'three'
import {StockMask} from '../src/view/stockMask'
import type {StockProjection} from '../src/content/surface'

const index:StockProjection={geometry:'g',pages:['near','mid'],units:[
  ['a',[0,0,0],[0,0,0],0,0,0,0,2,[0,2,1,1,1,4,0,1]],
  ['b',[0,0,0],[0,0,0],0,0,0,0,1,[0,2,2,1]]
]}
const data=()=>new Int16Array(Array.from({length:27},(_,i)=>i+1))
const attribute=()=>new BufferAttribute(data(),3)
test('hidden stock follows pages before arrival, across eviction, and back to parking',()=>{
  const m=new StockMask(index,'g')
  assert(!m.setHidden('unknown',true))
  assert(m.setHidden('a',true))
  const n=attribute(),mid=attribute()
  m.attach('near',i=>i===2?n:undefined)
  m.attach('mid',i=>i===4?mid:undefined)
  assert.deepEqual(n.array,data().fill(0,9,18))
  assert.deepEqual(mid.array,data().fill(0,0,9))
  assert(m.setHidden('b',true))
  assert.deepEqual(n.array,data().fill(0,9))
  const version=n.version
  m.setHidden('a',true)
  assert.equal(n.version,version)
  m.detach('near')
  const fresh=attribute()
  m.attach('near',()=>fresh)
  assert.deepEqual(fresh.array,n.array)
  m.setHidden('a',false)
  assert.deepEqual(fresh.array,data().fill(0,18))
  assert.deepEqual(mid.array,data())
  m.setHidden('b',false)
  assert.deepEqual(fresh.array,data())
})
test('only moved faces change, and a widened fragment never wraps a signed vertex',()=>{
  const d=structuredClone(index)
  d.units[0][1]=[20,2,-3]
  const m=new StockMask(d,'g')
  const shifted=m.align('near',2,data(),0,0,0,.0005)
  assert(shifted instanceof Float32Array)
  assert.deepEqual([...shifted.slice(0,9)],[...data().slice(0,9)])
  assert.deepEqual([...shifted.slice(9,12)],[40010,4011,-5988])
  assert.deepEqual([...shifted.slice(18)],[...data().slice(18)])
  assert(m.bounds('near',new Box3()).max.x>21)
})
test('reject stale, partial and overlapping masks before touching a page',()=>{
  assert.throws(()=>new StockMask(index,'wrong'),/geometry/)
  const a=structuredClone(index)
  a.units[1][8][2]=1
  assert.throws(()=>new StockMask(a,'g'),/Overlapping/)
  assert.throws(()=>new StockMask(index,'g').attach('near',()=>undefined),/layout/)
  assert(!new StockMask(undefined,'none').setHidden('a',true))
})
test('a new bearing rotates every signed piece around its original wheel axis exactly once',()=>{
  const d=structuredClone(index)
  d.units[0][3]=-Math.PI/2
  d.units[0][9]=0
  const m=new StockMask(d,'g')
  const shifted=m.align('near',2,data(),0,0,0,.001)
  assert.deepEqual([...shifted.slice(9,12)],[-12,11,10])
  assert.deepEqual([...shifted.slice(18)],[...data().slice(18)])
  assert.deepEqual([...m.align('mid',4,data(),0,0,0,.001).slice(0,3)],[-3,2,1])
  d.units[0][9]=NaN
  assert.throws(()=>new StockMask(d,'g'),/pose/)
})
