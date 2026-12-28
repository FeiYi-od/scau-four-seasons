// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {compile,inspectGLB} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {mapLibrary,searchLibrary} from '../src/adapters/mapLibrary'
import {catalog} from '../scripts/inspection/library/catalog'
import {Model} from '../scripts/inspection/library/glb'
import {exportBundle,verifyBundle} from '../scripts/inspection/library/export'

const campus=compile(loadSources('campus'),'campus')
const library=catalog(campus,'.','arena')
const workshop=compile(loadSources('workshop'),'workshop')
const surface=()=>new Model(gunzipSync(readFileSync('public/models/arena.glb.gz')))

test('Library / reverse NQ-017 Blender source, instance and prototype through exact addresses',()=>{
  const seats=searchLibrary(library,campus,{schema:1,role:'seat',site:'NQ-017'})
  assert.equal(seats.total,4)
  assert.equal(seats.counts.instances,7570)
  assert.equal(new Set(seats.items.map(o=>o.id)).size,4)
  const entry=searchLibrary(library,campus,{schema:1,node:'instance-seat.honey',ordinal:7,layer:'instances'})
  const row=entry.items[0]
  assert.ok('pivot'in row&&row.sources[0].collection)
  assert.equal(row.owner.pack,'arena')
  assert.equal(row.sourceCount,1)
  assert.equal(searchLibrary(library,campus,{schema:1,layer:'instances',source:row.sources[0].id}).items[0].id,row.id)
  assert.equal(searchLibrary(library,campus,{schema:1,layer:'sources',instance:row.id}).items[0].id,row.sources[0].id)
  const uses=searchLibrary(library,campus,{schema:1,layer:'instances',prototype:row.prototype,limit:1})
  assert.equal(uses.total,97)
  assert.ok(uses.next)
  assert.throws(()=>searchLibrary(library,campus,{schema:1,layer:'instances',node:'other',cursor:uses.next}),/stale-cursor/)
  assert.equal(searchLibrary(library,campus,{schema:1,prototype:row.prototype,shared:false}).total,0)
})

test('Library / building finishes retain signed UV transforms, specular tint and refraction after extraction',()=>{
  const seen=new Set<string>()
  for(const asset of ['hs029','hs030','hs037','hs053']){
    const model=new Model(gunzipSync(readFileSync('public/models/'+asset+'.glb.gz')))
    for(const [i] of model.g.meshes.entries()){
      const {signature,exportGLB}=model.isolate(i,true)
      const copy=new Model(exportGLB([{name:'local'}],{}))
      assert.deepEqual(copy.isolate(0).signature,signature,asset)
      for(const ext of copy.g.extensionsUsed??[])seen.add(ext)
      const name='KHR_texture_transform'
      if(!copy.g.extensionsUsed?.includes(name))continue
      assert(copy.g.extensionsRequired?.includes(name))
      const t=copy.g.materials!.map(m=>m.normalTexture as {extensions?:Record<string,{offset?:number[]}>}|undefined)
        .find(slot=>slot?.extensions?.[name]?.offset)?.extensions?.[name]
      assert(t?.offset)
      t.offset[0]+=.1
      assert.notEqual(copy.isolate(0).signature.material,signature.material)
      t.offset=[0,0,0]
      assert.throws(()=>copy.isolate(0),/library-texture-transform/)
    }
  }
  for(const name of ['KHR_materials_ior','KHR_materials_specular','KHR_texture_transform'])assert(seen.has(name))
})

test('Library / moving or renaming an object does not collapse different material, color or UV data',()=>{
  const model=surface(),node=model.g.nodes.find(n=>n.name==='court')!,mesh=node.mesh!
  const before=model.isolate(mesh).signature
  node.translation=[500,10,120]
  node.name='renamed'
  assert.deepEqual(model.isolate(mesh).signature,before)
  const q=model.g.meshes[mesh].primitives.find(p=>p.attributes.TEXCOORD_0!==undefined)!
  const m=model.g.materials![q.material!]!
  m.doubleSided=!m.doubleSided
  const changed=model.isolate(mesh).signature
  assert.notEqual(changed.material,before.material)
  assert.equal(changed.geometry,before.geometry)
  delete q.attributes.TEXCOORD_0
  const noUV=model.isolate(mesh).signature
  assert.notEqual(noUV.uv,before.uv)
  delete q.attributes.COLOR_0
  assert.notEqual(model.isolate(mesh).signature.geometry,noUV.geometry)
})

test('Library / export a textured quantized floor and keep image data, UV and the authored pivot',()=>{
  const entry=[...library.instances.values()].find(v=>v.node==='court')!
  const out=mkdtempSync(join(tmpdir(),'ws-library-')),dir=join(out,'item')
  try{
    const summary=exportBundle(library,campus,entry.id,'.',dir)
    assert.equal(summary.instances,1)
    const local=new Model(readFileSync(join(dir,'model.glb')))
    const placed=new Model(readFileSync(join(dir,'placed.glb')))
    assert.equal(local.g.meshes.length,1)
    assert.equal(local.g.images?.length,1)
    assert.deepEqual(local.g.extensionsUsed,['KHR_mesh_quantization'])
    assert.ok(local.isolate(0).signature.uv)
    assert.deepEqual(placed.occurrences()[0].matrix,entry.matrix)
    assert.deepEqual(local.occurrences()[0].matrix.slice(12,15),[0,0,0])
    assert.throws(()=>exportBundle(library,campus,entry.id,'.',dir),/EEXIST/)
    const source=JSON.parse(readFileSync(join(dir,'source.json'),'utf8'))
    source.record.assets[0].owner.pack='claimed'
    writeFileSync(join(dir,'source.json'),JSON.stringify(source))
    assert.throws(()=>verifyBundle(library,campus,entry.id,dir),/library-origin-changed/)
  }finally{rmSync(out,{recursive:true,force:true})}
})

