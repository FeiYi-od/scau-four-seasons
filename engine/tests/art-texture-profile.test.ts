// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {crc32,deflateSync} from 'node:zlib'
const api=new URL('../scripts/art/texture-profile.mjs',import.meta.url)
const {profile,pack,unpack,imageInfo,mipBytes,checkDerivative}=await import(api.href)

// Narrow synthetic strips exercise real PNG metadata and shared texture
// slots without shipping any art or requiring a repository-specific GLB.
function u32(n:number){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(tag:string,bytes:Buffer){
  const payload=Buffer.concat([Buffer.from(tag),bytes])
  return Buffer.concat([u32(bytes.length),payload,u32(crc32(payload))])
}
function strip(mark=false){
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([u32(4096),u32(8),Buffer.from([8,6,0,0,0])])),
    ...(mark?[chunk('tEXt',Buffer.from('AIGC\0keep-this-label'))]:[]),
    chunk('IDAT',deflateSync(Buffer.alloc((4096*4+1)*8))),chunk('IEND',Buffer.alloc(0))])
}
function fixture(){
  const views:Buffer[]=[],bufferViews:{buffer:number,byteOffset:number,byteLength:number}[]=[]
  let pos=0
  for(const item of [Buffer.from('skin'),strip(),Buffer.from('morphs!!'),strip(),strip(true),strip()]){
    const pad=Buffer.alloc((-item.length)&3)
    views.push(item,pad);bufferViews.push({buffer:0,byteOffset:pos,byteLength:item.length});pos+=item.length+pad.length
  }
  const doc={asset:{version:'2.0',extras:{AIGC:'preserve',wushan:{provenance:['source']}}},
    buffers:[{byteLength:pos}],bufferViews,accessors:[{bufferView:0},{bufferView:2}],
    skins:[{joints:[2,3]}],meshes:[{primitives:[{material:1,attributes:{TEXCOORD_0:0},targets:[{POSITION:1}]}]}],
    images:[3,1,4,5].map(bufferView=>({mimeType:'image/png',bufferView})),
    textures:[0,1,2,3].map(source=>({source,sampler:0})),materials:[
      {pbrMetallicRoughness:{baseColorTexture:{index:0}},normalTexture:{index:3}},
      {pbrMetallicRoughness:{baseColorTexture:{index:1}},normalTexture:{index:3},emissiveTexture:{index:2}}]}
  return {doc,bin:Buffer.concat(views)}
}
test('texture profiles reject aliases into accessors and keep metadata out of encoders',async()=>{
  const {doc,bin}=fixture()
  assert(imageInfo(strip(true),'image/png').protectedData)
  assert.equal(mipBytes(4096,4096),89478484)
  const source=pack(doc,bin),tampered=Buffer.from(bin)
  const locked=await profile(source,'lite',{keepImages:[0,1,3]})
  assert.deepEqual(locked.output,source)
  assert.equal(locked.images[0].keep,'explicit')
  await assert.rejects(profile(source,'lite',{keepImages:[4]}),/keep-image/)
  tampered[doc.bufferViews[2].byteOffset]^=1
  assert.throws(()=>checkDerivative(source,pack(doc,tampered)),/Changed non-image/)
  const edited=structuredClone(doc)
  edited.asset.extras.AIGC='changed'
  assert.throws(()=>checkDerivative(source,pack(edited,bin)),assert.AssertionError)
  await assert.rejects(profile(pack(doc,bin),'lite',{primary:6}),/primary material/)
  doc.accessors[0].bufferView=1
  await assert.rejects(profile(pack(doc,bin),'lite'),/shares an accessor/)
  doc.accessors[0].bufferView=0
  doc.bufferViews[3].byteOffset=4
  await assert.rejects(profile(pack(doc,bin),'lite'),/Overlapping image/)
})

const pillow=spawnSync('python3',['-c','from PIL import features; assert features.check("webp")']).status===0
test('native codec preserves shared slots, morphs, skin and marked images',{skip:!pillow},async()=>{
  const {doc,bin}=fixture(),source=pack(doc,bin)
  const {output,images}=await profile(source,'lite',{primary:1})
  const after=unpack(output)
  assert.deepEqual(images.map((i:{to:number[]})=>i.to[0]),[1024,2048,4096,1024])
  assert.equal(images[2].keep,'metadata')
  for(const field of ['asset','materials','meshes','skins','accessors'] as const)assert.deepEqual(after.doc[field],doc[field])
  for(const id of [0,2,4]){
    const a=doc.bufferViews[id],b=after.doc.bufferViews[id]
    assert.equal(b.byteOffset%4,0)
    assert.deepEqual(bin.subarray(a.byteOffset,a.byteOffset+a.byteLength),after.bin.subarray(b.byteOffset,b.byteOffset+b.byteLength))
  }
  assert.equal(after.doc.textures[0].extensions.EXT_texture_webp.source,0)
  assert.equal(after.doc.textures[1].extensions.EXT_texture_webp.source,1)
  assert.deepEqual(after.doc.textures[2],doc.textures[2])
  assert.deepEqual(after.doc.extensionsRequired,['EXT_texture_webp'])
  assert.deepEqual((await profile(output,'lite',{primary:1})).output,output)
  assert.deepEqual(pack(doc,bin),source)
})
