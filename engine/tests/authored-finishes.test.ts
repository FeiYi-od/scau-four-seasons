// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type {WorldDef} from '../src/content/schema'
import {connectAuthoredFinishes,type AuthoredFinishReport} from '../src/view/authoredFinishes'
import {vertex,fragment} from '../src/view/campusMaterials'
import {modelHit,registerModel,sourcePrimitive} from '../src/view/modelSource'
import {surfaceLibrary} from '../src/view/sitePaint'

const expected={
  'path.asphalt':[121,123,119,5],
  'floor.plaza':[188,188,188,80],
  'floor.porcelain':[188,188,188,83],
  'floor.granite':[188,188,188,84],
  'path.stone':[201,191,174,88],
  'path.clay':[172,111,86,89],
  'path.edge':[175,167,151,90]
}
const keys=Object.keys(expected) as (keyof typeof expected)[]

function palette(){
  const library=surfaceLibrary({size:1,data:new Uint8Array(4),axes:Array.from({length:3},()=>[0,0,1,0]),
    rect:[0,0,1,1],volume:[0,1,1]})
  const paint=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    lights:true,defines:{SITE_FINISH:1,SKYLINE:1},uniforms:{...library,
      ...T.UniformsUtils.clone(T.UniformsLib.lights),wetness:{value:0},skyTint:{value:new T.Color()}}})
  Object.assign(paint.defaultAttributeValues,{paneCorner:[0]})
  return paint
}

// One glTF mesh, seven primitives sharing the exact same POSITION and indices.
// Only the ID differs. An exporter can use any display name, colour or locale.
function groupedGLB(){
  const data=Buffer.concat([Buffer.from(new Float32Array([0,0,0,0,0,1,1,0,0,1,0,1]).buffer),
    Buffer.from(new Uint16Array([0,1,2,2,1,3]).buffer)])
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Seven',mesh:0}],
    meshes:[{primitives:keys.map((_,material)=>({attributes:{POSITION:0},indices:1,material}))}],
    materials:keys.map((wushanFinish,i)=>({name:'author-'+i,extras:{wushanFinish},doubleSided:true,
      pbrMetallicRoughness:{baseColorFactor:[.5,.5,.5,1],metallicFactor:0}})),
    buffers:[{byteLength:data.length}],bufferViews:[{buffer:0,byteLength:48},{buffer:0,byteOffset:48,byteLength:12}],
    accessors:[{bufferView:0,count:4,componentType:5126,type:'VEC3',min:[0,0,0],max:[1,0,1]},
      {bufferView:1,count:6,componentType:5123,type:'SCALAR'}]
  }
  const text=Buffer.from(JSON.stringify(doc)),size=(text.length+3)&~3
  const json=Buffer.alloc(size,32);text.copy(json)
  const header=Buffer.from(new Uint32Array([0x46546c67,2,28+size+data.length,size,0x4e4f534a]).buffer)
  const bin=Buffer.from(new Uint32Array([data.length,0x004e4942]).buffer)
  return Uint8Array.from(Buffer.concat([header,json,bin,data])).buffer
}