test('Library / Three.js independently loads repeated real seats and a second pack retains origin as a claim',async()=>{
  const proto=[...library.instances.values()].find(v=>v.node==='instance-seat.honey')!.prototype
  const out=mkdtempSync(join(tmpdir(),'ws-library-')),dir=join(out,'export')
  try{
    const receipt=exportBundle(library,campus,proto,'.',dir)
    assert.equal(receipt.instances,97)
    const glb=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(join(dir,'placed.glb'))).buffer,'')
    assert.equal(glb.scene.children.length,97)
    const uses=library.prototypes.get(proto)!.uses
    glb.scene.children.forEach((child,i)=>{
      assert.equal(child.userData.source,uses[i].sources[0].id)
      assert.ok(child.matrix.elements.every((v,j)=>Math.abs(v-uses[i].matrix[j])<.000001))
    })
    const path='models/chair.glb.gz',file=join(out,'public',path)
    mkdirSync(join(out,'public/models'),{recursive:true})
    copyFileSync(join(dir,'model.glb.gz'),file)
    const e=workshop.entities.find(v=>v.id==='workshop.shell')!
    const next={...workshop,models:{chair:{...inspectGLB(file).asset,path}},
      entities:[{...e,view:{...e.view!,asset:'chair'}}],index:{'asset.chair':{pack:'draft',file:'draft.json',pointer:'/models/chair'}}}
    const copied=catalog(next,out)
    assert.equal(copied.instances.size,1)
    assert.deepEqual(copied.assets.get('chair')!.declaredOrigin,{prototype:proto,verified:false})
    assert.notEqual([...copied.prototypes.keys()][0],proto)
    assert.deepEqual([...copied.prototypes.values()][0].signature,library.prototypes.get(proto)!.signature)
  }finally{rmSync(out,{recursive:true,force:true})}
})

test('Library / static world works without a campus, stale model bytes and writes are rejected',()=>{
  const result=mapLibrary(workshop,{schema:1,layer:'assets'})
  assert.equal(result.total,1)
  const source=mapLibrary(workshop,{schema:1,layer:'instances',source:'workshop.door'})
  assert.equal(source.total,1)
  const item=source.items[0]
  assert.ok('attachment'in item&&item.attachment==='workshop.door')
  assert.throws(()=>mapLibrary(workshop,{schema:1,file:'other'}))
  const stale={...workshop,models:{workshop:{...workshop.models.workshop,sha256:'0'.repeat(64)}}}
  assert.throws(()=>mapLibrary(stale,{schema:1}),/stale-library-model/)
  assert.equal(mapLibrary(workshop,{schema:1,asset:'dorm9'}).available,false)
})

test('Library / retain Tianhe emission and Huize clearcoat only on the pieces that use them',()=>{
  for(const [asset,extension,key] of [
    ['tianhe','KHR_materials_emissive_strength','emissiveStrength'],
    ['huize','KHR_materials_clearcoat','clearcoatRoughnessFactor']
  ]){
    const model=new Model(gunzipSync(readFileSync('public/models/'+asset+'.glb.gz')))
    const index=model.g.materials!.findIndex(m=>Object.hasOwn(m.extensions??{},extension))
    const mesh=model.g.meshes.findIndex(m=>m.primitives.some(p=>p.material===index))
    assert(mesh>=0&&index>=0)
    const {exportGLB,signature}=model.isolate(mesh,true)
    const copy=new Model(exportGLB([{name:'local'}],{}))
    assert(copy.g.extensionsUsed?.includes(extension))
    assert(!copy.g.extensionsRequired?.includes(extension))
    assert.deepEqual(copy.isolate(0).signature,signature)
    assert(!copy.g.extensionsUsed?.includes('EXT_mesh_gpu_instancing'))
    const ext=(model.g.materials![index].extensions as Record<string,Record<string,unknown>>)[extension]
    ext[key]=.4
    assert.notEqual(model.isolate(mesh).signature.material,signature.material)
    ext[key]=-1
    assert.throws(()=>model.isolate(mesh),/library-material-factor/)
    ext[key]=.3
    ext.clearcoatTexture={index:0}
    assert.throws(()=>model.isolate(mesh),/library-material-factor/)
    delete ext.clearcoatTexture
    const flat=model.g.meshes.findIndex(m=>m.primitives.every(p=>p.material===undefined||!model.g.materials![p.material].extensions))
    assert(flat>=0)
    const unrelated=new Model(model.isolate(flat,true).exportGLB([{name:'other'}],{}))
    assert(!unrelated.g.extensionsUsed?.includes(extension))
  }
})
