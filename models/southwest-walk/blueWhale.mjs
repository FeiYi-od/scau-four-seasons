// SPDX-License-Identifier: MIT
// FeiYi-od / models/blue-whale @ 4f26c002f8a3206f455365b9bcaebed6d6e3f996
// https://github.com/FeiYi-od/scau-four-seasons/releases/tag/blue-whale-v1.1.0
// The model is optional, registered in the build manifest. This
// module never changes the live rental templates or contacts a remote host.
export const releaseSHA256='bd0864abbd4caf37feb0e0c44cee53037d481a01bc16260e00ca16954b98801d'
export const vehicleKey='models/blue-whale.glb.'
export const lodKey='models/blue-whale.lod.'

// Only the lower-detail indices change. All vertex attributes, materials
// and textures remain shared, including the ten original label textures.
function indices(buffer){
  const view=new DataView(buffer),parts=new Map()
  for(let at=0;at<buffer.byteLength;){
    const mesh=view.getUint32(at,true),primitive=view.getUint32(at+4,true)
    const full=view.getUint32(at+8,true),size=view.getUint32(at+12,true)
    at+=16
    if(size%3||!size||size>=full)throw Error('Malformed blue whale LOD')
    parts.set(mesh+'/'+primitive,{full,index:new Uint16Array(buffer,at,size)})
    at+=size*2
  }
  return parts
}

function parked(T,gltf,low){
  const near=new T.Group(),far=new T.Group()
  near.name='蓝鲸号 · 1.1.0'
  far.name='蓝鲸号 · 远景'
  // The authored model is already Y-up, -Z forward and in metres. Freeze
  // the parked pose (helmet in basket, stand down) before instancing.
  gltf.scene.updateMatrixWorld(true)
  const bins=new Map(),palette=new Uint8Array(128*4)
  let slot=0
  gltf.scene.traverseVisible(node=>{
    if(!node.isMesh)return
    const mat=node.material,ref=gltf.parser.associations.get(node)
    const geometry=node.geometry.clone().applyMatrix4(node.matrixWorld)
    const index=geometry.index.array,lower=low?.get(ref.meshes+'/'+ref.primitives)
    const distant=lower?.full===index.length?lower.index:index
    const key=mat.map?.uuid??'paint'
    if(!bins.has(key))bins.set(key,[])
    // Keep material response per surface without a draw for every bolt.
    // Non-decal UVs address a 1D roughness/metalness lookup table.
    if(slot>=128)throw Error('Unsupported blue whale material layout')
    palette.set([255,Math.round(mat.roughness*255),Math.round(mat.metalness*255),255],slot*4)
    bins.get(key).push({geometry,mat,index,distant,slot:slot++})
  })
  const lookup=new T.DataTexture(palette,128,1)
  lookup.needsUpdate=true
  const paint=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    metalness:1,roughness:1,metalnessMap:lookup,roughnessMap:lookup})
  for(const [key,items] of bins){
    const decal=key!=='paint'
    const material=decal?items[0].mat:paint
    if(decal){
      material.map.anisotropy=12
      material.transparent=false
      material.depthWrite=true
      material.alphaTest=.4
      material.polygonOffset=true
      material.polygonOffsetFactor=-1
      material.polygonOffsetUnits=-1
      material.needsUpdate=true
    }
    let count=0,n=0,d=0
    for(const item of items){
      count+=item.geometry.attributes.position.count
      n+=item.index.length
      d+=item.distant.length
    }
    const pos=new Float32Array(count*3),normal=new Float32Array(count*3)
    const color=decal?null:new Float32Array(count*3),uv=new Float32Array(count*2)
    const Index=count>65535?Uint32Array:Uint16Array
    const fullIdx=new Index(n),farIdx=new Index(d)
    let v=0,f=0,l=0
    for(const item of items){
      const {position,normal:norm,uv:tex}=item.geometry.attributes
      pos.set(position.array,v*3)
      normal.set(norm.array,v*3)
      if(decal)uv.set(tex.array,v*2)
      else for(let j=v;j<v+position.count;j++){
        item.mat.color.toArray(color,j*3)
        uv[j*2]=(item.slot+.5)/128
        uv[j*2+1]=.5
      }
      for(const i of item.index)fullIdx[f++]=i+v
      for(const i of item.distant)farIdx[l++]=i+v
      v+=position.count
    }
    const attributes={
      position:new T.BufferAttribute(pos,3),normal:new T.BufferAttribute(normal,3),
      uv:new T.BufferAttribute(uv,2)
    }
    if(color)attributes.color=new T.BufferAttribute(color,3)
    function add(parent,idx){
      const g=new T.BufferGeometry()
      for(const [name,attribute] of Object.entries(attributes))g.setAttribute(name,attribute)
      g.setIndex(new T.BufferAttribute(idx,1))
      g.computeBoundingSphere()
      const part=new T.Mesh(g,material)
      part.name=decal?material.name:'蓝鲸号 · 车架与部件'
      part.castShadow=!decal
      part.receiveShadow=true
      parent.add(part)
    }
    add(near,fullIdx)
    if(low)add(far,farIdx)
  }
  if(low)Object.defineProperty(near.userData,'distant',{value:far})
  return near
}

export async function loadBlueWhale(T,GLTFLoader,files,read){
  const paths=Object.keys(files)
  const glb=paths.find(p=>p.startsWith(vehicleKey))
  if(!glb)return
  const lod=paths.find(p=>p.startsWith(lodKey))
  try{
    const [data,low]=await Promise.all([
      read(glb),
      lod?read(lod).then(indices).catch(()=>undefined):undefined
    ])
    const gltf=await new GLTFLoader().parseAsync(data,'')
    return parked(T,gltf,low)
  }catch(error){
    console.warn('蓝鲸号本地模型不可用，保留原停车区车辆',error)
    return undefined
  }
}