async function seven(buffer:ArrayBuffer){
  const glb=await new GLTFLoader().parseAsync(buffer,'')
  registerModel('course',glb,false)
  const scene=glb.scene,meshes:T.Mesh[]=[]
  scene.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o)})
  assert.equal(meshes.length,7)
  scene.position.set(1049.3,-8.71,571.5)
  scene.scale.set(1.5,1,.75)
  scene.rotation.y=1.09
  const original=meshes.map(m=>({geometry:m.geometry,source:sourcePrimitive(m),
    material:m.material as T.MeshStandardMaterial}))
  meshes[0].receiveShadow=meshes[0].castShadow=true
  const campus=palette()
  let disposed=0
  campus.uniforms.siteFinish.value.addEventListener('dispose',()=>disposed++)
  const result=connectAuthoredFinishes(scene,campus)
  assert.deepEqual(result,{applied:7,faces:14,byFinish:Object.fromEntries(keys.map(k=>[k,2])),skipped:[]})
  const def={models:{course:{sha256:'source',path:'course.glb'}}} as unknown as WorldDef
  for(const [i,m] of meshes.entries()){
    const {geometry,source,material}=original[i]
    const key=material.userData.wushanFinish as keyof typeof expected
    assert(m.material instanceof T.ShaderMaterial)
    assert.equal(m.material.name,material.name)
    assert.equal(m.material.vertexShader,vertex)
    assert.equal(m.material.fragmentShader,fragment)
    assert.equal(m.material.uniforms,campus.uniforms)
    assert.equal(m.material.lights,true)
    assert.deepEqual(m.material.defines,campus.defines)
    assert.equal(m.material.side,material.side)
    assert.equal(m.material.shadowSide,material.shadowSide)
    assert.equal(m.material.userData.wushanFinish,key)
    assert.equal(m.userData.keepSurface,true)
    assert.equal(m.geometry.index,geometry.index)
    assert.equal(m.geometry.getAttribute('position'),geometry.getAttribute('position'))
    assert(!geometry.hasAttribute('ink'))
    assert.equal(sourcePrimitive(m),source)
    assert.equal(source?.primitive,i)
    const ink=m.geometry.getAttribute('ink')
    assert(ink.normalized&&ink.itemSize===4)
    for(let j=0;j<ink.count;j++)assert.deepEqual(Array.from(ink.array.slice(4*j,4*j+4)),expected[key])
    for(let faceIndex=0;faceIndex<2;faceIndex++){
      const [a,b,c]=Array.from(geometry.index!.array.slice(faceIndex*3,faceIndex*3+3))
      const hit=modelHit(def,m,{faceIndex,face:{a,b,c}})!.glb
      assert.equal(hit.primitive,i);assert.equal(hit.level,'source');assert.equal(hit.face,faceIndex)
    }
    campus.uniforms.wetness.value=i/7
    assert.equal(m.material.uniforms.wetness.value,i/7)
  }
  assert(meshes[0].receiveShadow&&meshes[0].castShadow)
  assert.equal(new Set(meshes.map(m=>m.geometry.getAttribute('ink'))).size,7)
  assert.deepEqual(connectAuthoredFinishes(scene,campus),{applied:0,faces:0,byFinish:{},skipped:[]})
  const after:T.Mesh[]=[]
  scene.traverse(o=>{if(o instanceof T.Mesh)after.push(o)})
  assert.deepEqual(after,meshes)
  for(const mesh of meshes)(mesh.material as T.Material).dispose()
  assert.equal(disposed,0)
}

test('Declared GLB / seven loader primitives, shared accessors, distinct world-space ink, original picks',async()=>{
  await seven(groupedGLB())
})
// The independent Blender round trip can feed its current GLB without storing
// an extra model in the campus or requiring Blender on the normal test path.
if(process.env.WUSHAN_FINISH_GLB)test('Declared GLB / complete Blender material export',async()=>{
  await seven(Uint8Array.from(readFileSync(process.env.WUSHAN_FINISH_GLB!)).buffer)
})

test('Declared GLB / an untagged Huashan model keeps all its original primitives',async()=>{
  const data=gunzipSync(readFileSync('public/models/hstraining.glb.gz'))
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
  const original=new Map<T.Mesh,{material:T.Material|T.Material[];geometry:T.BufferGeometry}>()
  scene.traverse(o=>{if(o instanceof T.Mesh)original.set(o,{material:o.material,geometry:o.geometry})})
  assert(original.size>0)
  assert.deepEqual(connectAuthoredFinishes(scene,palette()),{applied:0,faces:0,byFinish:{},skipped:[]})
  for(const [o,before] of original){
    assert.equal(o.geometry,before.geometry)
    assert.equal(o.material,before.material)
    assert(!o.userData.keepSurface)
  }
})

