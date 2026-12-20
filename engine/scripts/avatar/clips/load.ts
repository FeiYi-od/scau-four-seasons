// SPDX-License-Identifier: MIT
import {readFileSync,statSync} from 'node:fs'
import {extname} from 'node:path'
import {createHash} from 'node:crypto'
import {LoadingManager,TextureLoader,Texture,type AnimationClip,type Object3D} from 'three'
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {BVHLoader} from 'three/examples/jsm/loaders/BVHLoader.js'
import type {ClipSource} from '../../../src/systems/clips'

export interface Take {
  root:Object3D
  clips:AnimationClip[]
  format:ClipSource['format']
  sha256:string
}
class OmitTextures extends TextureLoader{
  override load(url:string){
    if(url.startsWith('blob:'))URL.revokeObjectURL(url)
    return new Texture<HTMLImageElement>()
  }
}
function localOnly(){
  const manager=new LoadingManager()
  manager.setURLModifier(()=>{throw Error('仅允许本地单文件动作')})
  manager.addHandler(/.*/,new OmitTextures(manager))
  return manager
}

/** Strip non-motion payloads before parsing GLB. This keeps meshes, skins,
 * cameras, lights and textures out of the loader, including their URIs. */
function motionGlb(bytes:Buffer){
  const read=(i:number)=>bytes.readUInt32LE(i)
  if(bytes.length<32||read(0)!==0x46546c67||read(4)!==2||read(8)!==bytes.length||read(16)!==0x4e4f534a)
    throw Error('需要完整的 GLB 2.0 单文件')
  const bin=20+read(12)
  if(bin>8*1024**2||bin+8>bytes.length||read(bin+4)!==0x004e4942||bin+8+read(bin)!==bytes.length)
    throw Error('GLB 数据块无效')
  const json=JSON.parse(bytes.toString('utf8',20,bin),(key,value)=>{
    if(key==='uri')throw Error('GLB 不可引用外部资源')
    return value
  })
  if(!Array.isArray(json.nodes)||json.nodes.length>4096||json.buffers?.length!==1||
    json.buffers[0].byteLength>read(bin)||!Array.isArray(json.animations))throw Error('GLB 动作表无效')
  const parents=new Map<number,number>()
  for(const [i,n] of json.nodes.entries()){
    for(const child of (n.children??[])){
      if(!Number.isInteger(child)||!json.nodes[child]||parents.has(child))throw Error('GLB 层级无效')
      parents.set(child,i)
    }
    for(const k of ['mesh','skin','extensions','camera','weights','extras'])delete n[k]
  }
  for(const i of parents.keys()){
    let cur=i,depth=0
    while(parents.has(cur)){
      cur=parents.get(cur)!
      if(++depth>128)throw Error('GLB 循环或嵌套过深')
    }
  }
  for(const a of json.animations){
    a.channels=a.channels.filter((c:{target:{path:string}})=>['translation','rotation','scale'].includes(c.target.path))
  }
  if(json.accessors?.some((a:{count:number})=>!Number.isSafeInteger(a.count)||a.count<0||a.count>2000000))
    throw Error('GLB 采样量过大')
  const doc={asset:json.asset,scene:0,scenes:[{nodes:json.nodes.map((_:unknown,i:number)=>i).filter((i:number)=>!parents.has(i))}],
    nodes:json.nodes,animations:json.animations,buffers:json.buffers,bufferViews:json.bufferViews,accessors:json.accessors}
  const body=Buffer.from(JSON.stringify(doc))
  const size=(body.length+3)&~3
  const data=Buffer.alloc(20+size+bytes.length-bin,32)
  bytes.copy(data,0,0,20)
  data.writeUInt32LE(data.length,8)
  data.writeUInt32LE(size,12)
  body.copy(data,20)
  bytes.copy(data,20+size,bin)
  return data.buffer as ArrayBuffer
}

function bvh(text:string){
  const header=/^MOTION\s*\r?\n\s*Frames:\s*(\d+)\s*\r?\n\s*Frame Time:\s*([\d.eE+-]+)\s*\r?\n/m.exec(text)
  if(!header)throw Error('BVH 缺少动作头')
  const frames=Number(header[1]),step=Number(header[2])
  const bones=text.slice(0,header.index)
  const channels=Array.from(bones.matchAll(/\bCHANNELS\s+(\d+)/g),c=>Number(c[1])).reduce((a,b)=>a+b,0)
  if(frames<2||!(step>0)||!Number.isFinite(step)||channels<6||channels>2048||frames*channels>8000000)
    throw Error('BVH 采样量或时钟无效')
  const rows=text.slice(header.index+header[0].length).trim().split(/\r?\n/)
  if(rows.length!==frames||rows.some(r=>{const a=r.trim().split(/\s+/);return a.length!==channels||a.some(v=>!Number.isFinite(+v))}))
    throw Error('BVH 通道数与帧数据不符')
  return new BVHLoader(localOnly()).parse(text)
}

export async function loadTake(file:string):Promise<Take>{
  const stat=statSync(file)
  if(!stat.isFile()||stat.size>64*1024**2||stat.size<32)throw Error('需要 64 MiB 内的本地动作文件')
  const bytes=readFileSync(file)
  const sha256=createHash('sha256').update(bytes).digest('hex')
  const format=extname(file).slice(1).toLowerCase()
  if(format==='fbx'){
    const root=new FBXLoader(localOnly()).parse(Uint8Array.from(bytes).buffer,'')
    return {root,clips:root.animations,format,sha256}
  }
  if(format==='glb'){
    const g=await new GLTFLoader(localOnly()).parseAsync(motionGlb(bytes),'')
    return {root:g.scene,clips:g.animations,format,sha256}
  }
  if(format==='bvh'){
    const {skeleton,clip}=bvh(bytes.toString('utf8').replace(/^\uFEFF/,''))
    return {root:skeleton.bones[0],clips:[clip],format,sha256}
  }
  throw Error('仅支持 FBX、GLB 或 BVH')
}
