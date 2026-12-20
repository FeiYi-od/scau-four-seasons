// SPDX-License-Identifier: MIT
import {LoadingManager, Mesh, Texture, type Material, type Object3D, type Skeleton} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {adapt} from './retarget'
import {prepareMorphs,type MorphDocument} from './morphBudget'
import type {ModelAdapter} from './identity'
export type {AvatarModel,FaceExpression,ModelAdapter} from './identity'

interface Document extends MorphDocument {
  asset:{version:string}
  buffers:{byteLength:number}[]
  images?:{mimeType?:string;bufferView?:number}[]
}

// Local GLB only. Inspect the JSON before constructing a loader so no
// external resource can be resolved, even by a material extension.
export function inspectCharacter(bytes:ArrayBuffer){
  const view=new DataView(bytes),u=(n:number)=>view.getUint32(n,true)
  if(bytes.byteLength>64*1024**2)throw Error('角色文件请控制在 64 MB 内')
  if(bytes.byteLength<32||u(0)!==0x46546c67||u(4)!==2||u(8)!==bytes.byteLength||u(16)!==0x4e4f534a)
    throw Error('需要单文件 GLB 2.0 角色模型')
  const size=u(12),bin=20+size
  if(size>8*1024**2||bin+8>bytes.byteLength||u(bin+4)!==0x004e4942||u(bin)+bin+8!==bytes.byteLength)
    throw Error('未找到完整的 GLB 内嵌网格')
  const json=new TextDecoder().decode(new Uint8Array(bytes,20,size))
  const doc:Document=JSON.parse(json,(key,value)=>{
    if(key==='uri')
      throw Error('请先将外部材质和网格打包进 GLB')
    if(key==='EXT_mesh_gpu_instancing'||key==='KHR_draco_mesh_compression'||key==='EXT_meshopt_compression')
      throw Error('请导出不含实例或网格压缩的角色')
    return value
  })
  if(doc.asset?.version!=='2.0'||doc.buffers?.length!==1||doc.buffers[0].byteLength>u(bin)
    ||!doc.nodes?.length||!doc.accessors?.length||!doc.meshes?.length)throw Error('GLB 角色网格不完整')
  if((doc.images?.length??0)>64||doc.images?.some(i=>!Number.isInteger(i.bufferView)||!/^image\/(png|jpeg|webp)$/.test(i.mimeType??'')))
    throw Error('仅支持内嵌 PNG、JPEG 或 WebP 材质')
  const excessive=()=>{throw Error('模型过大，请合并网格或精简角色后再试')}
  if(doc.nodes.length>4096||doc.accessors.some(a=>!Number.isSafeInteger(a.count)||a.count<0)
    ||doc.accessors.reduce((n,a)=>n+a.count,0)>8_000_000)excessive()
  const parents=new Map<number,number>()
  let count=0,draws=0
  for(const [i,node] of doc.nodes.entries()){
    for(const child of node.children??[]){
      if(!doc.nodes[child]||parents.has(child))throw Error('GLB 骨架层次无效')
      parents.set(child,i)
    }
    if(node.mesh!==undefined)for(const p of doc.meshes[node.mesh].primitives){
      if(p.mode!==undefined&&p.mode!==4)throw Error('请将角色导出为三角面网格')
      count+=doc.accessors[p.attributes.POSITION].count
      if(count>600_000||++draws>256)excessive()
    }
  }
  for(const i of parents.keys()){
    let ancestor=i,depth=0
    while(parents.has(ancestor)){
      ancestor=parents.get(ancestor)!
      if(++depth>128)throw Error('GLB 骨架嵌套过深或存在循环')
    }
  }
  const plan=prepareMorphs(doc)
  if(!plan.retained.size)return {plan,bytes}
  // Rewrite only a private copy of the JSON chunk, leaving the original
  // bytes (including any locally stored GLB) and binary offsets intact.
  const payload=new TextEncoder().encode(JSON.stringify(doc)),padded=(payload.length+3)&~3
  const out=new Uint8Array(bytes.byteLength-size+padded),header=new DataView(out.buffer)
  out.set(new Uint8Array(bytes,0,20));out.fill(32,20,20+padded);out.set(payload,20)
  out.set(new Uint8Array(bytes,bin),20+padded)
  header.setUint32(8,out.length,true);header.setUint32(12,padded,true)
  return {plan,bytes:out.buffer}
}

export function releaseMeshes(scene:Object3D){
  const textures=new Set<Texture>(),materials=new Set<Material>(),joints=new Set<Skeleton>()
  scene.traverse(o=>{
    if(!(o instanceof Mesh))return
    o.geometry.dispose()
    if('skeleton' in o)joints.add(o.skeleton as Skeleton)
    for(const mat of Array.isArray(o.material)?o.material:[o.material])materials.add(mat)
  })
  for(const joint of joints)joint.dispose()
  for(const mat of materials){
    for(const key of Object.values(mat))if(key instanceof Texture)textures.add(key)
    mat.dispose()
  }
  for(const map of textures){if(typeof ImageBitmap!=='undefined'&&map.image instanceof ImageBitmap)map.image.close();map.dispose()}
}

/** The workshop retains source skins or fits a shared humanoid skeleton.
 * Offline conversion tools may still request the fixed campus palette. */
export async function importModel(bytes:ArrayBuffer,binding:'campus'|'automatic'='campus'):Promise<ModelAdapter>{
  const checked=inspectCharacter(bytes)
  const manager=new LoadingManager()
  manager.setURLModifier(url=>{
    // These object URLs are created by GLTFLoader from image bufferViews.
    if(!url.startsWith('blob:'))throw Error('本地角色不允许加载外部文件')
    return url
  })
  let imageError=false
  manager.onError=()=>{imageError=true}
  const file=await new GLTFLoader(manager).parseAsync(checked.bytes,'')
  try{
    if(imageError)throw Error('有内嵌材质无法解码')
    const fitted=adapt(file,checked.plan,binding==='automatic')
    let disposed=false
    return {...fitted,dispose(){
      if(disposed)return
      disposed=true
      fitted.dispose?.()
      releaseMeshes(file.scene)
    }}
  }catch(error){
    releaseMeshes(file.scene)
    throw error
  }
}
