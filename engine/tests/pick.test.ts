// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {campusInputs} from '../src/adapters/campus'
import {arenaSource} from '../src/adapters/arenaSource'
import index from '../src/adapters/arenaInstances.json'
import {compile,hash} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import type {Physics} from '../src/kernel/physics'
import {SeatIndex} from '../src/systems/transfer'
import {seatFinish} from '../src/view/arena/seating'
import {registerModel} from '../src/view/modelSource'
import {Partitions} from '../src/view/partitions'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'

async function make(){
  const bytes=readFileSync('public/models/arena.glb.gz')
  assert.equal(index.modelSha256,hash(bytes))
  const glb=await new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
    .parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')
  const def=compile(campusInputs().filter(i=>(i.data as Pack).id==='arena'),'campus')
  const root=glb.scene,scene=new T.Scene(),camera=new T.PerspectiveCamera(67,11/7,.055,330)
  registerModel('arena',glb,false)
  arenaSource(root)
  seatFinish(root,false,false)
  scene.add(root);scene.updateMatrixWorld(true)
  const partition=new Partitions(false,false)
  partition.add(root);scene.updateMatrixWorld(true)
  const bindings=new Map(def.entities.flatMap(e=>e.view?.node?[[e.id,{mesh:root.getObjectByName(e.view.node)}]]:[]))
  const w={def,state:{tick:45},defs:new Map(def.entities.map(e=>[e.id,e])),seats:new SeatIndex(def.entities,{} as Physics)}
  const view={scene,camera,bindings,w,player:{root:new T.Group()}} as unknown as View
  function target(from:number[],to:number[],fov=66){
    camera.position.fromArray(from);camera.lookAt(new T.Vector3().fromArray(to))
    camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    partition.update(camera)
    return pick(view,.5,.5)
  }
  return {glb,root,view,target}
}

test('GLB seat number resolves to one Blender array vertex at all tiers and after the visible set changes',async()=>{
  const {view,root,target}=await make()
  const bank=root.getObjectByName('instance-seatcharcoal')!
  root.children.forEach(o=>o.visible=o===bank)
  for(const [z,x,fov,level] of [[558,146,67,'detail'],[548,147,44,'source'],[524,148,30,'far'],[558,146,84,'detail']] as const){
    const frame=target([x,1.68,z],[146.194,.889,559.37],fov)
    const hit=frame.hits[0]
    assert.equal(hit?.instance,'instance-seat.charcoal#196')
    assert.equal(hit.glb?.level,level)
    assert.equal(hit.glb?.ordinal,196)
    assert.equal(hit.glb?.primitive,0)
    assert.equal(hit.glb?.nodeIndex,6)
    assert.equal(hit.glb?.face===undefined,level==='detail')
    assert.equal(hit.part,'arena.chair.p146194-288-559214')
    assert.equal(hit.blender?.object,'阵列 / seat.charcoal.003')
    assert.equal(hit.blender?.vertex,48)
    assert.deepEqual(hit.slots,['arena.main-stands-south.row1-x146194'])
    assert.equal(hit.slotSources[0].source.origin,hit.instance)
    assert.equal(hit.entity,'arena.main-stands-south')
    assert.equal(frame.tick,45)
    assert.deepEqual(frame,pick(view,.5,.5))
    target([169,7,554],[169,4,565])
  }
  for(const pos of [NaN,Infinity,-.001,1.01])assert.throws(()=>pick(view,pos,.5),/screen/)
})

test('instanced bench primitives retain punctuation, shared slot identities and the closest usable address',async()=>{
  const {root,target}=await make()
  root.children.forEach(o=>o.visible=o.name==='instance-bench1800')
  const left=target([130.64,1.54,518],[130.64,.548,516.57]).hits[0]
  const right=target([131.48,1.54,518],[131.48,.548,516.57]).hits[0]
  for(const hit of [left,right]){
    assert.equal(hit?.instance,'instance-bench.1800#0')
    assert.equal(hit.blender?.object,'阵列 / bench.011')
    assert.equal(hit.slots.length,2)
    assert.equal(hit.glb?.nodeIndex,3)
    assert.notEqual(hit.glb?.primitive,undefined)
    assert(hit.slots.includes(hit.nearestSlot!))
  }
  assert.notEqual(left.nearestSlot,right.nearestSlot)
})

test('a compacted facade triangle maps to the actual original primitive index without touching the model',async()=>{
  const {root,target,glb}=await make()
  root.children.forEach(o=>o.visible=o.name==='facade')
  root.getObjectByName('facade')!.children.slice(1).forEach(o=>o.visible=false)
  const sample=[140,1.7,511.45]
  const a=target([140,1.7,508],sample,49).hits[0]
  const b=target([140,1.7,492],sample,86).hits[0]
  assert(a&&b)
  assert.equal(a.entity,'arena.shell')
  assert.equal(a.glb?.level,'filtered')
  assert.notEqual(a.glb?.face,undefined)
  assert.notEqual(a.face,b.face)
  assert.equal(a.glb?.face,b.glb?.face)
  const mat=glb.parser.json.meshes[a.glb!.mesh!].primitives[a.glb!.primitive!].material
  assert.equal(glb.parser.json.materials[mat].name,a.material)
})
