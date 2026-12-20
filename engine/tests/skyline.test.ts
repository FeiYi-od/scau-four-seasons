// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {canCast,receiverCoverage,Skyline} from '../src/view/lighting/skyline'

const eye=new T.Vector3(-743,8,140)
const ray=new T.Vector3(.43,.6,-.55).normalize()
function harness(){
  const original=new T.WebGLRenderTarget(2,2)
  let target:T.WebGLRenderTarget|null=original,views=0,count=0
  const r={
    info:{autoReset:true},
    shadowMap:{autoUpdate:true,needsUpdate:true},
    getRenderTarget:()=>target,
    setRenderTarget:(t:T.WebGLRenderTarget|null)=>target=t,
    render(scene:T.Scene){
      assert.equal(r.info.autoReset,false)
      assert.equal(r.shadowMap.autoUpdate,false)
      assert.equal(r.shadowMap.needsUpdate,false)
      assert.ok(target?.depthTexture)
      count=scene.children.length
      views++
    }}
  const city=new Skyline()
  function frame(p=eye,n=ray,revision=0,light=1){
    city.update(r as unknown as T.WebGLRenderer,p,n,light,1,revision,[])
    assert.equal(r.info.autoReset,true)
    assert.equal(r.shadowMap.autoUpdate,true)
    assert.equal(r.shadowMap.needsUpdate,true)
    assert.equal(target,original)
    return views
  }
  return {frame,city,renderer:r,count:()=>count}
}

test('a covered or dark spawn exposes a comparison texture only after its first successful projection',()=>{
  const {frame,city,renderer}=harness()
  const sampled=()=>city.uniforms.cityDepth.value
  const draw=renderer.render
  for(let i=0;i<5;i++){
    assert.equal(frame(eye,ray,i,0),0)
    assert.equal(sampled(),null)
  }
  renderer.render=()=>{throw Error('renderer suspended')}
  assert.throws(()=>frame(),/suspended/)
  assert.equal(sampled(),null)
  renderer.render=draw
  assert.equal(frame(),1)
  const valid=sampled()
  assert.ok(valid?.isDepthTexture)
  assert.equal(valid.compareFunction,T.LessEqualCompare)
  assert.equal(frame(eye,ray,0,0),1)
  assert.equal(sampled(),valid)
})

test('solar projection is page-aware, bounded, and immediately follows travel and abrupt sunlight',()=>{
  const {frame}=harness()
  assert.equal(frame(),1)
  for(let i=0;i<8;i++)assert.equal(frame(eye.clone().addScalar(.1)),1)
  assert.equal(frame(eye,ray,1),2)
  for(let i=0;i<4;i++)assert.equal(frame(eye,ray,i+2),2)
  assert.equal(frame(eye,ray,7),3)
  const street=new T.Vector3(120,7,305)
  assert.equal(frame(street,ray,7),4)
  const rotated=ray.clone().applyAxisAngle(new T.Vector3(0,1,0),.14)
  assert.equal(frame(street,rotated,7),5)
  assert.equal(frame(eye,ray,8,0),5)
  assert.equal(frame(eye,ray,8),6)
  assert.equal(receiverCoverage(1,0),0)
  assert.equal(receiverCoverage(.105,1),0)
})
test('walking translations snap to whole depth texels, even far from the origin',()=>{
  const {frame,city}=harness()
  for(const sun of [ray,new T.Vector3(0,1,0),new T.Vector3(.02,.14,.99).normalize()]){
    frame(eye,sun)
    const world=new T.Vector3(-752.66,4.2,150.5)
    const before=world.clone().applyMatrix4(city.uniforms.cityTransform.value)
    frame(eye.clone().add(new T.Vector3(8.703,.2,-2.48)),sun)
    const delta=world.applyMatrix4(city.uniforms.cityTransform.value).sub(before).multiplyScalar(city.metrics.resolution)
    for(const axis of [delta.x,delta.y])assert.ok(Math.abs(axis-Math.round(axis))<1e-6)
  }
})
test('sunlight cannot schedule a missing upload or cast from a label, a glass pane or microscopic detail',()=>{
  const node=new T.Mesh(new T.BoxGeometry(8,7,18))
  const c={mesh:node,count:12,box:new T.Box3().setFromCenterAndSize(eye,new T.Vector3(8,7,18)),level:1,material:0,uploaded:true}
  assert.ok(canCast(c,eye))
  for(const change of [{material:1},{material:2},{level:2},{uploaded:false},{box:new T.Box3(eye,eye)}])
    assert.ok(!canCast({...c,...change},eye))
  assert.ok(!canCast(c,new T.Vector3()))
})
test('structural depth uses the unpartitioned index, with no shared draw range or shader state',()=>{
  const {city,frame,count,renderer}=harness()
  const root=new T.Group()
  root.position.copy(eye)
  const mesh=new T.Mesh(new T.BoxGeometry(6,14,28))
  root.add(mesh)
  city.structure(mesh)
  mesh.geometry.setIndex([0,1,2])
  mesh.geometry.setDrawRange(0,0)
  frame()
  assert.equal(count(),1)
  assert.equal(city.metrics.faces,12)
  frame(new T.Vector3())
  assert.equal(count(),0)
  assert.throws(()=>city.structure(new T.InstancedMesh(mesh.geometry,mesh.material,1)))
  renderer.render=()=>{throw Error('renderer suspended')}
  assert.throws(()=>frame(),/renderer suspended/)
  assert.ok(renderer.info.autoReset&&renderer.shadowMap.needsUpdate&&renderer.shadowMap.autoUpdate)
  assert.equal(renderer.getRenderTarget()?.width,2)
})
