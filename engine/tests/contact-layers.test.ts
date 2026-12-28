// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {gzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {compileAtlas} from '../src/content/compileAtlas'
import {simulationKey} from '../src/content/compatibility'
import {ContactLayers,ContactPacket,ContactReader,layerFiles,maxLayerBytes,maxLayers} from '../src/content/contactLayers'
import {SurfaceData,registerSurface,type ContactRow} from '../src/content/surface'
import {Physics,ready} from '../src/kernel/physics'

await ready()
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex')
function pack(header:unknown,data:Uint8Array){
  const h=Buffer.from(JSON.stringify(header)),size=Buffer.alloc(4)
  size.writeUInt32LE(h.length)
  return Buffer.concat([size,h,data])
}
const fixture=()=>{
  const source='0'.repeat(40)
  const simulation=compile([{file:'slab.json',data:{schema:1,id:'slab',map:'slab',title:'slab',spawn:'start',
    entities:[{id:'start',name:'start',p:[2,0,2],anchor:{target:[2,1,0]}}]}}],'slab')
  const row:ContactRow=[0,0,'patio',1,1,1,7,7]
  const ground=pack({schema:1,x:0,z:0,width:32,height:32,tile:32,step:2,trees:0,pages:[]},
    Buffer.alloc(17*17*2+Math.ceil(17*17/8)+16*16/8))
  const body=Buffer.alloc(18)
  for(const [i,v] of [1,8,1,1,8,7,7,8,1].entries())body.writeInt16LE(v*100,i*2)
  const ref=(path:string,b:Uint8Array)=>({path:'campus/'+path+'.gz',bytes:b.length,sha256:sha(b)})
  const payload=gzipSync(Buffer.from('art'))
  const frame=[0,0,0,1,0,0,0,1,1,1,payload.length,sha(payload).slice(0,16)]
  const art=pack({schema:1,pages:[frame]},payload)
  const contact=ref('land',gzipSync(ground)),geometry=ref('mesh',art)
  const header={schema:1,name:'patio',geometry:geometry.sha256,contact:contact.sha256,supports:['patio'],pages:[row]}
  const raw=pack(header,body)
  const layer=ref('patio',gzipSync(raw))
  const base={source,schema:1,contact,geometry,trees:0,triangles:0,totals:{demo:[1,0,0]},textures:[]}
  const plan={...base,layers:[layer]}
  return {simulation,ground,header,body,layer,raw,art,plan,base}
}

test('contact layers / new map, one signed triangle, independent old floor, no implicit raised box',()=>{
  const {simulation,ground,plan,raw,art,base}=fixture()
  const root=mkdtempSync(join(tmpdir(),'wushan-layers-'))
  try{
    const out=join(root,'public/campus')
    mkdirSync(out,{recursive:true})
    writeFileSync(join(out,'land.gz'),gzipSync(ground))
    writeFileSync(join(out,'mesh.gz'),art)
    writeFileSync(join(out,'patio.gz'),gzipSync(raw))
    const build=(contents:unknown)=>{
      writeFileSync(join(root,'atlas.json'),JSON.stringify(contents))
      return compileAtlas('atlas.json',root)
    }
    const old=build(base)
    simulation.atlas=old.meta
    const initial=simulationKey(simulation)
    simulation.atlas.layers=[]
    assert.equal(simulationKey(simulation),initial)
    assert.deepEqual(old.surface.levels(2,2).map(s=>s.y),[0])
    const {surface,meta}=build(plan)
    simulation.atlas=meta
    assert.notEqual(simulationKey(simulation),initial)
    registerSurface(simulation,surface)
    assert.deepEqual(surface.levels(2,2).map(s=>s.y),[0,8])
    assert.deepEqual(surface.levels(6,6).map(s=>s.y),[0])
    const key='surface.patio.0.0'
    assert.equal(surface.layers?.source(key)?.sha256,plan.layers[0].sha256)
    const p=new Physics(simulation,[2,8.01,2])
    try{
      assert.equal(p.support([2,8.01,2])?.id,key)
      assert.equal(p.support([6,8.01,6]),undefined)
      assert.equal(p.support([2,.01,2])?.id,'surface.ground.0.0')
      for(let i=0;i<4;i++)p.stream!.update([[64,0,64]])
      assert(!p.stream!.active.has(key))
      p.refresh([2,8.01,2])
      assert.equal(p.support([2,8.01,2])?.id,key)
    }finally{p.dispose()}
    const damaged=gzipSync(raw);damaged[damaged.length-2]^=1
    writeFileSync(join(out,'patio.gz'),damaged)
    assert.throws(()=>build(plan),/Asset hash mismatch/)
  }finally{rmSync(root,{recursive:true,force:true})}
})

