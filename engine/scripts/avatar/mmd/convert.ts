// SPDX-License-Identifier: MIT
import {buildGlb} from './glb'
import {MiB,readMmd} from './read'
import {pieces,expressions} from './mesh'
import {label,skeleton} from './rig'
import {normalizeTexturePath,texture,type TextureReader,type Image} from './textures'

export {normalizeTexturePath}
export type {TextureReader}
export interface MmdOptions{
  /** Metres per source unit. */
  scale?:number
  /** The caller owns the file picker or local directory. No network fallback. */
  readTexture?:TextureReader
  strictTextures?:boolean
}
export interface MmdReport{
  format:'PMX'|'PMD';version:number;name:string;vertices:number;triangles:number;materials:number;bones:number
  mapped:string[];skinned:boolean;morphs:string[];textures:string[];missing:string[];warnings:string[]
}

/** Return an independent, self-contained GLB. Pass glb.buffer to importModel. */
export async function convertMmd(input:Uint8Array,options:MmdOptions={}):Promise<{glb:Uint8Array<ArrayBuffer>;report:MmdReport}>{
  const model=readMmd(input,options.scale??.08)
  const rig=skeleton(model.bones),parts=pieces(model),maps=new Map<string,Image>(),missing:string[]=[]
  // Validate every key before the first callback, including across materials.
  const paths=new Set(parts.flatMap(p=>p.material.texture?[normalizeTexturePath(p.material.texture)]:[]))
  if(paths.size>64)throw Error('角色材质超过 64 张贴图')
  let pixels=0,total=0,raw=0
  for(const path of paths){
    const data=await options.readTexture?.(path)
    if(data==null){
      if(options.strictTextures)throw Error('缺少本地贴图 '+path)
      missing.push(path)
      continue
    }
    raw+=data.byteLength
    if(raw>64*MiB)throw Error('输入贴图总量超过 64 MiB')
    const image=texture(path,data)
    total+=image.data.byteLength;pixels+=image.pixels
    if(total>48*MiB||pixels>32*MiB)throw Error('内嵌贴图总量超过 48 MiB 或 33554432 像素')
    maps.set(path,image)
  }
  if(missing.length)model.warnings.add('部分贴图未提供，已保留材质底色')
  if(!rig.skinned)model.warnings.add('缺少髋、头或成对的双臂或大腿，引擎将按静态模型显示')
  const geometry=parts.reduce((sum,p)=>sum+p.vertices.length*(model.bones.length?56:32)+p.indices.byteLength,0)
  const morphs=expressions(model,parts,62*MiB-geometry-total-model.bones.length*64)
  const glb=buildGlb(model,parts,maps,rig)
  const report:MmdReport={format:model.format,version:model.version,name:label(model.name),
    vertices:model.geometry.position.length/3,triangles:model.indices.length/3,materials:parts.length,
    bones:model.bones.length,mapped:rig.mapped,skinned:rig.skinned,morphs,textures:[...maps.keys()],
    missing,warnings:[...model.warnings]}
  return {glb,report}
}
