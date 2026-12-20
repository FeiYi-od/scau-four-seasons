// SPDX-License-Identifier: MIT
import type {Model,Geometry} from './read'
import {MiB} from './read'
import type {Piece} from './mesh'
import type {Image} from './textures'
import {normalizeTexturePath} from './textures'
import {label,skeleton} from './rig'

type Block=Uint8Array|Uint16Array|Uint32Array|Float32Array
type Row=Record<string,unknown>
const align=(n:number)=>Math.ceil(n/4)*4
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const bytes=(a:Block)=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
class Binary{
  readonly bufferViews:Row[]=[]
  readonly accessors:Row[]=[]
  private readonly blocks:Uint8Array[]=[]
  private length=0
  push(a:Block){
    const byteLength=a.byteLength,byteOffset=this.length
    this.length+=align(byteLength)
    if(this.length>64*MiB)throw Error('MMD 模型与贴图超出 GLB 的 64 MiB 限制')
    this.blocks.push(bytes(a))
    return this.bufferViews.push({buffer:0,byteOffset,byteLength})-1
  }
  accessor(a:Block,n:number,bounds=false){
    const componentType=a instanceof Float32Array?5126:a instanceof Uint32Array?5125:5123
    const type=n===16?'MAT4':n===1?'SCALAR':'VEC'+n
    const entry:Row={componentType,bufferView:this.push(a),count:a.length/n,type}
    if(bounds){
      const min=Array(n).fill(Infinity) as number[],max=Array(n).fill(-Infinity) as number[]
      for(let i=0;i<a.length;i++){const k=i%n;min[k]=Math.min(min[k],a[i]);max[k]=Math.max(max[k],a[i])}
      entry.min=min;entry.max=max
    }
    return this.accessors.push(entry)-1
  }
  encode(doc:Row){
    const json=new TextEncoder().encode(JSON.stringify({...doc,buffers:[{byteLength:this.length}],
      bufferViews:this.bufferViews,accessors:this.accessors}))
    const size=align(json.length),bin=20+size,n=bin+8+this.length
    if(size>8*MiB||n>64*MiB)throw Error('角色 GLB 超出引擎大小限制，请精简模型或贴图')
    const out=new Uint8Array(n),view=new DataView(out.buffer)
    const write=(offset:number,v:number)=>view.setUint32(offset,v,true)
    write(0,0x46546c67);write(4,2);write(8,n)
    write(12,size);write(16,0x4e4f534a)
    out.fill(32,20,bin);out.set(json,20)
    write(bin,this.length);write(bin+4,0x004e4942)
    let p=bin+8
    for(const block of this.blocks){out.set(block,p);p+=align(block.length)}
    return out
  }
}

export function buildGlb(model:Model,parts:Piece[],maps:Map<string,Image>,rig:ReturnType<typeof skeleton>){
  const bin=new Binary(),nodes:Row[]=[],meshes:Row[]=[],materials:Row[]=[],scene:number[]=[]
  const doc:Row={asset:{version:'2.0',generator:'Wushan MMD',extras:{mmd:{name:label(model.name),format:model.format,
    version:model.version}}},scene:0,scenes:[{nodes:scene}],nodes,meshes,materials}
  const textures:Row[]=[],images:Row[]=[],keys=new Map<string,number>()
  for(const [path,image] of maps){
    const {mimeType,data}=image,source=images.push({bufferView:bin.push(data),mimeType})-1
    keys.set(path,source)
    if(mimeType==='image/webp'){
      doc.extensionsUsed=doc.extensionsRequired=['EXT_texture_webp']
      textures.push({extensions:{EXT_texture_webp:{source}}})
    }else textures.push({source})
  }
  if(textures.length){doc.images=images;doc.textures=textures}
  const bones=model.bones
  if(bones.length){
    // Positions in MMD are absolute bind pivots. glTF nodes need local
    // translations, but inverse bind matrices use the absolute values.
    const inverse=new Float32Array(bones.length*16),children=Array.from({length:bones.length+1},()=>[] as number[])
    for(const [i,b] of bones.entries())children[b.parent+1].push(i+1)
    nodes.push({name:'MMD_Rig',children:children[0]})
    scene.push(0)
    for(const [i,b] of bones.entries()){
      const translation=b.position.map((x,k)=>x-(bones[b.parent]?.position[k]??0))
      const node:Row={name:rig.joints[i],translation,extras:{mmdName:label(b.name),mmdEnglish:label(b.english)}}
      if(children[i+1].length)node.children=children[i+1]
      nodes.push(node)
      const [x,y,z]=b.position
      inverse.set([1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1],i*16)
    }
    doc.skins=[{skeleton:0,joints:bones.map((_,i)=>i+1),inverseBindMatrices:bin.accessor(inverse,16)}]
  }
  for(const [i,p] of parts.entries()){
    const mat=p.material,name=label(mat.name)||'Material_'+i
    const texture=mat.texture&&normalizeTexturePath(mat.texture)
    const image=texture?maps.get(texture):undefined
    const pbr:Row={baseColorFactor:mat.rgba.map(clamp),metallicFactor:0,roughnessFactor:.81}
    if(texture&&image)pbr.baseColorTexture={index:keys.get(texture)}
    const material:Row={name,doubleSided:mat.double,pbrMetallicRoughness:pbr}
    if(mat.rgba[3]<1)material.alphaMode='BLEND'
    else if(image?.alpha){material.alphaMode='MASK';material.alphaCutoff=.33}
    materials.push(material)
    const gather=(field:keyof Geometry,width:number)=>{
      const src=model.geometry[field]
      const dest=src instanceof Uint16Array?new Uint16Array(width*p.vertices.length):new Float32Array(width*p.vertices.length)
      for(let j=0;j<p.vertices.length;j++)for(let k=0;k<width;k++)dest[j*width+k]=src[p.vertices[j]*width+k]
      return bin.accessor(dest,width,field==='position')
    }
    const attributes:Row={POSITION:gather('position',3),NORMAL:gather('normal',3),TEXCOORD_0:gather('uv',2)}
    if(bones.length){attributes.JOINTS_0=gather('joints',4);attributes.WEIGHTS_0=gather('weights',4)}
    const primitive:Row={attributes,indices:bin.accessor(p.indices,1),material:i}
    const mesh:Row={name,primitives:[primitive]}
    if(p.targets.size){
      mesh.extras={targetNames:[...p.targets.keys()]}
      mesh.weights=Array(p.targets.size).fill(0)
      primitive.targets=[...p.targets.values()].map(a=>({POSITION:bin.accessor(a,3,true)}))
    }
    meshes.push(mesh)
    const node:Row={name:'MMD_mesh_'+i,mesh:i}
    if(bones.length)node.skin=0
    scene.push(nodes.push(node)-1)
  }
  return bin.encode(doc)
}
