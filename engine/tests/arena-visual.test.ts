// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type {Pack} from '../src/content/schema'
import {campusInputs} from '../src/adapters/campus'
import {finishCourt,hallWeight} from '../src/view/arena/court'

async function arenaMesh(){
  const bytes=gunzipSync(readFileSync('public/models/arena.glb.gz'))
  // Keep the real quantised geometry, instances and source material names.
  // Only decoding of the two embedded tile images requires a browser.
  const loader=new GLTFLoader().register(()=>({
    name:'WS_arena_inspect',
    loadTexture:async()=>new T.Texture()
  }))
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer,'')).scene
}

test('arena floor uses actual GLB luminaires and fixed footprints without affecting baskets or moving doors',async()=>{
  const root=await arenaMesh()
  const {entities}=campusInputs().find(e=>(e.data as Pack).id==='arena')!.data as Pack
  const basket=root.getObjectByName('instance-basket')!.children as T.Mesh[]
  const source=basket.map(o=>o.material)
  const {lights,fixtures,row,uniforms:u}=finishCourt(root,entities,new T.Texture(),new Set(),false,false)
  assert.equal(lights,192)
  assert.equal(fixtures.length/3,192+24)
  assert.ok(Math.abs(row.w-2.165)<.01)
  assert.ok(Math.abs(u.hallHeight.value-16.096)<.001)
  const {width,height,data}=u.hallField.value.image
  assert.ok(data)
  const {x,z,y,w}=u.hallUV.value
  const sample=(east:number,south:number,channel:number)=>{
    const i=Math.floor((east-x)*z*width),j=Math.floor((south-y)*w*height)
    return data[(j*width+i)*4+channel]
  }
  assert.ok(sample(106.2,554.95,1)>200) // first instance, downward emitter
  assert.equal(sample(110,554.95,1),0)
  assert.ok(sample(179.91,525.47,3)>128)
  assert.equal(sample(179.91,547.9,3),0)
  assert.equal(sample(146.5,516.32,2),0)
  assert.equal(sample(133.4,547.9,2),255)
  assert.equal(sample(150,547.9,2),0)
  assert.ok(basket.every((o,i)=>o.material===source[i]))
  const surfaces:string[]=[]
  root.traverse(o=>{
    if(o instanceof T.Mesh&&o.onBeforeRender!==T.Mesh.prototype.onBeforeRender)surfaces.push(o.material.name)
  })
  assert.deepEqual(surfaces.sort(),['gym-court','gym-terrazzo','gym-wall','gym-wood'])
})

test('court illumination fades continuously at the north threshold',()=>{
  const eye=new T.Vector3(146.5,1.68,515.5)
  let previous=hallWeight(eye)
  assert.equal(previous,0)
  while(eye.z<520){
    eye.z+=.035
    const next=hallWeight(eye)
    assert.ok(next>=previous&&next-previous<.017)
    previous=next
  }
  assert.equal(previous,1)
})

test('real seated eye sees the original indexed charcoal chair restored, never two seats at one address',async()=>{
  const root=await arenaMesh()
  const {seatFinish}=await import('../src/view/arena/seating')
  const {Partitions,sourceInstance}=await import('../src/view/partitions')
  seatFinish(root,false,false)
  const partition=new Partitions(false,false)
  partition.add(root)
  const bank=root.getObjectByName('instance-seatcharcoal')
  assert.ok(bank instanceof T.InstancedMesh)
  const near=bank.getObjectByName(bank.name+'-detail')
  assert.ok(near instanceof T.InstancedMesh)
  const geometry=near.geometry
  geometry.computeBoundingBox()
  assert.ok(Math.abs(geometry.boundingBox!.max.y-.826)<.001)
  assert.ok(Math.abs(geometry.boundingBox!.min.y)<.001)
  assert.ok(geometry.index!.count>bank.geometry.index!.count*10)
  const eye=new T.PerspectiveCamera(67,11/7,.055,330)
  eye.position.set(146.5,1.7,558.1)
  eye.lookAt(146.194,.726,559.214)
  eye.updateMatrixWorld()
  partition.update(eye)
  const seen:number[]=[]
  bank.traverse(o=>{
    if(!(o instanceof T.InstancedMesh))return
    for(let i=0;i<o.count;i++){
      const original:number=sourceInstance(o,i)!
      if(o===near)assert.equal(o.geometry.attributes.sourceOrdinal.getX(i),original)
      if(original===196){
        assert.equal(o,near)
        const p=new T.Matrix4()
        o.getMatrixAt(i,p)
        assert.ok(Math.abs(p.elements[12]-146.194)<.001)
        assert.ok(Math.abs(p.elements[13]+.438-.726)<.001)
        assert.ok(Math.abs(p.elements[14]-559.214)<.001)
      }
      seen.push(original)
    }
  })
  assert.ok(seen.includes(196))
  assert.equal(seen.length,new Set(seen).size)
  eye.position.z=545
  eye.updateMatrixWorld()
  partition.update(eye)
  assert.equal(near.count,0)
})

test('north glazing fits the actual sloped GLB elevation, preserves fixed panels and does not duplicate panes',async()=>{
  const {facadeFinish,glazingPlane,facade}=await import('../src/view/arena/facade')
  const root=await arenaMesh()
  root.updateWorldMatrix(true,true)
  const front=root.getObjectByName('facade')!
  const metal=front.children.find(o=>o instanceof T.Mesh&&o.material.name==='gym-metal') as T.Mesh
  const roles=facadeFinish(metal.geometry)
  const plane=glazingPlane(metal,roles)!
  assert.ok(plane.normal.x<-.014&&plane.normal.x>-.015)
  const anchor=new T.Vector3(146.5,0,511.435)
  assert.ok(Math.abs(plane.normal.dot(anchor)-plane.height)<.002)
  const {Sky}=await import('../src/view/sky')
  const sky=new Sky(new T.Scene(),false)
  const old=metal.geometry.index!.count
  const apply=facade(root,sky,new T.Texture(),new Set(),new T.Group(),false,false)
  assert.equal(typeof apply,'function')
  assert.equal(metal.geometry.index!.count,old)
  const door=root.getObjectByName('north-left')!
  const pane=door.children.find(o=>o instanceof T.Mesh&&o.material.name==='gym-glass') as T.Mesh
  assert.ok(pane.material instanceof T.MeshStandardMaterial)
  assert.equal(pane.material.side,T.FrontSide)
  assert.ok(pane.material.opacity<.3)
})