function panel(tag:unknown='path.stone'){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,0,0,1,1,0,0,1,0,1],3))
  g.setIndex([0,1,2,2,1,3])
  const material=new T.MeshStandardMaterial({name:'path.asphalt',color:0x797b77})
  material.userData.wushanFinish=tag
  const o=new T.Mesh(g,material)
  o.name='Authored'
  return o
}
function rejected(o:T.Mesh,reason:AuthoredFinishReport['skipped'][number]['reason'],signed=false){
  const {geometry,material}=o
  const report=connectAuthoredFinishes(o,palette(),signed)
  assert.equal(report.applied,0);assert.equal(report.faces,0)
  assert.deepEqual(report.skipped.map(r=>r.reason),[reason])
  assert.equal(o.geometry,geometry);assert.equal(o.material,material)
  assert(!o.userData.keepSurface)
}
test('Declared GLB / only an exact own material ID has authority',()=>{
  for(const tag of ['PATH.ASPHALT','street','path.stone ','floor.clay','constructor',7,null,{id:'path.stone'}]){
    rejected(panel(tag),'unknown-finish')
  }
  const legacy=panel(),{geometry,material}=legacy
  delete material.userData.wushanFinish
  legacy.userData.wushanFinish='path.asphalt'
  geometry.userData.wushanFinish='path.asphalt'
  material.userData=Object.create({wushanFinish:'path.asphalt'})
  const host=new T.Group(),other=panel('path.clay')
  other.geometry=geometry
  host.add(legacy,other)
  assert.deepEqual(connectAuthoredFinishes(host,palette()),{applied:1,faces:2,byFinish:{'path.clay':2},skipped:[]})
  assert.equal(legacy.material,material);assert.equal(legacy.geometry,geometry)
  assert(!geometry.hasAttribute('ink'))
})

test('Declared GLB / preserve explicit paint, signed profiles, groups and translucent artwork',()=>{
  rejected(panel(),'signed-deck',true)
  for(const attr of ['surfaceDeck','ink','paneCorner']){
    const o=panel()
    o.geometry.setAttribute(attr,new T.Uint8BufferAttribute([1,1,1,1],1))
    rejected(o,'signed-deck')
  }
  for(const key of ['map','normalMap','roughnessMap','aoMap','lightMap','emissiveMap'] as const){
    const o=panel()
    o.material[key]=new T.Texture()
    rejected(o,'texture')
  }
  for(const flags of [{transparent:true},{opacity:.8},{alphaTest:.45},{alphaHash:true}]){
    const o=panel();Object.assign(o.material,flags);rejected(o,'transparent')
  }
  for(const flags of [{vertexColors:true},{metalness:1},{wireframe:true},{polygonOffset:true}]){
    const o=panel();Object.assign(o.material,flags);rejected(o,'custom-material')
  }
  const {geometry,material}=panel()
  rejected(new T.Mesh(geometry,[material,new T.MeshStandardMaterial()]),'material-group')
  const floor=panel('floor.porcelain')
  assert.equal(connectAuthoredFinishes(floor,new T.ShaderMaterial()).skipped[0].reason,'no-palette')
})

test('Declared GLB / no implicit change to instancing, invalid transforms, walls, subsets or deformation',()=>{
  const {geometry,material}=panel()
  rejected(new T.InstancedMesh(geometry,material,2),'not-static')
  rejected(new T.SkinnedMesh(geometry,material),'not-static')
  const morph=panel()
  morph.geometry.morphAttributes.position=[morph.geometry.getAttribute('position') as T.BufferAttribute]
  rejected(morph,'not-static')
  const mirrored=panel(),parent=new T.Group()
  parent.scale.set(-1,1,-1);parent.add(mirrored)
  rejected(mirrored,'transform')
  const stale=panel();stale.matrixAutoUpdate=false;stale.position.set(1,2,3);rejected(stale,'transform')
  const wall=panel();wall.rotation.x=Math.PI/2;rejected(wall,'not-top')
  const reversed=panel();reversed.geometry.setIndex([0,1,2,1,2,3]);rejected(reversed,'not-top')
  const cut=panel();cut.geometry.setDrawRange(0,3);rejected(cut,'geometry')
  const broken=panel();broken.geometry.setIndex([0,1,8]);rejected(broken,'geometry')
  const triangle=panel()
  triangle.geometry=triangle.geometry.toNonIndexed()
  triangle.rotation.x=.13
  assert.equal(connectAuthoredFinishes(triangle,palette()).faces,2)
  assert.equal(triangle.geometry.index,null)
})
