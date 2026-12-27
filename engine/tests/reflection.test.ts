// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import {mirrorView,planarReflection,reflectionPose} from '../src/view/reflection'
import {Partitions,sourceInstance} from '../src/view/partitions'

test('mirror preserves world projection and clips objects below the surface at different heights',()=>{
  const eye=new T.PerspectiveCamera(73,1.6,.06,200)
  const camera=new T.PerspectiveCamera(),uv=new T.Matrix4()
  for(const height of [-2.1,.1,5.9]){
    eye.position.set(4,height+3,5)
    eye.lookAt(2,height,-4);eye.rotateZ(.16)
    eye.setViewOffset(1400,970,78,53,1200,850)
    eye.updateMatrixWorld()
    assert(mirrorView(eye,camera,height,uv))
    const point=new T.Vector3(1.4,height+.8,-4)
    const screen=point.clone().project(camera),tex=point.clone().applyMatrix4(uv)
    const mirrored=point.clone().setY(height-.8).project(eye)
    assert.ok(Math.abs(tex.x-.5-screen.x*.5)<1e-8)
    assert.ok(Math.abs(tex.y-.5-screen.y*.5)<1e-8)
    assert.ok(Math.abs(screen.x+mirrored.x)<1e-8)
    assert.ok(Math.abs(screen.y-mirrored.y)<1e-8)
    assert.ok(screen.z>-1&&screen.z<1)
    assert.ok(point.setY(height-.02).project(camera).z< -1)
    eye.position.y=height
    eye.updateMatrixWorld()
    assert.equal(mirrorView(eye,camera,height,uv),false)
  }
})

