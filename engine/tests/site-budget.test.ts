// SPDX-License-Identifier: MIT
import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {WorkQueue} from '../src/app/work'
import {SiteBudget} from '../src/view/siteBudget'

const turn=()=>new Promise<void>(resolve=>queueMicrotask(resolve))
const empty=function*(){}
function fixture(){
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(),root=new T.Group()
  const budget=new SiteBudget(scene,new WorkQueue(1),64)
  const geometry=new T.BufferGeometry()
  const color=new T.InterleavedBuffer(new Float32Array(12),4)
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(24),3))
  geometry.setAttribute('alpha',new T.InterleavedBufferAttribute(color,1,3))
  geometry.setAttribute('rgb',new T.InterleavedBufferAttribute(color,3,0))
  geometry.setIndex([0,1,2])
  const attrs=geometry.attributes,index=geometry.index
  const excluded=new T.Mesh(new T.BoxGeometry())
  excluded.visible=false
  root.add(new T.Mesh(geometry),new T.Mesh(geometry),excluded)
  const frame=async(used=0)=>{budget.frame(eye,used);await turn()}
  const fresh=()=>{
    assert.equal(root.parent,null)
    assert.equal(scene.children.length,0)
    assert.equal(geometry.attributes,attrs)
    assert.equal(geometry.index,index)
    assert.equal(geometry.boundingSphere,null)
  }
  return {scene,eye,root,geometry,frame,budget,fresh}
}

test('Site vertices share storage, split at attribute boundaries and never draw or change the original mesh',async()=>{
  const {scene,root,geometry,frame,budget,fresh}=fixture()
  await frame(64)
  const job=budget.prepare(root,empty(),new AbortController().signal)
  fresh()
  for(const expected of [96,48]){
    await frame()
    assert.equal(scene.children.length,1)
    const [proxy]=scene.children[0].children
    assert.ok(proxy instanceof T.Mesh)
    assert.equal(proxy.geometry,geometry)
    assert.equal(proxy.material.visible,false)
    assert.equal(proxy.castShadow,false)
    assert.equal(proxy.frustumCulled,false)
    assert.equal(root.parent,null)
    assert.deepEqual(Object.values(geometry.attributes).map(a=>a.array.byteLength),[expected])
  }
  await frame()
  await job
  fresh()
  assert.equal(budget.metrics.bytes,144)
  assert.equal(budget.metrics.peakBytes,96)
  assert.equal(budget.metrics.uploads,2)
})

test('Cancelling a partly uploaded site restores its attributes before disposal and permits a fresh visit',async()=>{
  const {root,frame,budget,fresh}=fixture(),a=new AbortController()
  await frame()
  const job=budget.prepare(root,empty(),a.signal)
  a.abort()
  await assert.rejects(job,{name:'AbortError'})
  fresh()
  const next=budget.prepare(root,empty(),new AbortController().signal)
  await frame()
  await frame()
  await next
  fresh()
})

test('Boot, travel and capture drains do not wait for another animation frame',async()=>{
  const {root,frame,budget,fresh}=fixture()
  const signal=new AbortController().signal
  await budget.prepare(root,empty(),signal)
  fresh()
  assert.equal(budget.metrics.uploads,0)
  await frame()
  const job=budget.prepare(root,empty(),signal)
  await budget.drain(job)
  fresh()
  assert.equal(budget.metrics.uploads,1)
})

test('A heavy partition generator yields to a displayed frame and closes on cancellation',async()=>{
  const {root,frame,budget,fresh}=fixture(),a=new AbortController()
  let count=0,closed=false
  function* heavy(){
    try{for(;;){count++;yield}}finally{closed=true}
  }
  await frame()
  const job=budget.prepare(root,heavy(),a.signal)
  assert.equal(budget.metrics.slices,1)
  const before=count
  await turn()
  assert.equal(count,before)
  await frame()
  assert.equal(budget.metrics.slices,2)
  assert.ok(count>before)
  a.abort()
  await assert.rejects(job,{name:'AbortError'})
  assert.equal(closed,true)
  fresh()
})
