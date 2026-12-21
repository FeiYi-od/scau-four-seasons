// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {ReceiverVisibility} from '../src/view/lighting/receiver'

function instrument(){
  let ready=false,visible=false,reads=0,open=false,lost=false,disposed=false
  const canvas=new EventTarget(),gl={
    canvas,ANY_SAMPLES_PASSED_CONSERVATIVE:1,QUERY_RESULT_AVAILABLE:2,QUERY_RESULT:3,
    isContextLost:()=>lost,
    beginQuery(){assert.ok(!open);open=true},
    endQuery(){assert.ok(open);open=false},
    getQueryParameter(_q:object,p:number){
      assert.ok(!lost&&!open)
      if(p===2)return ready
      assert.equal(p,3)
      assert(ready,'must never request an unfinished GPU result')
      reads++
      ready=false
      return visible
    },
    createQuery:()=>({}),deleteQuery:()=>{disposed=true}
  }
  const camera=new T.PerspectiveCamera(58,1.8,.05,240),guard=new ReceiverVisibility()
  const api=gl as unknown as WebGL2RenderingContext
  return {camera,api,guard,check:(t:number)=>guard.check(api,camera,t),
    sample(t:number){if(guard.begin(camera,t))guard.end()},
    answer:(value:boolean)=>{ready=true;visible=value},
    loss:()=>{lost=true;canvas.dispatchEvent(new Event('webglcontextlost'))},
    recover:()=>{lost=false},status:()=>({reads,open,disposed})}
}

test('Reflections / a delayed depth result never blocks, and motion or a stale result resets the mirror',()=>{
  const h=instrument()
  h.check(0);h.sample(0)
  h.check(12);h.sample(12)
  assert.equal(h.guard.hidden,false)
  assert.equal(h.guard.samples,1)
  assert.equal(h.status().reads,0)
  h.answer(false);h.check(32)
  assert.equal(h.guard.hidden,true)
  h.camera.position.z+=.07;h.check(47)
  assert.equal(h.guard.hidden,true)
  h.camera.position.z+=2;h.check(61)
  assert.equal(h.guard.hidden,false)
  h.sample(61);h.answer(false);h.check(260)
  assert.equal(h.guard.hidden,false)
  h.sample(261);h.answer(false);h.camera.rotateY(.29);h.check(273)
  assert.equal(h.guard.hidden,false)
  h.sample(275);h.answer(false);h.check(288)
  assert.equal(h.guard.hidden,true)
  h.camera.aspect=1.4;h.camera.updateProjectionMatrix();h.check(300)
  assert.equal(h.guard.hidden,false)
})

test('Reflections / a clearing surface restores the mirror, context loss drops pending requests',()=>{
  const h=instrument()
  h.check(0);h.sample(0);h.answer(false);h.check(16)
  assert(h.guard.hidden)
  h.sample(16);h.answer(true);h.check(32);h.sample(32)
  assert.equal(h.guard.hidden,false)
  assert.equal(h.guard.samples,2,'do not re-probe a visible lake every frame')
  for(let i=0;i<10;i++){h.check(45+i*13);h.sample(45+i*13)}
  assert.equal(h.guard.samples,3)
  h.loss();h.check(205)
  assert(!h.guard.hidden)
  h.recover();h.check(225);h.sample(225)
  assert.equal(h.guard.samples,4)
})

test('Reflections / never write colour or depth in the probe, and keep nested scene draws out of the query',()=>{
  const h=instrument(),mesh=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial())
  let active=false,draws=0,mirrors=0
  mesh.onBeforeRender=()=>{assert(!h.status().open);mirrors++}
  const renderer={getContext:()=>h.api,renderBufferDirect(_c:unknown,_s:unknown,g:T.BufferGeometry,m:T.ShaderMaterial){
    draws++
    assert.equal(g,mesh.geometry)
    assert(h.status().open&&!m.depthWrite&&!m.colorWrite&&m.depthTest)
    if(draws===1)throw Error('probe interrupted')
  }} as unknown as T.WebGLRenderer
  h.guard.bind(mesh,()=>active)
  const call=()=>mesh.onBeforeRender(renderer,new T.Scene(),h.camera,mesh.geometry,mesh.material,new T.Group())
  call()
  assert.equal(draws,0)
  active=true
  assert.throws(call,/interrupted/)
  assert.equal(h.status().open,false)
  h.answer(false);call()
  assert.equal(draws,2)
  assert.equal(mirrors,3)
  mesh.material.dispose()
  assert.equal(h.status().disposed,true)
})