test('receivers share one pass, prune branches and restore renderer state even on failure',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera()
  eye.position.set(1,2,4);eye.lookAt(0,0,-1);eye.updateMatrixWorld()
  const a=new T.Mesh(),b=new T.Mesh(),water=new T.Mesh(),outside=new T.Group(),hidden=new T.Mesh()
  hidden.visible=false
  scene.add(a,b,water,outside,hidden)
  const row=new T.InstancedMesh(new T.SphereGeometry(.2,32,20),new T.MeshStandardMaterial(),32)
  for(let i=0;i<32;i++){
    row.setMatrixAt(i,new T.Matrix4().makeTranslation(1,0,i%2?-18:24))
    row.setColorAt(i,new T.Color(i/64,.6,.3))
  }
  row.layers.enable(2)
  const mask=row.layers.mask,partitions=new Partitions(false,false)
  scene.add(row);partitions.add(row);partitions.update(eye)
  assert.equal(row.count,16)
  assert.equal(sourceInstance(row,0),1)
  let mirrorRow:T.InstancedMesh|undefined,retired=0
  const player=new T.Mesh()
  scene.add(player)
  let complete=false,prepared=false
  reflectionPose(player,()=>{complete=true;return ()=>{complete=false}})
  const target=new T.WebGLRenderTarget(1,1)
  let current=target,renders=0,fail=false
  const raw={
    info:{render:{frame:1},autoReset:true},shadowMap:{autoUpdate:true,needsUpdate:true},
    autoClear:true,xr:{enabled:true},extensions:{has:()=>true},
    state:{buffers:{depth:{setMask(){}}}},
    getRenderTarget:()=>current,getActiveCubeFace:()=>1,getActiveMipmapLevel:()=>2,
    setRenderTarget:(t:T.WebGLRenderTarget)=>{current=t},
    getDrawingBufferSize:(size:T.Vector2)=>size.set(1500,1000),
    clear(){},
    render(){
      renders++;raw.info.render.frame++
      assert.ok(complete&&prepared)
      const full=row.children[0] as T.InstancedMesh
      assert.equal(row.layers.mask,0)
      assert.equal(full.layers.mask,mask)
      assert.equal(full.count,32)
      assert.equal(full.instanceMatrix.getComponent(0,14),24)
      assert.equal(full.instanceColor!.getX(2),2/64)
      if(!mirrorRow){
        mirrorRow=full
        full.addEventListener('dispose',()=>retired++)
      }
      assert.equal(mirrorRow,full)
      assert(!a.visible&&!b.visible&&!water.visible&&!outside.visible)
      assert(!raw.shadowMap.autoUpdate&&!raw.shadowMap.needsUpdate)
      assert(!raw.info.autoReset&&!raw.xr.enabled)
      assert.notEqual(current,target)
      assert.notEqual(wood.uniforms.reflectionMap.value,current.texture)
      assert.notEqual(pool.uniforms.reflectionMap.value,current.texture)
      draw(b)
      if(fail)throw Error('test failure')
    }
  }
  function draw(mesh:T.Mesh){
    mesh.onBeforeRender(raw as unknown as T.WebGLRenderer,scene,eye,mesh.geometry,mesh.material as T.Material,new T.Group())
  }
  const original=a.onBeforeRender
  const opts={height:.1,include:(o:T.Object3D)=>o!==outside,prepare:(camera:T.PerspectiveCamera)=>{
    assert(!prepared&&camera!==eye)
    assert(Math.abs(camera.position.y+1.8)<1e-7)
    prepared=true
    return ()=>{prepared=false}
  }}
  const wood=planarReflection({...opts,compact:true}),pool=planarReflection(opts)
  wood.bind(a);wood.bind(b);pool.bind(water)
  draw(a);draw(b);draw(water)
  assert.equal(renders,1)
  assert(!complete&&!prepared)
  assert.equal(wood.uniforms.reflectionEnabled.value,1)
  assert.equal(pool.uniforms.reflectionEnabled.value,0)
  assert.equal(wood.uniforms.reflectionTexel.value.x,1/270)
  raw.info.render.frame++;draw(water);draw(a)
  assert.equal(renders,2)
  assert.equal(wood.uniforms.reflectionEnabled.value,0)
  assert.equal(pool.uniforms.reflectionEnabled.value,1)
  raw.info.render.frame++;fail=true
  assert.throws(()=>draw(a),/test failure/)
  assert.equal(row.layers.mask,mask)
  assert.equal(row.children.length,0)
  assert.equal(row.count,16)
  assert.equal(sourceInstance(row,0),1)
  row.dispose()
  assert.equal(retired,1)
  assert(!complete&&!prepared)
  assert(a.visible&&b.visible&&water.visible&&outside.visible&&!hidden.visible)
  assert(raw.info.autoReset&&raw.autoClear&&raw.xr.enabled&&raw.shadowMap.autoUpdate&&raw.shadowMap.needsUpdate)
  assert.equal(current,target)
  wood.dispose();pool.dispose()
  assert.equal(a.onBeforeRender,original)
  assert.equal(wood.uniforms.reflectionMap.value,null)
  planarReflection({height:0,software:true}).bind(a)
  assert.equal(a.onBeforeRender,original)
})

test('vertical glazing reflects moving cameras at the current pose and never shows the world behind the plane',()=>{
  const normal=new T.Vector3(-.0144,0,-1).normalize()
  const base=new T.Vector3(146.5,1.7,511.434)
  const offset=normal.dot(base)
  const eye=new T.PerspectiveCamera(61,1.67,.055,330),mirror=new T.PerspectiveCamera(),uv=new T.Matrix4()
  const sample=base.clone().setY(2.8).addScaledVector(normal,1.4)
  const ghost=sample.clone().addScaledVector(normal,-2.8)
  let last=0
  for(let i=0;i<24;i++){
    eye.position.copy(base).addScaledVector(normal,5)
    eye.position.x+=.1*i
    eye.lookAt(base);eye.updateMatrixWorld()
    assert.ok(mirrorView(eye,mirror,offset,uv,normal))
    const clip=sample.clone().project(mirror),expected=ghost.clone().project(eye)
    assert.ok(Math.abs(clip.x+expected.x)<1e-7)
    assert.ok(Math.abs(clip.y-expected.y)<1e-7)
    assert.ok(clip.z>-1&&clip.z<1)
    assert.ok(ghost.clone().project(mirror).z< -1)
    if(i)assert.notEqual(clip.x,last)
    last=clip.x
  }
  eye.position.copy(ghost);eye.updateMatrixWorld()
  assert.equal(mirrorView(eye,mirror,offset,uv,normal),false)
  assert.throws(()=>planarReflection({height:0,normal:new T.Vector3()}),/plane/)
})
