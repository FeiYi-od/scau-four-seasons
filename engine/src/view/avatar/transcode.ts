// SPDX-License-Identifier: MIT
import {Bone,LoadingManager,Mesh,MeshPhongMaterial,MeshStandardMaterial,type Material,type Object3D} from 'three'
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js'
import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js'
import {MTLLoader} from 'three/examples/jsm/loaders/MTLLoader.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {convertMmd} from '../../../scripts/avatar/mmd/convert'
import {texture} from '../../../scripts/avatar/mmd/textures'
import type {Selection} from '../../app/modelFiles'
import {releaseMeshes} from './import'
import {parts} from './model'

async function boneMap(source:Selection){
  const maps=source.companions.filter(f=>/\.json$/i.test(f.name))
  if(!maps.length)return new Map<string,string>()
  if(maps.length!==1||maps[0].size>32*1024)throw Error('请选择一份不超过 32 KB 的骨名表')
  let data
  try{data=JSON.parse(await maps[0].text())}catch{throw Error('骨名表 JSON 格式有误')}
  const b=data?.bones
  if(!b||Array.isArray(b)||typeof b!=='object'||Object.keys(b).length>128)throw Error('骨名表需要 bones 字段')
  const names=new Map<string,string>()
  for(const [name,target] of Object.entries(b)){
    if(!name||typeof target!=='string'||!parts.some(t=>t===target)||['phone','helmet'].includes(target)||
        Array.from(names.values()).includes(target))throw Error('骨名表目标无效或重复，请检查 '+name)
    names.set(name,target)
  }
  return names
}

async function geometry(files:Selection,bytes:ArrayBuffer){
  const fbx=files.format==='fbx'
  const overrides=fbx?await boneMap(files):new Map<string,string>()
  const urls=new Set<string>(),manager=new LoadingManager(),images=new Map<File,string>()
  let root:Object3D|undefined,failed=false
  const ready=new Promise<void>(resolve=>{manager.onLoad=resolve})
  manager.onError=()=>{failed=true}
  const allocate=(blob:Blob)=>{
    const url=URL.createObjectURL(blob)
    urls.add(url)
    return url
  }
  try{
    let dir=files.folder(files.root)
    const obj=fbx?'':new TextDecoder().decode(bytes)
    const loader=new OBJLoader(manager)
    if(!fbx){
      const refs=new Set(Array.from(obj.matchAll(/^\s*mtllib[ \t]+([^\r\n#]+)/gm),r=>r[1].trim()))
      if(refs.size>1)throw Error('请合并为一份 MTL 材质文件后导入')
      const mtls=files.companions.filter(f=>/\.mtl$/i.test(f.name))
      const mtl=refs.size?files.find([...refs][0]):mtls[0]
      if(mtl){
        if(!/\.mtl$/i.test(mtl.name))throw Error('请使用 MTL 材质文件')
        dir=files.folder(mtl)
        loader.setMaterials(new MTLLoader(manager).parse(await mtl.text(),''))
      }
    }
    // Decode local images up front, including TGA and BMP to PNG. Textures
    // are always served through a scoped blob, never a URL from the asset.
    let pixels=0
    for(const file of files.companions){
      if(!/\.(?:png|jpe?g|webp|bmp|tga)$/i.test(file.name))continue
      const im=texture(file.name,new Uint8Array(await file.arrayBuffer()))
      pixels+=im.pixels
      if(images.size>=64||pixels>32*1024*1024)throw Error('贴图数量或分辨率过高，请合并贴图')
      images.set(file,allocate(new Blob([Uint8Array.from(im.data)],{type:im.mimeType})))
    }
    manager.setURLModifier(src=>{
      if(urls.has(src))return src
      if(fbx&&/^data:image\/(jpeg|png|webp|bmp);base64,[a-z0-9+/=\s]+$/i.test(src))return src
      const uri=images.get(files.find(src,dir))
      if(!uri)throw Error('请选择对应的本地贴图')
      return uri
    })
    manager.itemStart('parse')
    try{
      if(fbx){
        // FBXLoader creates its own blob URLs during synchronous parse,
        // including unused embedded images. Scope ownership to this exact
        // synchronous call, restore before yielding and revoke in finally.
        const create=URL.createObjectURL
        URL.createObjectURL=blob=>{
          const url=create.call(URL,blob)
          urls.add(url)
          return url
        }
        try{root=new FBXLoader(manager).parse(bytes,'')}
        finally{URL.createObjectURL=create}
      }else root=loader.parse(obj)
    }finally{manager.itemEnd('parse')}
    await ready
    if(failed)throw Error('贴图无法解码，请检查模型和本地图片')
    const adapted=new Map<MeshPhongMaterial,MeshStandardMaterial>()
    const normalize=(m:Material)=>{
      if(!(m instanceof MeshPhongMaterial))return m
      let a=adapted.get(m)
      if(!a){
        a=new MeshStandardMaterial({color:m.color,map:m.map,normalMap:m.normalMap,bumpMap:m.bumpMap,
          alphaMap:m.alphaMap,transparent:m.transparent,opacity:m.opacity,side:m.side,
          vertexColors:m.vertexColors,emissive:m.emissive.clone().multiplyScalar(m.emissiveIntensity),emissiveMap:m.emissiveMap,
          roughness:.78,metalness:0,alphaTest:m.alphaTest})
        a.name=m.name
        adapted.set(m,a)
        m.dispose()
      }
      return a
    }
    const names=new Set<string>()
    let slots=0,vertices=0
    root.traverse(o=>{
      o.userData={}
      if(o instanceof Bone){
        const target=overrides.get(o.name)
        if(target){overrides.delete(o.name);o.name=target}
        if(names.has(o.name)&&parts.some(t=>t===o.name))throw Error('重复的骨骼目标 '+o.name)
        names.add(o.name)
      }
      if(!(o instanceof Mesh))return
      slots+=Array.isArray(o.material)?o.material.length:1
      vertices+=o.geometry.getAttribute('position')?.count??0
      if(slots>256||vertices>600000)throw Error('角色过于复杂，请合并材质、精简网格后再试')
      o.material=Array.isArray(o.material)?o.material.map(normalize):normalize(o.material)
    })
    if(overrides.size)throw Error('模型里没有这些骨骼 '+Array.from(overrides.keys()).join('、').slice(0,88))
    if(!vertices)throw Error('未读到人物三角面')
    root.updateMatrixWorld(true)
    const out=await new GLTFExporter().parseAsync(root,{binary:true,animations:[],onlyVisible:true})
    if(!(out instanceof ArrayBuffer))throw Error('无法生成单文件模型')
    return out
  }finally{
    for(const url of urls)URL.revokeObjectURL(url)
    if(root)releaseMeshes(root)
  }
}

export async function transcode(files:Selection,bytes:ArrayBuffer){
  if(files.format==='pmx'||files.format==='pmd'){
    const {glb}=await convertMmd(new Uint8Array(bytes),{strictTextures:true,
      readTexture:async path=>new Uint8Array(await files.find(path).arrayBuffer())})
    return glb.buffer
  }
  try{return await geometry(files,bytes)}
  catch(e){
    if(e instanceof Error&&/[\u4e00-\u9fff]/.test(e.message))throw e
    throw Error('无法读取 '+files.format.toUpperCase()+'，请检查文件和贴图，或用 Blender 导出 GLB')
  }
}
