// SPDX-License-Identifier: MIT
// Offline only. No mesh export, Blender round trip or runtime transcoder.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,statSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'

const webp='EXT_texture_webp'
const profiles={
  balanced:{primary:4096,color:1536,normal:1024,data:512,extraMiB:32},
  lite:{primary:2048,color:1024,normal:1024,data:512,extraMiB:16}
}
const hash=b=>createHash('sha256').update(b).digest('hex')
const padding=n=>(-n)&3
const offset=view=>view.byteOffset??0
const block=(bin,v)=>bin.subarray(offset(v),offset(v)+v.byteLength)

export function unpack(bytes){
  const u=i=>bytes.readUInt32LE(i)
  assert(bytes.length>=32&&bytes.length<=64*1024**2&&u(0)===0x46546c67&&u(4)===2&&u(8)===bytes.length,'Expected GLB 2.0 (up to 64 MiB)')
  const start=20+u(12)
  assert(u(16)===0x4e4f534a&&u(12)<=8*1024**2&&start%4===0&&start+8<=bytes.length
    &&u(start+4)===0x004e4942&&start+8+u(start)===bytes.length,'Expected JSON and BIN chunks only')
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,start)),(key,value)=>{
    assert(!['uri','EXT_meshopt_compression','KHR_draco_mesh_compression','EXT_mesh_gpu_instancing'].includes(key),
      'External references, mesh compression and instancing are unsupported')
    assert(!Number.isInteger(value)||Number.isSafeInteger(value),'Unsafe integer in GLB metadata')
    return value
  })
  const size=doc.buffers?.[0]?.byteLength
  assert(doc.asset?.version==='2.0'&&doc.buffers?.length===1&&Number.isSafeInteger(size)&&size>=0&&size+padding(size)===u(start),'Invalid BIN layout')
  for(const view of doc.bufferViews){
    assert(view.buffer===0&&Number.isSafeInteger(offset(view))&&offset(view)>=0&&Number.isSafeInteger(view.byteLength)
      &&view.byteLength>0&&offset(view)+view.byteLength<=size,'Invalid bufferView')
  }
  assert(doc.images?.length>0&&doc.images.length<=64,'Expected 1–64 embedded images')
  const ids=new Set(doc.images.map(i=>i.bufferView))
  for(const id of ids){
    const image=doc.bufferViews[id]
    assert(Number.isInteger(id)&&image&&!image.target&&!image.byteStride,'Invalid image view')
    assert(!doc.accessors?.some(a=>[a,a.sparse?.indices,a.sparse?.values].some(r=>r?.bufferView===id)),'Image shares an accessor')
    for(const v of doc.bufferViews)assert(image===v||offset(image)+image.byteLength<=offset(v)||offset(v)+v.byteLength<=offset(image),'Overlapping image view')
  }
  return {doc,bin:bytes.subarray(start+8,start+8+size)}
}

export function pack(doc,bin){
  const data=Buffer.from(JSON.stringify(doc)),n=data.length+padding(data.length)
  const header=Buffer.alloc(20),chunk=Buffer.alloc(8),size=bin.length+padding(bin.length)
  const fields=[0x46546c67,2,28+n+size,n,0x4e4f534a]
  fields.forEach((v,i)=>header.writeUInt32LE(v,4*i))
  chunk.writeUInt32LE(size);chunk.writeUInt32LE(0x004e4942,4)
  return Buffer.concat([header,data,Buffer.alloc(n-data.length,32),chunk,bin,Buffer.alloc(size-bin.length)])
}

// Permit only image payloads, their lengths, binary relocation and the
// equivalent WebP source declaration. Compare every other property and byte.
export function checkDerivative(source,derivative){
  const before=unpack(source),after=unpack(derivative)
  const expected=structuredClone(before.doc),actual=after.doc
  expected.buffers[0].byteLength=actual.buffers[0].byteLength
  const images=new Set(expected.images.map(i=>i.bufferView))
  for(const [i,view] of expected.bufferViews.entries()){
    const dst=actual.bufferViews[i]
    assert(dst&&(offset(view)-offset(dst))%4===0,'Lost or misaligned view '+i)
    if(images.has(i))view.byteLength=dst.byteLength
    else assert(block(before.bin,view).equals(block(after.bin,dst)),'Changed non-image view '+i)
    if(dst.byteOffset!==undefined)view.byteOffset=dst.byteOffset
  }
  for(const [i,image] of expected.images.entries()){
    const id=image.bufferView,src=block(before.bin,before.doc.bufferViews[id])
    const dst=block(after.bin,actual.bufferViews[id]),mime=actual.images[i].mimeType
    const input=imageInfo(src,image.mimeType),output=imageInfo(dst,mime)
    if(input.protectedData)assert(src.equals(dst),'Changed protected image '+i)
    assert(output.width<=input.width&&output.height<=input.height,'Upscaled image '+i)
    image.mimeType=mime
  }
  webpSources(expected)
  assert.deepEqual(actual,expected)
}