test('contact layers / reject duplicate, stale, malformed and out-of-range input independently',()=>{
  const {plan,ground,layer,header,body,raw}=fixture()
  const load=(patch:object,payload=body)=>new SurfaceData(ground,undefined,undefined,undefined,
    new ContactLayers(plan,[pack({...header,...patch},payload)]))
  for(const key of ['geometry','contact'])assert.throws(()=>load({[key]:'f'.repeat(64)}),/Stale/)
  assert.throws(()=>load({},body.subarray(1)),/Incomplete/)
  assert.throws(()=>load({supports:['another']}),/Incomplete/)
  assert.throws(()=>load({pages:[...header.pages,...header.pages]},Buffer.concat([body,body])),/Duplicate/)
  assert.throws(()=>load({pages:[[0,0,'patio',1,-562,2,-561,3]]}),/extent/)
  assert.throws(()=>load({name:'ground'}),/index/)
  assert.throws(()=>layerFiles({...plan,layers:[layer,layer]}),/duplicate/)
  assert.throws(()=>layerFiles({...plan,layers:[plan.contact]}),/duplicate/)
  assert.throws(()=>new ContactLayers({...plan,layers:[layer,{...layer,path:'campus/duplicate.gz'}]},[raw,raw]),/Duplicate/)
  assert.deepEqual(load({supports:[]}).levels(2,2).map(s=>s.y),[0])
})

test('contact layers / existing shell, added deck and rendered height share a stable host without loading a view',()=>{
  const {ground,header,raw,body,plan}=fixture()
  const pages:[number,number,number,number,number,number,number,number,number,number,number,string][]=[
    [0,0,0,2,0,0,0,8,9,8,100,'first'],[1,0,0,3,0,0,0,8,9,8,100,'next']]
  const panel=Buffer.alloc(8+18),wall=Buffer.alloc(8+6)
  panel.writeUInt32LE(1);panel.writeUInt16LE(3,4)
  wall.writeUInt16LE(1,4)
  for(let i=0;i<9;i++)panel.writeInt16LE(700+i,8+2*i)
  for(let i=0;i<3;i++)wall.writeInt16LE(645,8+i*2)
  const elevation={schema:1,parts:[['hall','roof','panels',3,1,1]],mesh:[1,3],contact:[1,1],
    bounds:[[1,1,12]],owners:[['patio',0]],notes:[['hall','uncovered-perimeter']]}
  const input=(change:object={},p=panel)=>pack({...header,elevation:{...elevation,...change}},Buffer.concat([body,p,wall]))
  const use=(data:Uint8Array)=>new ContactLayers({...plan,pages},[data])
  const layers=use(input())
  assert.equal(layers.component('first',0),undefined)
  assert.equal(layers.component('first',1)?.id,'hall.roof')
  assert.deepEqual(layers.component('next',1),layers.component('hall.roof'))
  assert.equal(layers.component('next',2),undefined)
  assert.equal(layers.component('next',-1),undefined)
  assert.equal(layers.components('hall').length,1)
  assert.equal(layers.components('annex').length,0)
  assert.equal(layers.note('hall'),'uncovered-perimeter')
  assert.equal(layers.source('surface.patio.0.0')?.component?.host,'hall')
  const position=new Int16Array(27).fill(-5)
  layers.elevation!.adjust('next',0,position)
  assert.deepEqual(Array.from(position).filter((_,i)=>i%3===1),[703,704,705,706,707,708,-5,-5,-5])
  assert(position.every((n,i)=>i%3===1||n===-5))
  assert.deepEqual(layers.elevation!.height('next'),[0,12])
  const from=ground.readUInt32LE()+4
  const base=pack({schema:1,x:0,z:0,width:32,height:32,tile:32,step:2,trees:0,
    pages:[[0,0,'deck',1,1,1,7,7]]},Buffer.concat([ground.subarray(from),body]))
  const old=Buffer.from(base)
  const s=new SurfaceData(base,undefined,undefined,undefined,layers)
  const level=s.levels(2,2)
  assert.equal(level.length,3)
  assert(Math.abs(level[1].y-6.45)<1e-5)
  assert.equal(level[2].y,8);assert(base.equals(old))
  assert.throws(()=>use(input({owners:[['other',0]]})),/Unknown structural/)
  assert.throws(()=>use(input({bounds:[[1,0,66]]})),/page height/)
  assert.throws(()=>use(input({mesh:[1,4]})),/budget|span|mismatch/i)
  const beyond=Buffer.from(panel)
  beyond.writeUInt32LE(4)
  assert.throws(()=>use(input({},beyond)),/Incomplete/)
  assert.throws(()=>new SurfaceData(ground,undefined,undefined,undefined,layers),/contact range/)
  assert.equal(new ContactLayers(plan,[raw]).components().length,0)
})

