// SPDX-License-Identifier: MIT
import {ContactLayers,ContactReader,layerFiles,maxLayerBytes} from './contactLayers'
import {Finishes} from './finishes'
import {Cover} from './cover'
import {Roads} from './roads'
import {readFileSync,statSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {SurfaceData,unpack,type Atlas,type FileRef,type Page} from './surface'

// Binary volumes are a source-control detail. Keep the same logical SHA,
// simulation version and browser page IDs when the transport layout changes.
const volumeBytes=8*1024*1024
function volumes(a:FileRef,root:string){
  if(!/^campus\/[a-z0-9._-]+\.(wsp|gz)$/.test(a.path))throw Error('Invalid spatial asset path')
  if(!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes>160*1048576)throw Error('Invalid spatial size')
  const name=resolve(root,'public',a.path)
  const count=a.path.endsWith('.wsp')?Math.ceil(a.bytes/volumeBytes):1
  return Array.from({length:count},(_,i)=>{
    const file=count===1?name:name.slice(0,-4)+'.'+String(i).padStart(3,'0')+'.wsp'
    const s=statSync(file)
    const size=count===1?a.bytes:Math.min(volumeBytes,a.bytes-i*volumeBytes)
    if(s.size!==size)throw Error('Spatial volume size changed '+file)
    return {file,modified:s.ctimeMs,size}
  })
}
// Optional physical layout produced by mesh.py --reuse-pages. At most
// two independently checked archives, never a chain of previous versions.
type Stored=FileRef&{storage?:{base:FileRef;revision:FileRef;spans:[0|1,number,number][]}}
function plan(ref:Stored,root:string){
  const storage=ref.storage
  if(!storage)return {ref,parts:[{asset:ref,files:volumes(ref,root)}]}
  const {base,revision,spans}=storage
  if(!base||!revision||base.path!==ref.path||!base.path.endsWith('.wsp')||
    revision.path===base.path||!Array.isArray(spans)||spans.length>512||
    !Number.isSafeInteger(ref.bytes)||ref.bytes<=0||ref.bytes>160*1048576||
    base.bytes+revision.bytes>160*1048576||'storage' in base||'storage' in revision)
    throw Error('Invalid spatial layout')
  const parts=[base,revision].map(asset=>({asset,files:volumes(asset,root)}))
  let bytes=0
  for(const row of spans){
    if(!Array.isArray(row)||row.length!==3||!row.every(Number.isSafeInteger))throw Error('Bad spatial span')
    const [i,at,n]=row
    if((i!==0&&i!==1)||at<0||n<1||at+n>parts[i].asset.bytes||(bytes+=n)>ref.bytes)
      throw Error('Out of range spatial span')
  }
  if(bytes!==ref.bytes)throw Error('Spatial layout size mismatch')
  return {ref,parts}
}
function verified(a:FileRef,bytes:Buffer){
  if(bytes.length!==a.bytes||createHash('sha256').update(bytes).digest('hex')!==a.sha256)throw Error('Asset hash mismatch '+a.path)
  return bytes
}
function read({ref,parts}:ReturnType<typeof plan>){
  const bytes=parts.map(({asset,files})=>verified(asset,files.length===1?readFileSync(files[0].file):
    Buffer.concat(files.map(p=>readFileSync(p.file)))))
  if(!ref.storage)return bytes[0]
  return verified(ref,Buffer.concat(ref.storage.spans.map(([i,at,n])=>bytes[i].subarray(at,at+n))))
}
export const readSpatialAsset=(a:Stored,root='.')=>read(plan(a,root))
const decodeRoads=(bytes:Buffer)=>new Roads(gunzipSync(bytes,{maxOutputLength:24*1048576}))
/** Rebuilding a contact layer calls SiteFit.mount again. The compiled
 * Roads has already had its surveyed costs applied. Give every independent
 * assembly a fresh graph from the verified, unadjusted source. */
export const freshRoads=(meta:Pick<Atlas,'navigation'>,root='.')=>
  meta.navigation?decodeRoads(readSpatialAsset(meta.navigation,root)):undefined
// For the authoring directory, report every physical volume even if a
// revision has superseded every face of a base range. Hash ownership stays
// with the complete part checked by read(), not an invented per-shard hash.
export function spatialVolumes(a:Stored,root='.'){
  return plan(a,root).parts.map(({asset,files})=>({sha256:asset.sha256,bytes:asset.bytes,
    files:files.map(f=>({path:relative(resolve(root),f.file).replaceAll('\\','/'),bytes:f.size}))}))
}
const cache=new Map<string,{meta:Atlas;surface:SurfaceData}>()
export function compileAtlas(file:string,root='.'){
  const path=resolve(root,file)
  const source=readFileSync(path,'utf8'),atlas=JSON.parse(source) as Atlas
  const extra=layerFiles(atlas)
  const assets:FileRef[]=[atlas.contact,atlas.geometry,...atlas.textures,...(atlas.finishes?[atlas.finishes]:[]),...(atlas.cover?[atlas.cover]:[]),...extra,...(atlas.navigation?[atlas.navigation]:[])]
  // layerFiles enforces its own count. All layers still share the byte budget below.
  if(atlas.schema!==1||!/[a-f0-9]{40}/.test(atlas.source)||assets.length-extra.length>20)throw Error('Bad spatial manifest')
  let total=0
  const names=assets.map(a=>{
    const parts=plan(a,root)
    if((total+=a.bytes)>160*1048576)throw Error('Spatial package over budget')
    return parts
  })
  const key=path+source+JSON.stringify(names)
  if(cache.has(key))return cache.get(key)!
  const [land,world,...other]=names.map(read)
  // Keep the build recipe for readSpatialAsset, out of serialized maps,
  // runtime protocol and the hash of the logical map.
  if('storage' in atlas.geometry)Object.defineProperty(atlas.geometry,'storage',{enumerable:false})
  const {header,data}=unpack<{schema:number;pages:Page[]}>(world)
  if(header.schema!==1||!header.pages?.length||header.pages.length>16384)throw Error('Invalid number of render pages')
  let offset=0
  const ids=new Set<string>(),sums=[0,0,0]
  for(const p of header.pages){
    const [level,x,z,n,x0,y0,z0,x1,y1,z1,length,digest]=p
    const id=level+'/'+x+'/'+z
    if(![0,1,2].includes(level)||![x,z,length,n].every(Number.isSafeInteger)||x0>x1||y0>y1||z0>z1||
       n<=0||n>2e6||length<=0||length>16e6||ids.has(id))throw Error('Invalid render page '+id)
    if(createHash('sha256').update(data.subarray(offset,offset+length)).digest('hex').slice(0,16)!==digest)
      throw Error('Invalid render page hash '+id)
    sums[level]+=n
    ids.add(id);offset+=length
  }
  if(offset!==data.length||sums.some((n,i)=>n!==Object.values(atlas.totals).reduce((s,a)=>s+a[i],0)))throw Error('Geometry count mismatch')
  atlas.pages=header.pages
  const roads=atlas.navigation?decodeRoads(other.at(-1)!):undefined
  const i=atlas.textures.length
  const finish=atlas.finishes?new Finishes(gunzipSync(other[i],{maxOutputLength:12*1048576}),
    {geometry:atlas.geometry.sha256,contact:atlas.contact.sha256}):undefined
  const cover=atlas.cover?new Cover(gunzipSync(other[i+Number(!!atlas.finishes)],{maxOutputLength:8*1048576})):undefined
  const first=i+Number(!!atlas.finishes)+Number(!!atlas.cover)
  const reader=new ContactReader()
  const layers=extra.length?new ContactLayers(atlas,extra.map((_,j)=>reader.read(gunzipSync(other[first+j],{maxOutputLength:maxLayerBytes})))):undefined
  const surface=new SurfaceData(gunzipSync(land,{maxOutputLength:96*1048576}),roads,cover,finish,layers)
  if(surface.shape.trees!==atlas.trees||atlas.triangles!==surface.shape.pages.reduce((n,p)=>n+p[3],0))
    throw Error('Physical counts changed')
  const result={meta:atlas,surface}
  cache.clear();cache.set(key,result)
  return result
}
