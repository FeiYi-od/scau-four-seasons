// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {planarReflection} from '../src/view/reflection'
import {waterPrograms} from '../src/view/water/programs'

function fixture(){
  const scene=new T.Scene(),root=new T.Group()
  scene.add(root)
  const eye=new T.PerspectiveCamera(60,1,.05,240)
  eye.position.set(0,3,10)
  eye.lookAt(0,0,0)
  eye.updateMatrixWorld()
  const batches:T.Object3D[][]=[]
  let target:T.WebGLRenderTarget|null=null,released=0
  const raw={
    properties:new WeakMap(),extensions:{has:()=>true},info:{programs:[] as object[]},
    getRenderTarget:()=>target,
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget:(t:T.WebGLRenderTarget|null)=>{
      target=t
      target?.addEventListener('dispose',()=>{released++})
    },
    compile(group:T.Group,mirror:T.PerspectiveCamera,world:T.Scene){
      assert.equal(world,scene)
      assert.notEqual(mirror,eye)
      assert.deepEqual(mirror.position.toArray(),[0,-3,10])
      assert(target&&target.width===1&&target.height===1)
      const batch:T.Object3D[]=[]
      group.traverse(o=>{
        batch.push(o)
        raw.info.programs.push({})
        const m=(o as T.Mesh<T.BufferGeometry,T.Material>).material
        if(m.transparent&&m.side===T.DoubleSide&&!m.forceSinglePass)raw.info.programs.push({})
      })
      batches.push(batch)
    }
  }
  const renderer=raw as unknown as T.WebGLRenderer
  const make=(parent:T.Object3D=scene)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial())
    mesh.position.y=1
    parent.add(mesh)
    return mesh
  }
  const queue=waterPrograms(scene,root,36),sheet=make(root)
  const draw=(distance:number)=>{
    scene.updateMatrixWorld()
    queue.prepare(renderer,eye,sheet,0,distance)
  }
  return {scene,root,make,batches,draw,renderer,raw,eye,queue,sheet,released:()=>released}
}

test('water / prime the linear mirror with borrowed meshes and no extra draw',()=>{
  const {scene,root,make,batches,draw,renderer,released}=fixture()
  const visible=make(),below=make(),outside=make(),hidden=make(),other=make(),dry=make(),zero=make()
  make(root)
  hidden.visible=false
  below.position.y=-2
  outside.position.x=110
  dry.userData.reflect=false
  make(dry)
  zero.geometry.setDrawRange(0,0)
  const plane=planarReflection({height:0})
  plane.bind(other)
  const children=scene.children.slice()
  draw(85)
  assert.equal(batches.length,0)
  draw(71)
  draw(70)
  draw(69)
  assert.deepEqual(batches,[[visible]])
  assert.equal(released(),1)
  assert.equal(renderer.getRenderTarget(),null)
  assert.deepEqual(scene.children,children)
  assert.equal(visible.parent,scene)
  assert.equal(plane.uniforms.reflectionMap.value,null)
  plane.dispose()
})

test('water / walking away, a still camera and a blocked parallel compiler do not prime',()=>{
  const {make,draw,batches,raw}=fixture()
  make()
  for(const distance of [43,46,49,52,50,50,50,54,61])draw(distance)
  assert.equal(batches.length,0)
  raw.extensions.has=()=>false
  for(const distance of [59,57,55,53,45,34])draw(distance)
  assert.equal(batches.length,0)
})

test('water / bound the new programs per frame and stop on arrival',()=>{
  const {make,draw,batches,queue,sheet}=fixture()
  for(let i=0;i<10;i++)make()
  for(const d of [68,66,64,62])draw(d)
  assert.deepEqual(batches.map(b=>b.length),[4,4])
  draw(34)
  draw(15)
  assert.equal(queue.wants(sheet),false)
  assert.equal(batches.length,2)
})

test('water / reserve both transparent sides and skip unloaded bank groups between batches',()=>{
  const {scene,make,batches,draw,raw}=fixture()
  for(let i=0;i<3;i++)make()
  const glass=make()
  glass.material.transparent=true
  glass.material.side=T.DoubleSide
  const streamed=new T.Group()
  scene.add(streamed)
  make(streamed)
  for(const d of [68,66,64])draw(d)
  assert.equal(raw.info.programs.length,3)
  scene.remove(streamed)
  draw(62)
  assert.equal(raw.info.programs.length,5)
  assert.deepEqual(batches[1],[glass])
})

test('water / share the primary program, then include only new bank materials',()=>{
  const {make,draw,raw,batches}=fixture()
  const first=make(),twin=make(),state={currentProgram:{}}
  raw.properties.set(first.material,state)
  raw.properties.set(twin.material,state)
  for(const d of [71,69,67])draw(d)
  assert.deepEqual(batches,[[first]])
  const bank=make()
  for(const d of [64,61,56,49,46,42])draw(d)
  assert.equal(batches.length,2)
  assert(batches[1].includes(bank))
  assert(!batches[1].includes(first))
})

test('water / restore the canvas and release the linear target when link submission throws',()=>{
  const {make,draw,raw,released}=fixture()
  make()
  raw.compile=()=>{throw Error('lost')}
  draw(66)
  draw(63)
  assert.throws(()=>draw(60),/lost/)
  assert.equal(released(),1)
  assert.equal(raw.getRenderTarget(),null)
})

test('water / a crossing shares ink with resident ground but needs a separate normal program',()=>{
  const {scene,batches,draw}=fixture()
  const paint=new T.ShaderMaterial()
  function add(x:number,material=paint){
    const g=new T.BoxGeometry()
    g.setAttribute('ink',new T.Uint8BufferAttribute(new Uint8Array(g.attributes.position.count*4),4,true))
    const mesh=new T.Mesh(g,material)
    mesh.position.set(x,1,0)
    scene.add(mesh)
    return mesh
  }
  const deck=add(800),ground=add(0)
  ground.geometry.deleteAttribute('normal')
  add(700,new T.ShaderMaterial())
  for(const d of [70,67,64])draw(d)
  assert.deepEqual(batches,[[ground,deck]])
})