test('contact layers / independent source meshes must match the compiled GLB identities',()=>{
  const {plan,header,body}=fixture(),digest='b'.repeat(64)
  const layers=(models:unknown)=>new ContactLayers(plan,[pack({...header,models},body)])
  const ok=layers({shelter:digest})
  assert.doesNotThrow(()=>ok.verifyModels({shelter:{sha256:digest}}))
  assert.throws(()=>ok.verifyModels({}),/Stale contact model patio \/ shelter/)
  assert.throws(()=>ok.verifyModels({shelter:{sha256:'c'.repeat(64)}}),/Stale contact model/)
  assert.throws(()=>layers({shelter:'invalid'}),/Invalid contact model/)
  assert.throws(()=>layers({'../shelter':digest}),/Invalid contact model/)
  assert.throws(()=>layers([]),/Invalid contact model/)
})


test('contact layers / directory lifetime, tight buffers and independent wire order',()=>{
  const {raw,body}=fixture()
  const padded=Buffer.alloc(raw.length+97)
  padded.set(raw,57)
  const stream=new ContactReader()
  const small=stream.read(padded.subarray(57,57+raw.length))
  assert.equal(small.bytes.buffer.byteLength,body.length)
  assert.deepEqual(Buffer.from(small.bytes),body)
  padded.fill(0)
  assert.deepEqual(Buffer.from(small.bytes),body)
  assert.deepEqual(stream.usage(),{retained:body.length,metadata:raw.length-body.length,workspace:raw.length})
  // Dense geometry gets a tight allocation with no second copy. A pooled
  // view into a larger input must never hold an unrelated packet alive.
  const dense=Uint8Array.from(pack({name:'site'},new Uint8Array(5*1048576)))
  const large=stream.read(dense)
  assert.equal(large.bytes.buffer,dense.buffer)
  const reversed=new ContactReader()
  reversed.read(large);reversed.read(small)
  assert.deepEqual(reversed.usage(),stream.usage())
  assert.equal(stream.usage().retained,dense.length+body.length)
  const slab=new Uint8Array(dense.length+1)
  slab.set(dense,1)
  const part=new ContactPacket(slab.subarray(1))
  assert.notEqual(part.bytes.buffer,slab.buffer)
  assert.equal(part.bytes.length,large.bytes.length)
  assert.throws(()=>new ContactPacket(new Uint8Array(3)),/header/)
})

test('contact layers / decoded directories cannot bypass count or memory limits',()=>{
  const {raw}=fixture(),one=new ContactPacket(raw),reader=new ContactReader()
  for(let i=0;i<maxLayers;i++)reader.read(one)
  assert.throws(()=>reader.read(one),/budget/)
  const guard=new ContactReader()
  assert.throws(()=>guard.read(new Uint8Array(maxLayerBytes+1)),/over budget/)
  const full=guard.read(Uint8Array.from(pack({},new Uint8Array(6*1048576))))
  for(let j=1;j<7;j++)guard.read(full)
  const before=guard.usage()
  assert.throws(()=>guard.read(full),/budget/)
  assert.deepEqual(guard.usage(),before)
  const directory=new ContactPacket(pack({note:'x'.repeat(600000)},new Uint8Array(0)))
  const headerLimit=new ContactReader()
  for(let j=0;j<27;j++)headerLimit.read(directory)
  assert.throws(()=>headerLimit.read(directory),/budget/)
})
