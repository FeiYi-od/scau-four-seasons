// SPDX-License-Identifier: MIT
// Supply WUSHAN_FINISH_GLB to include the current Blender round trip, off-tree.
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {hash} from '../src/content/compiler'
import {activeModels} from '../src/content/modelRefs'
import {glbHeader,mountedCampus,mountedFinishes} from '../scripts/inspection/sitefit/mountedFinishes'

const ctx=mountedCampus()

test('Mounted finishes / every active model keeps its owner, signed coverage and material declarations',async()=>{
  const report=await mountedFinishes(ctx,{world:ctx.def.version})
  const expected=activeModels(ctx.def).map(([key])=>key).sort()
  assert.deepEqual(report.assets.map(r=>r.asset).sort(),expected)
  assert.equal(report.totals.assets,expected.length)
  assert.deepEqual(report.issues,[])
  for(const row of report.assets){
    assert(row.asset&&row.installed&&row.mountedSHA256===ctx.def.models[row.asset].sha256,row.asset??'Missing mounted asset key')
    assert.equal(row.sha256,row.mountedSHA256,row.asset)
    assert.equal(row.rawSHA256,row.mountedRawSHA256,row.asset)
    assert.equal(row.tagged,row.applied,row.asset)
    assert(row.signatureOK,row.asset)
    if(row.signed.length)assert.equal(row.applied,0,row.asset)
  }
})

// Small, self-contained multi-material glTF. The image slot is present but
// its pixels are never decoded by the offline selector.
function payload(mixed=false,external=false){
  const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  const bin=Buffer.concat([Buffer.from(new Float32Array([0,0,0,0,0,1,1,0,0,1,0,1]).buffer),
    Buffer.from(new Uint16Array([0,1,2,2,1,3]).buffer),pixel])
  const tags=mixed?['path.asphalt','floor.plaza','path.clay','no-such-id',null]:['path.stone']
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Owner',mesh:0}],
    meshes:[{primitives:tags.map((_,material)=>({attributes:{POSITION:0},indices:1,material}))}],
    materials:tags.map((wushanFinish,i)=>({name:i===4?'path.clay':'Label '+i,
      extras:wushanFinish?{wushanFinish}:undefined,alphaMode:i===2?'BLEND':'OPAQUE',
      pbrMetallicRoughness:{baseColorFactor:[.5,.5,.5,1],metallicFactor:0,
        baseColorTexture:i===1?{index:0}:undefined}})),
    buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteLength:48},{buffer:0,byteOffset:48,byteLength:12},
      {buffer:0,byteOffset:60,byteLength:pixel.length}],
    textures:[{source:0}],images:[external?{uri:'https://invalid.example/picture.png'}:{bufferView:2,mimeType:'image/png'}],
    accessors:[{bufferView:0,count:4,componentType:5126,type:'VEC3',min:[0,0,0],max:[1,0,1]},
      {bufferView:1,count:6,componentType:5123,type:'SCALAR'}]
  }
  const text=Buffer.from(JSON.stringify(doc)),size=(text.length+3)&~3
  const json=Buffer.alloc(size,32);text.copy(json)
  return Buffer.concat([Buffer.from(new Uint32Array([0x46546c67,2,28+size+bin.length,size,0x4e4f534a]).buffer),
    json,Buffer.from(new Uint32Array([bin.length,0x004e4942]).buffer),bin])
}

async function fixture(data:Buffer,run:(file:string)=>Promise<void>){
  const folder=mkdtempSync(join(tmpdir(),'mounted-finishes-'))
  try{
    const file=join(folder,'candidate.glb')
    writeFileSync(file,data)
    await run(file)
  }finally{rmSync(folder,{recursive:true,force:true})}
}

test('Mounted finishes / original compressed and raw identities, signed road coverage and fixed owners',async()=>{
  const asset=['hs17','eastapproach','hstrack','hslane','hsyard','zijingspan','hsquay','s76taishan']
  const report=await mountedFinishes(ctx,{asset,world:ctx.def.version})
  assert.equal(report.world,ctx.def.version)
  assert.equal(report.ok,true)
  assert.deepEqual(report.assets.map(r=>r.asset),asset)
  for(const row of report.assets){
    const ref=ctx.def.models[row.asset!],bytes=readFileSync('public/'+ref.path)
    assert.equal(row.sha256,ref.sha256);assert.equal(row.mountedSHA256,ref.sha256)
    assert.equal(row.rawSHA256,hash(gunzipSync(bytes)));assert(row.installed)
    assert.equal(row.tagged,0);assert.equal(row.applied,0);assert(row.signatureOK)
  }
  const [house,east,track,lane,yard,bridge,quay,fixed]=report.assets
  assert.equal(house.placement?.rotation[1],.003)
  assert.equal(east.reason,'no-tag');assert.equal(east.route,'regional')
  assert.equal(quay.reason,'no-tag');assert(quay.eligible)
  assert.equal(fixed.route,'fixed');assert.equal(fixed.placement?.rotation[1],-.66)
  assert.deepEqual(track.signed,['commonsDecks','streetDecks'])
  assert.equal(track.signedParts,5);assert.equal(track.streetFaces,89)
  assert.equal(lane.streetFaces,6288);assert.equal(yard.streetFaces,3809)
  assert.deepEqual(bridge.signed,['streetDecks'])
  assert.equal(bridge.streetFaces,11436);assert(!bridge.eligible)
})