function webpSources(doc){
  for(const texture of doc.textures??[]){
    if(texture.source===undefined||texture.extensions?.[webp]||doc.images[texture.source].mimeType!=='image/webp')continue
    texture.extensions??={}
    texture.extensions[webp]={source:texture.source}
    delete texture.source
    for(const key of ['extensionsUsed','extensionsRequired']){
      doc[key]??=[]
      if(!doc[key].includes(webp))doc[key].push(webp)
    }
  }
}

// Preserve whole images with ancillary metadata. Encoders can silently strip
// a JPEG comment/APP marker, a PNG text chunk or a WebP XMP/EXIF chunk.
export function imageInfo(bytes,mime){
  let width,height,protectedData=false
  const text=(at,len)=>bytes.toString('latin1',at,at+len)
  if(mime==='image/jpeg'&&bytes.readUInt16BE(0)===0xffd8){
    for(let at=2;at+4<bytes.length;){
      const marker=bytes[at+1],size=bytes.readUInt16BE(at+2)
      if(marker===0xda)break
      assert(bytes[at]===255&&size>=2&&at+size+2<=bytes.length,'Invalid JPEG marker')
      if(marker>=0xc0&&marker<=0xc3){width=bytes.readUInt16BE(at+7);height=bytes.readUInt16BE(at+5)}
      if(marker===0xe0&&(size!==16||text(at+4,5)!=='JFIF\0'))protectedData=true
      at+=size+2
    }
    protectedData||=/\xff[\xe1-\xef\xfe]/.test(bytes.toString('latin1'))||bytes.readUInt16BE(bytes.length-2)!==0xffd9
  }else if(mime==='image/png'&&text(1,3)==='PNG'){
    width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20)
    for(let at=8;at<bytes.length;at+=bytes.readUInt32BE(at)+12)
      if(!['IHDR','PLTE','tRNS','IDAT','IEND'].includes(text(at+4,4)))protectedData=true
  }else if(mime==='image/webp'&&text(0,4)==='RIFF'&&text(8,4)==='WEBP'){
    protectedData=bytes.readUInt32LE(4)+8!==bytes.length
    for(let at=12;at+8<=bytes.length;){
      const kind=text(at,4),n=bytes.readUInt32LE(at+4)
      if(kind==='VP8X'){width=1+bytes.readUIntLE(at+12,3);height=1+bytes.readUIntLE(at+15,3)}
      else if(kind==='VP8 '){width=bytes.readUInt16LE(at+14)&16383;height=bytes.readUInt16LE(at+16)&16383}
      else if(kind==='VP8L'){const v=bytes.readUInt32LE(at+9);width=1+(v&16383);height=1+((v>>>14)&16383)}
      else if(kind!=='ALPH')protectedData=true
      at+=8+n+(n&1)
    }
  }
  assert(width&&height&&width<=16384&&height<=16384&&width*height<=67108864,'Unsupported or oversized embedded image')
  return {width,height,protectedData}
}

function roles(doc,primary){
  const usage=new Map(),preserve=new Set()
  const base=m=>m?.pbrMetallicRoughness?.baseColorTexture??m?.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture
  if(primary!==undefined)assert(Number.isInteger(primary)&&base(doc.materials?.[primary]),'Expected a primary material index with base color')
  const main=base(primary===undefined?doc.materials?.find(base):doc.materials[primary])
  for(const texture of doc.textures??[]){
    if(texture.extensions?.[webp]&&texture.source!==undefined)preserve.add(doc.images[texture.source].bufferView)
  }
  function visit(obj){
    for(const [k,v] of Object.entries(obj)){
      if(k==='extras'||!v||typeof v!=='object')continue
      if(!k.endsWith('Texture')){visit(v);continue}
      const texture=doc.textures[v.index]
      const view=doc.images[texture.extensions?.[webp]?.source??texture.source].bufferView
      const role=v===main?'primary':/baseColor|diffuse|emissive|sheenColor|specularColor/i.test(k)?'color':/normal/i.test(k)?'normal':'data'
      if(!usage.has(view))usage.set(view,new Set())
      usage.get(view).add(role)
    }
  }
  for(const material of doc.materials??[])visit(material)
  return {usage,preserve}
}

export function mipBytes(width,height){
  let n=0
  for(;;){
    n+=4*width*height
    if(width===1&&height===1)return n
    width=Math.max(1,width>>1);height=Math.max(1,height>>1)
  }
}

function encode(bytes,width,height,role){
  const codec=fileURLToPath(new URL('texture-codec.py',import.meta.url))
  return new Promise((resolve,reject)=>{
    const child=execFile('python3',[codec,width,height,role,bytes.length],{encoding:'buffer',timeout:60000,maxBuffer:64*1024**2},
      (error,data)=>error?reject(error):resolve(data))
    child.stdin.on('error',reject)
    child.stdin.end(bytes)
  })
}

