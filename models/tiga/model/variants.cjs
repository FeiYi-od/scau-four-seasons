// Bake the supplied suit's pigment shader into portable glTF variant materials.
// The source BIN chunk, rig, clips, original materials and maps remain intact.
'use strict'
const fs = require('node:fs')
const { output } = require('./output.cjs')
const assert = require('node:assert/strict')
const { encodeRGB, decodeRGB } = require('./png.cjs')
const source = output('迪迦复合型-53米.glb')
const target = output('迪迦三形态-53米.glb')
const extension = 'KHR_materials_variants'
const { pack, unpack } = require('./glb.cjs')
const align4 = n => (n + 3) & ~3
function pixelsOf(doc,index) {
  const img=doc.json.images[doc.json.textures[index].source]
  const v=doc.json.bufferViews[img.bufferView]
  assert.equal(v.buffer,0)
  const begin=v.byteOffset||0
  assert.ok(begin%4===0 && begin+v.byteLength<=doc.bin.length)
  return doc.bin.subarray(begin,begin+v.byteLength)
}
const clamp=t=>Math.max(0,Math.min(1,t))
const linear=Float64Array.from({length:256},(_,i)=>{
  const u=i/255
  return u<=.04045?u/12.92:((u+.055)/1.055)**2.4
})
const srgb=x=>Math.round(255*clamp(x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055))
const red=[.423,.009,.018], violet=[.046,.019,.154], pearl=[.96,.975,.995]
const forms=[
  {name:'复合型',key:'Multi',r:red,v:violet},
  {name:'空中型',key:'Sky',r:violet,v:violet},
  {name:'强力型',key:'Power',r:red,v:red}
]

// Match ../play/src/suit.mjs using sRGB decode -> linear pigment coverage -> sRGB encode.
// The shared G/B texture stores linear roughness and metalness. Subpixel bumps,
// view-dependent glow and the moving HDR reflections remain runtime effects.
function pigment(r,g,b){
  const v=clamp((b-g)/.795),a=clamp((r-g-.082*v)/.797)
  const dyed=clamp(a+v),silver=Math.max(0,g-.012*v-.002*a)
  const t=clamp((dyed-.017)/(.095-.017)),smooth=t*t*(3-2*t)
  const result=[]
  for(const f of forms){
    for(const [i,ink] of [r,g,b].entries()){
      const coat=pearl[i]*silver+a*f.r[i]+v*f.v[i]
      result.push(srgb(ink+(coat-ink)*smooth))
    }
  }
  result.push(255,Math.round(255*.441*(.824+.176*dyed)),Math.round(255*(.392-.357*dyed)))
  return result
}
function build(){
  const original=unpack(fs.readFileSync(source))
  const j=structuredClone(original.json)
  assert.ok(!j.extensions?.[extension],'Use the base GLB as input, not a previous variant export')
  const id=j.materials.findIndex(m=>m.name==='Tiga_HD_Body_Multi')
  assert.ok(id>=0)
  const base=j.materials[id]
  const ref=base.pbrMetallicRoughness.baseColorTexture
  const template=j.textures[ref.index]
  const {data,width,height,channels}=decodeRGB(pixelsOf(original,ref.index))
  assert.equal(channels,3);assert.equal(data.length,3*width*height)
  const cache=new Map(),maps=Array.from({length:4},()=>Buffer.allocUnsafe(data.length))
  for(let i=0;i<data.length;i+=3){
    const r=data[i],g=data[i+1],b=data[i+2], key=(r<<16)+(g<<8)+b
    let p=cache.get(key)
    if(!p){
      p=pigment(linear[r],linear[g],linear[b])
      cache.set(key,p)
    }
    for(let m=0;m<4;m++){
      const img=maps[m],k=m*3
      img[i]=p[k];img[i+1]=p[k+1];img[i+2]=p[k+2]
    }
  }
  const chunks=[original.bin], textureIDs=[]
  let offset=original.bin.length
  for(const [i,raw] of maps.entries()){
    const png=encodeRGB(raw,width,height,5)
    const bufferView=j.bufferViews.push({buffer:0,byteOffset:offset,byteLength:png.length})-1
    chunks.push(png,Buffer.alloc(align4(png.length)-png.length))
    offset+=align4(png.length)
    const name='Tiga_Suit_'+(forms[i]?.key||'MetalRough')
    const image=j.images.push({name,bufferView,mimeType:'image/png'})-1
    const texture=j.textures.push({...template,name,source:image})-1
    textureIDs.push(texture)
  }
  const mappings=forms.map((form,i)=>{
    const m=structuredClone(base)
    m.name='Tiga_Suit_'+form.key
    const p=m.pbrMetallicRoughness
    p.baseColorTexture.index=textureIDs[i]
    p.metallicRoughnessTexture={...ref,index:textureIDs[3]}
    p.metallicFactor=p.roughnessFactor=1
    return {material:j.materials.push(m)-1, variants:[i]}
  })
  let count=0
  for(const mesh of j.meshes)for(const primitive of mesh.primitives){
    if(primitive.material!==id)continue
    primitive.material=mappings[0].material
    primitive.extensions??={}
    primitive.extensions[extension]={mappings}
    count++
  }
  assert.equal(count,1)
  j.extensionsUsed=[...new Set([...(j.extensionsUsed||[]),extension])]
  j.extensions??={}
  j.extensions[extension]={variants:forms.map(({name})=>({name}))}
  j.buffers[0].byteLength=offset
  const bytes=pack(j,Buffer.concat(chunks,offset))
  const decoded=unpack(bytes), d=decoded.json
  assert.ok(decoded.bin.subarray(0,original.bin.length).equals(original.bin))
  for(const k of ['skins','animations','accessors','nodes','scenes','samplers','asset']) assert.deepEqual(d[k],original.json[k])
  for(const k of ['materials','images','textures','bufferViews']) assert.deepEqual(d[k].slice(0,original.json[k].length),original.json[k])
  const meshes=structuredClone(d.meshes)
  for(const mesh of meshes)for(const p of mesh.primitives){
    if(!p.extensions?.[extension])continue
    assert.equal(p.material,mappings[0].material)
    assert.deepEqual(p.extensions[extension].mappings,mappings)
    p.material=id
    delete p.extensions[extension]
    if(!Object.keys(p.extensions).length)delete p.extensions
  }
  assert.deepEqual(meshes,original.json.meshes)
  for(const [i,index] of textureIDs.entries()){
    const read=decodeRGB(pixelsOf(decoded,index)).data
    assert.ok(read.equals(maps[i]),'PNG roundtrip mismatch')
  }
  assert.ok(!maps[0].equals(maps[1])&&!maps[1].equals(maps[2])&&!maps[0].equals(maps[2]))
  assert.ok(d.animations.every(clip=>clip.channels.every(ch=>ch.target.node<d.nodes.length)))
  assert.equal(d.skins[0].joints.length,111)
  fs.writeFileSync(target,bytes)
  console.log(JSON.stringify({file:require('node:path').basename(target),bytes:bytes.length,width,height,materials:mappings,variants:d.extensions[extension].variants,clips:d.animations.map(a=>a.name),joints:d.skins[0].joints.length,sourceBinPreserved:true,allMapsVerified:true}))
}
build()
