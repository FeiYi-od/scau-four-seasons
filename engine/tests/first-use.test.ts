// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {WebGLRenderer} from 'three'
import {FirstUse} from '../src/view/firstUse'

function stage(){
  const calls:number[]=[]
  const driver={parallel:true,lost:false,ms:0}
  const programs=Array.from({length:5},(_,i)=>({
    program:{} as object|null,linked:true,
    isReady(){return this.linked},
    getUniforms(){calls.push(i);driver.ms+=4}
  }))
  const renderer={
    info:{programs},getContext:()=>({isContextLost:()=>driver.lost}),
    extensions:{has:(key:string)=>driver.parallel&&key==='KHR_parallel_shader_compile'}
  } as unknown as WebGLRenderer
  return {driver,programs,calls,cache:new FirstUse(renderer)}
}

test('first use / no eager queries without parallel compile, while lost or on cancelled admission',async()=>{
  const {driver,calls,cache}=stage()
  const cover=new AbortController()
  driver.parallel=false
  await cache.opening(cover.signal)
  cache.coveredFrame()
  driver.parallel=driver.lost=true
  await cache.opening(cover.signal)
  cache.coveredFrame()
  driver.lost=false
  cover.abort()
  await cache.opening(cover.signal)
  assert.deepEqual(calls,[])
})

test('first use / defer incomplete links and ignore released or repeated programs across draws',t=>{
  const {driver,calls,programs,cache}=stage()
  t.mock.method(performance,'now',()=>driver.ms)
  programs[0].program=null
  programs[1].linked=false
  programs.splice(3,0,programs[2])
  cache.coveredFrame()
  assert.deepEqual(calls,[2,3])
  programs[1].linked=true
  cache.coveredFrame()
  cache.coveredFrame()
  assert.deepEqual(calls,[2,3,4,1])
  programs[0]={...programs[0],program:{}}
  cache.coveredFrame()
  assert.deepEqual(calls,[2,3,4,1,0])
})

test('first use / an expensive readiness query yields to the frame without starving later links',t=>{
  const {driver,calls,programs,cache}=stage()
  t.mock.method(performance,'now',()=>driver.ms)
  programs[0].isReady=()=>{driver.ms+=8;return false}
  cache.coveredFrame()
  assert.deepEqual(calls,[])
  cache.coveredFrame()
  assert.deepEqual(calls,[1,2])
  programs.length=1
  programs[0].isReady=()=>true
  cache.coveredFrame()
  assert.deepEqual(calls,[1,2,0])
})

test('first use / respect cancellation across slices and resume remaining programs on the next cover',async t=>{
  const {driver,calls,programs,cache}=stage()
  t.mock.method(performance,'now',()=>driver.ms)
  const cover=new AbortController()
  const opening=cache.opening(cover.signal)
  assert.deepEqual(calls,[0,1])
  cover.abort()
  await opening
  assert.deepEqual(calls,[0,1])
  programs[2].getUniforms=()=>{calls.push(2);driver.ms+=6}
  cache.coveredFrame()
  assert.deepEqual(calls,[0,1,2])
  await cache.opening(new AbortController().signal)
  assert.deepEqual(calls,[0,1,2,3,4])
})

test('first use / a program retired between slices is never queried even if the array reorders',async t=>{
  const {driver,calls,programs,cache}=stage()
  t.mock.method(performance,'now',()=>driver.ms)
  const pending=cache.opening(new AbortController().signal)
  programs.splice(3,1)[0].program=null
  programs.reverse()
  await pending
  assert.deepEqual(calls,[0,1,2,4])
})