test('Mounted finishes / a loose copy cannot silently replace an older signed model',async()=>{
  const asset=['zijingspan']
  const packed=readFileSync('public/'+ctx.def.models.zijingspan.path)
  await fixture(gunzipSync(packed),async glb=>{
    const [row]=(await mountedFinishes(ctx,{asset,glb})).assets
    assert(row.installed);assert.equal(row.mode,'signed')
    assert.equal(row.sha256,row.rawSHA256);assert.equal(row.mountedSHA256,hash(packed))
    assert.equal(row.streetFaces,11436)
  })
  await fixture(payload(),async glb=>{
    const [row]=(await mountedFinishes(ctx,{asset,glb})).assets
    assert(!row.installed);assert.deepEqual(row.signed,[]);assert.deepEqual(row.stale,['streetDecks'])
    assert.deepEqual(row.placement?.p,[433,0,482])
    assert.equal(row.applied,1);assert.equal(row.faces,2);assert.equal(row.streetFaces,0)
  })
  const differentHeader=Buffer.from(packed)
  differentHeader[4]^=1 // Change mtime only, not the GLB.
  await fixture(differentHeader,async glb=>{
    const [row]=(await mountedFinishes(ctx,{asset,glb})).assets
    assert(!row.installed);assert.deepEqual(row.signed,[])
    assert.equal(row.mountedRawSHA256,row.rawSHA256)
    assert.notEqual(row.mountedSHA256,row.sha256)
  })
  assert.equal(hash(readFileSync('public/'+ctx.def.models.zijingspan.path)),hash(packed))
})

test('Mounted finishes / the actual body rotation overrides yaw and protects vertical material',async()=>{
  const asset=['s76taishan']
  const data=payload()
  await fixture(data,async glb=>{
    const [row]=(await mountedFinishes(ctx,{asset,glb})).assets
    assert.equal(row.applied,1);assert.equal(row.placement?.rotation[1],-.66)
    const entities=ctx.def.entities.map(e=>e.id===row.owner?
      {...e,body:{...e.body,mode:'fixed',rotation:[Math.PI/2,0,0]}} as typeof e:e)
    const tilted=await mountedFinishes({...ctx,def:{...ctx.def,entities}},{asset,glb})
    assert(!tilted.ok)
    assert.equal(tilted.assets[0].skipped[0].reason,'not-top')
    assert.equal(tilted.assets[0].applied,0)
    for(const [key,reason] of [['arena','arena'],['bird','indoor-sport'],['blue','vehicle']]){
      const excluded=await mountedFinishes(ctx,{asset:[key],glb})
      assert(!excluded.assets[0].eligible)
      assert.equal(excluded.assets[0].skipped[0].reason,reason)
      assert.equal(excluded.assets[0].applied,0)
    }
  })
})

test('Mounted finishes / label, texture, opacity, unknown ID and untagged material share a file',async()=>{
  await fixture(payload(true),async glb=>{
    const report=await mountedFinishes(ctx,{glb})
    const [row]=report.assets
    assert.equal(report.ok,false)
    assert.equal(row.mode,'declared');assert.equal(row.reason,'partial')
    assert.equal(row.tagged,4);assert.equal(row.taggedMaterials,4)
    assert.equal(row.applied,1);assert.equal(row.faces,2)
    assert.deepEqual(row.byFinish,{'path.asphalt':2})
    assert.deepEqual(row.skipped.map(r=>r.reason),['texture','transparent','unknown-finish'])
  })
  assert.throws(()=>glbHeader(payload(true,true)),/External GLB/)
  assert.throws(()=>glbHeader(payload().subarray(0,36)),/GLB/)
  await assert.rejects(mountedFinishes(ctx,{world:ctx.def.version.slice(0,12)}),/World mismatch/)
  await assert.rejects(mountedFinishes(ctx,{asset:['not-mounted']}),/Unknown model/)
})

if(process.env.WUSHAN_FINISH_GLB)test('Mounted finishes / seven Blender primitives in isolation and at a live site',async()=>{
  const glb=process.env.WUSHAN_FINISH_GLB!
  for(const asset of [undefined,['hs17']]){
    const report=await mountedFinishes(ctx,{asset,glb})
    const [row]=report.assets
    assert(report.ok&&row.eligible&&!row.installed)
    assert.equal(row.route,asset?'regional':'isolated')
    assert.equal(row.rawSHA256,hash(readFileSync(glb)))
    assert.equal(row.taggedMaterials,7);assert.equal(row.tagged,7)
    assert.equal(row.applied,7);assert.equal(row.faces,14)
    assert.equal(Object.keys(row.byFinish).length,7)
  }
})
