// SPDX-License-Identifier: MIT
// Tiny in-memory GLB fixtures exercise catalog failures without installing
// Blender. scripts/qa/blender.mjs separately exports and renders real meshes.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {hash} from '../src/content/compiler'
import {readParts} from '../src/content/parts'
import type {Pack,WorldDef} from '../src/content/schema'
import {blenderSource} from '../src/content/blender'

function fixture(){
  const id='kit.case',node='ws_'+hash(id).slice(0,20)
  const definition:Pack={schema:1,id:'kit',title:'器材',map:'coast',entities:[
    {id:'kit.shell',name:'器材',p:[0,0,0],view:{kind:'model',asset:'kit'}},
    {id,name:'海图箱',p:[1,.2,2],view:{kind:'node',asset:'kit',node},grip:{reach:.7},
      body:{mode:'dynamic',shape:'box',size:[.5,.4,.36],mass:2}}
  ]}
  const metadata={schema:1,asset:'kit',blend:'tools.blend',collection:'装备',definition,links:{
    'kit.shell':{role:'collection',object:'装备',pieces:[]},
    'kit.case':{role:'dynamic',object:'工具箱',pieces:['工具箱'],node}
  }}
  const doc={asset:{version:'2.0',extras:{wushan:metadata}},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0,name:node,translation:[1,.2,2],rotation:[0,0,0,1]}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:3,min:[0,0,0],max:[.1,.1,0]}],
    bufferViews:[{buffer:0,byteLength:36}],buffers:[{byteLength:36}]}
  function encode(){
    const json=Buffer.from(JSON.stringify(doc)),length=Math.ceil(json.length/4)*4
    const raw=Buffer.alloc(20+length+8+36)
    raw.write('glTF');raw.writeUInt32LE(2,4);raw.writeUInt32LE(raw.length,8)
    raw.writeUInt32LE(length,12);raw.write('JSON',16)
    raw.fill(32,20,20+length);json.copy(raw,20)
    raw.writeUInt32LE(36,20+length);raw.write('BIN\0',24+length)
    raw.writeFloatLE(.1,28+length+12);raw.writeFloatLE(.1,28+length+28)
    const zip=gzipSync(raw)
    const pack={...definition,models:{kit:'models/ws_'+hash(zip).slice(0,24)+'.glb.gz'}}
    return {pack,zip}
  }
  const file='content/generated/kit.json'
  const load=({pack,zip}=encode())=>blenderSource(file,pack,zip)
  return {metadata,doc,encode,load}
}
test('Blender / an ordinary generated pack points to its object and is source-owned',()=>{
  const {load}=fixture(),r=load()
  assert.equal(r.input.generated,true)
  assert.equal(r.input.origins?.['kit.case'],'tools.blend#/collections/装备/objects/工具箱')
  assert.equal(r.input.origins?.['asset.kit'],'tools.blend#/collections/装备')
})
test('Blender / refuse a stale pack, an equal-sized damaged artifact, and local path disclosure',()=>{
  const {encode,load,metadata}=fixture()
  const old=encode()
  old.pack.title='覆盖手写修改'
  assert.throws(()=>load(old),/blender.stale-pack/)
  const broken=encode()
  broken.zip[4]^=1
  assert.throws(()=>load(broken),/blender.hash/)
  metadata.blend='/Users/artist/models/kit.blend'
  assert.throws(()=>load())
  metadata.blend='kit.blend'
  metadata.links['kit.case'].object='C:\\models\\hidden'
  assert.throws(()=>load())
})
test('Blender / reject missing meshes and node, scale, pose and bounds drift after a rebake',()=>{
  const {doc,load}=fixture(),n=doc.nodes[0]
  n.mesh=1
  assert.throws(()=>load(),/blender.node/)
  n.mesh=0
  n.translation[1]+=.1
  assert.throws(()=>load(),/blender.transform/)
  n.translation[1]=.2
  n.rotation=[0,1,0,0]
  assert.throws(()=>load(),/blender.transform/)
  n.rotation=[0,0,0,-1]
  assert.ok(load())
  Object.assign(n,{scale:[1,1,.1]})
  assert.throws(()=>load(),/blender.transform/)
  Object.assign(n,{scale:[1,1,1]})
  doc.accessors[0].max[1]=2
  assert.throws(()=>load(),/blender.bounds/)
  n.name='renamed'
  assert.throws(()=>load(),/blender.node/)
})

test('Blender / part audit retains original object and render pieces without a campus source',()=>{
  const {load}=fixture(),r=load()
  const d={entities:r.pack.entities,packs:['kit'],index:{}} as WorldDef
  const parts=[...readParts(d,[r.input])].map(x=>x.part)
  const item=parts.find(p=>p.id==='kit.case')!
  assert.equal(item.host,'kit.case')
  assert.equal(item.kind,'grip')
  assert.deepEqual(item.render,{asset:'kit',source:'tools.blend#/collections/装备/objects/工具箱',
    node:'ws_'+hash('kit.case').slice(0,20),pieces:['工具箱']})
  assert.equal(parts.length,2)
  assert(!JSON.stringify(r.input).includes('pieces'))
})

test('Blender / a rotated leaf retains a verifiable source axis or an open endpoint',()=>{
  const {metadata,doc,load}=fixture(),caseId='kit.case'
  const leaf=metadata.definition.entities[1],binding=metadata.links[caseId]
  delete leaf.grip
  Object.assign(leaf,{yaw:Math.PI/2,body:{mode:'kinematic',shape:'box',size:[.5,.4,.04]}})
  doc.nodes[0].rotation=[0,Math.SQRT1_2,0,Math.SQRT1_2]
  metadata.definition.entities.push({id:'kit.reach',name:'操作区',p:[1,.5,2],zone:{size:[3,2,3]}})
  Object.assign(metadata.links,{'kit.reach':{role:'zone',object:'操作区',pieces:[]}})
  const hinge={pivot:[-.25,0,.02],angle:-Math.PI/2},marker={kind:'hinge',object:'下轴销',p:[1.02,.16,2.25]}
  const panel={manual:true,gate:'kit.reach',seconds:.6}
  Object.assign(leaf,{slide:{...panel,hinge}})
  binding.role='panel'
  assert.throws(()=>load(),/blender.marker/)
  Object.assign(binding,{marker})
  const result=load()
  const parts=[...readParts({entities:result.pack.entities,index:{},packs:['kit']} as WorldDef,[result.input])]
  assert.deepEqual(parts.find(({part})=>part.id===caseId)?.part.render?.marker,marker)
  marker.p[2]+=.03
  assert.throws(()=>load(),/blender.hinge/)
  marker.p=[1,.2,1.2];marker.kind='end'
  Object.assign(leaf,{slide:{...panel,travel:[0,0,-.8]}})
  assert.ok(load())
  marker.p[0]+=.05
  assert.throws(()=>load(),/blender.end/)
  marker.object='/Users/author/axis'
  assert.throws(()=>load())
})