export async function profile(bytes,name,{primary,keepImages=[]}={}){
  assert(Object.hasOwn(profiles,name),'Expected --profile balanced or lite')
  const {doc,bin}=unpack(bytes),out=structuredClone(doc)
  const {usage,preserve}=roles(doc,primary),limits=profiles[name]
  const changes=[],images=[],jobs=[]
  const seen=new Set(),locked=new Set()
  for(const index of keepImages){
    assert(Number.isInteger(index)&&doc.images[index],'Invalid --keep-image index')
    locked.add(doc.images[index].bufferView)
  }
  for(const [index,image] of doc.images.entries()){
    const id=image.bufferView
    if(seen.has(id))continue
    seen.add(id)
    const view=doc.bufferViews[id],input=block(bin,view),{width,height,protectedData}=imageInfo(input,image.mimeType)
    const uses=usage.get(id)
    const role=['primary','color','normal','data'].find(r=>uses?.has(r))??'data'
    const skip=locked.has(id)?'explicit':protectedData?'metadata':preserve.has(id)?'fallback':!uses?'unused':null
    const limit=Math.min(1,limits[role]/Math.max(width,height))
    jobs.push({index,id,view,input,width,height,role,skip,limit})
  }
  // Multiple outfits share one secondary budget. Keep the face atlas at
  // its own resolution even if many other materials are present.
  const secondary=jobs.filter(j=>j.role!=='primary'&&!j.skip)
    .reduce((n,j)=>n+mipBytes(Math.ceil(j.width*j.limit),Math.ceil(j.height*j.limit)),0)
  const factor=Math.min(1,Math.sqrt(limits.extraMiB*1024**2/Math.max(secondary,1)))
  for(const {index,id,view,input,width,height,role,skip,limit} of jobs){
    const scale=role==='primary'?limit:limit*factor
    const keep=skip??(scale===1?'within budget':null)
    const w=keep?width:Math.max(1,Math.round(width*scale)),h=keep?height:Math.max(1,Math.round(height*scale))
    const result=keep?input:await encode(input,w,h,role)
    const mime=keep?doc.images[index].mimeType:result.readUInt16BE(0)===0xffd8?'image/jpeg':'image/webp'
    if(!keep){
      const info=imageInfo(result,mime)
      assert(info.width===w&&info.height===h,'Unexpected encoder dimensions')
      changes.push({id,start:offset(view),length:view.byteLength,result})
      for(const dst of out.images)if(dst.bufferView===id)dst.mimeType=mime
    }
    images.push({index,role,keep,mime,from:[width,height],to:[w,h],bytes:input.length,outputBytes:result.length,
      mipBytes:mipBytes(width,height),outputMipBytes:mipBytes(w,h)})
  }
  if(!changes.length)return {output:bytes,images}
  webpSources(out)

  // Splice in file order without reordering bufferViews or re-encoding
  // any other bytes. A multiple-of-four shift keeps all alignment intact.
  const parts=[]
  let pos=0
  for(const {id,start,length,result} of changes.sort((a,b)=>a.start-b.start)){
    const pad=padding(result.length-length),shift=result.length+pad-length
    parts.push(bin.subarray(pos,start),result,Buffer.alloc(pad))
    pos=start+length
    out.bufferViews[id].byteLength=result.length
    for(const [i,v] of doc.bufferViews.entries())if(offset(v)>=pos)out.bufferViews[i].byteOffset=offset(out.bufferViews[i])+shift
  }
  parts.push(bin.subarray(pos))
  const data=Buffer.concat(parts)
  out.buffers[0].byteLength=data.length
  const output=pack(out,data)
  checkDerivative(bytes,output)
  return {output,images}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {positionals:[src,dst,...rest],values:{profile:name,primary,'keep-image':keep=[]}}=parseArgs({allowPositionals:true,
    options:{profile:{type:'string'},primary:{type:'string'},'keep-image':{type:'string',multiple:true}}})
  assert(src&&dst&&!rest.length&&name,'node scripts/art/texture-profile.mjs INPUT.glb OUTPUT.glb --profile balanced|lite [--primary INDEX] [--keep-image INDEX]')
  assert(statSync(src).size<=64*1024**2,'Input exceeds 64 MiB')
  const bytes=readFileSync(src),{output,images}=await profile(bytes,name,{
    primary:primary===undefined?undefined:Number(primary),keepImages:keep.map(Number)})
  writeFileSync(dst,output,{flag:'wx'})
  console.log(JSON.stringify({profile:name,sha256:hash(bytes),outputSha256:hash(output),bytes:bytes.length,
    outputBytes:output.length,images},null,2))
}
