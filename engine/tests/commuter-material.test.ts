// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {prepareCommuter} from '../src/view/vehicle/commuter'

test('a shared palette material changes only on the marked GLB geometry and composes once',()=>{
  const root=new T.Group(),source=new T.MeshStandardMaterial()
  let previous=0
  source.onBeforeCompile=()=>{previous++}
  const stock=new T.Mesh(new T.BoxGeometry(),source)
  const regular=new T.Mesh(new T.BoxGeometry(),source)
  const marked=stock.geometry.getAttribute('position').count
  stock.geometry.setAttribute('_ws_pbr',new T.Uint16BufferAttribute(new Uint16Array(marked*2),2,true))
  root.add(stock,regular)
  prepareCommuter(root)
  assert.equal(regular.material,source)
  assert.notEqual(stock.material,source)
  assert.notEqual(stock.material.customProgramCacheKey(),source.customProgramCacheKey())
  const shelf=stock.material
  prepareCommuter(root)
  assert.equal(stock.material,shelf)
  const shader={...T.ShaderLib.standard}
  stock.material.onBeforeCompile(shader as Parameters<T.Material['onBeforeCompile']>[0],{} as T.WebGLRenderer)
  assert.equal(previous,1)
  assert(shader.vertexShader.includes('wsFinish=_ws_pbr'))
  assert(shader.fragmentShader.includes('roughnessFactor=wsFinish.x'))
  assert(shader.fragmentShader.includes('metalnessFactor=wsFinish.y'))
  assert.equal(shader.fragmentShader.split('varying vec2 wsFinish;').length,2)
})

test('a cable end attached to the frame cancels steering without cancelling chassis lean',()=>{
  const frame=new T.Group(),fork=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
  const n=fork.geometry.getAttribute('position').count
  fork.geometry.setAttribute('_ws_pbr',new T.Uint16BufferAttribute(new Uint16Array(n*2),2,true))
  fork.geometry.setAttribute('_ws_cable',new T.Uint16BufferAttribute(new Uint16Array(n),1,true))
  frame.add(fork)
  frame.rotation.z=-.2
  fork.rotation.y=.5
  frame.updateMatrixWorld(true)
  prepareCommuter(frame)
  const material=fork.material
  const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>}
  const renderer={} as T.WebGLRenderer
  material.onBeforeCompile(shader as Parameters<T.Material['onBeforeCompile']>[0],renderer)
  material.onBeforeRender(renderer,new T.Scene(),new T.PerspectiveCamera(),fork.geometry,fork,frame)
  const p=new T.Vector3(1,.3,-.2)
  const measured=p.clone().applyMatrix3(shader.uniforms.wsUnsteer.value).applyMatrix4(fork.matrixWorld)
  assert(measured.distanceTo(p.applyMatrix4(frame.matrixWorld))<1e-6)
})
