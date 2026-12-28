// SPDX-License-Identifier: MIT
import * as T from 'three'
import {dressPlanter} from './botany/planter'
import {header,finish} from './lighting/aperture'

type Part={name:string;material:string;vertices:number;faces:number;runs:number[][]}
export type WindowBook=Record<string,{sha256:string;parts:Part[];beds?:{name:string;first:number;source:string}[]}>
type Lighting=Record<string,T.IUniform>
const installed=new WeakSet<T.Mesh>()

/** Reserve eight tags for plain surfaces. Four corners of an opaque, upright
 * rectangle share one of the remaining 62 seeds. Both the room and shade
 * stay fixed when draw batches, camera, time or streaming order change. */
export function windowTags(g:T.BufferGeometry,part:Part){
  const p=g.getAttribute('position'),idx=g.index
  if(!idx||idx.count!==part.faces*3||!p||p.count!==part.vertices)return
  const slots=new Uint8Array(p.count)
  const f=idx.array
  let end=0
  for(const row of part.runs){
    const [at,n,style,stride=n,times=1]=row
    if(row.length!==3&&row.length!==5||!row.every(Number.isSafeInteger)||at<end||n<1||
      times<1||stride<n||style<1||style>5||at+n+(times-1)*stride>part.faces)return
    for(let r=0;r<times;r++){
      const start=at+r*stride
      end=start+n
      for(let j=start*3;j<end*3;j++)slots[f[j]]=style
    }
  }
  const corner=new Uint32Array(4)
  for(const [at,n,style,stride=n,times=1] of part.runs){
    if(style!==1)continue
    for(let r=0;r<times;r++){
      const start=(at+r*stride)*3
      for(let i=start;i+5<start+n*3;i+=6){
        // Use the exported diagonal only. Other topology stays reflective.
        if(f[i]!==f[i+3]||f[i+2]!==f[i+4])continue
        corner[0]=f[i];corner[1]=f[i+1];corner[2]=f[i+2];corner[3]=f[i+5]
        let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
        for(let j=0;j<4;j++){
          const v=corner[j],x=p.getX(v),y=p.getY(v),z=p.getZ(v)
          x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z)
          x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z)
        }
        const h=y1-y0,dx=x1-x0,dz=z1-z0,w=Math.hypot(dx,dz)
        if(h<.39||h>4.9||w<.34||w>6.7)continue
        let mask=0,bits=0
        for(let j=0;j<4;j++){
          const v=corner[j],x=p.getX(v),y=p.getY(v),z=p.getZ(v)
          if(slots[v]!==1||Math.min(x-x0,x1-x)>.018||Math.min(y-y0,y1-y)>.018||Math.min(z-z0,z1-z)>.018)break
          const tag=Number(dx>=dz?x*2>x0+x1:z*2>z0+z1)+(2*y>y0+y1?2:0)
          mask|=1<<tag;bits|=tag<<(2*j)
        }
        if(mask!==15)continue
        const id=Math.imul(Math.floor((x0+x1)/8.4),0x1f123bb5)^Math.imul(Math.floor((z0+z1)/8.4),0x42724e13)^
          Math.imul(Math.floor((y0+y1)/6.8),0x19497df1)
        const code=8+4*((id>>>0)%62)
        for(let j=0;j<4;j++)slots[corner[j]]=code+((bits>>>(2*j))&3)
      }
    }
  }
  return slots
}

function bind(o:T.Mesh,p:Part,u:Lighting,compact:boolean,declared=false){
  const base=o.material
  if(installed.has(o)||o instanceof T.InstancedMesh||!(base instanceof T.MeshStandardMaterial)||
    base.name!==p.material||!declared&&base.map||p.runs.some(row=>(row[2]===3)!==base.transparent))return false
  const slots=windowTags(o.geometry,p)
  if(!slots)return false
  if(declared&&p.runs[0][2]===1){
    // A Blender primitive can share vertices across neighbouring panes.
    // Keep the reflection but omit room parallax for a connected sheet.
    const a=o.geometry.index!.array
    for(let i=0;i<a.length;i+=3){
      const kind=(j:number)=>slots[a[j]]<8?slots[a[j]]:slots[a[j]]&~3
      if(kind(i)!==kind(i+1)||kind(i)!==kind(i+2)){
        slots.fill(1)
        break
      }
    }
  }
  o.geometry.setAttribute('aperture',new T.BufferAttribute(slots,1))
  const m=base.clone(),old=base.onBeforeCompile,key=base.customProgramCacheKey()+'-aperture-v1-'+Number(compact)
  m.customProgramCacheKey=()=>key
  m.onBeforeCompile=(s,r)=>{
    old.call(m,s,r)
    Object.assign(s.uniforms,u)
    s.vertexShader='attribute float aperture; varying vec3 windowTag;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float id=floor(aperture*.25);
        windowTag=vec3(mod(aperture,2.),mod(floor(aperture*.5),2.),aperture<8.?aperture:6.+id);`)
    s.fragmentShader=(compact?'#define SIMPLE_PANES\n':'')+header+s.fragmentShader
      .replace('#include <opaque_fragment>',finish+'\n#include <opaque_fragment>')
  }
  o.material=m
  installed.add(o)
  return true
}

/** A new GLB may identify whole indexed glass primitives by material.
 * Never infer glass from how dark a surface is, its mesh name or a texture.
 * Use the same sun, tree shadows and weather response as the older city. */
export function authoredGlass(root:T.Object3D,u:Lighting,compact:boolean){
  let count=0
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.SkinnedMesh||o instanceof T.InstancedMesh||
      !(o.material instanceof T.MeshStandardMaterial))return
    const m=o.material,g=o.geometry,role=m.userData.wushanGlass
    const style=role==='pane'?1:role==='smoked'?2:role==='clear'?3:0
    if(!style||m instanceof T.MeshPhysicalMaterial||m.userData.wushanFinish!==undefined||
      m.alphaTest||m.alphaHash||m.wireframe||m.transparent!==(style===3)||
      !g.index||g.index.count%3||!g.index.count||!g.getAttribute('normal')||
      !g.getAttribute('position')||g.getAttribute('aperture')||g.groups.length||
      Object.keys(g.morphAttributes).length)return
    const faces=g.index.count/3,vertices=g.getAttribute('position').count
    const p:Part={name:o.name,material:m.name,vertices,faces,runs:[[0,faces,style]]}
    if(bind(o,p,u,compact,true))count++
  })
  return count
}

export function dressWindows(root:T.Object3D,asset:string,hash:string,book:WindowBook,u:Lighting,compact:boolean,noise?:T.Texture){
  const entry=book[asset]
  if(!entry||entry.sha256!==hash)return 0
  const parts=new Map(entry.parts.map(p=>[p.name,p]))
  let count=0
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const p=parts.get(o.userData.name)??parts.get(o.parent?.userData.name)??parts.get(o.name)
    if(p&&bind(o,p,u,compact))count++
  })
  if(noise&&entry.beds)for(const bed of entry.beds){
    const host=root.getObjectByProperty('name',T.PropertyBinding.sanitizeNodeName(bed.name))
    if(host instanceof T.Mesh&&host.userData.sourceSpans?.some((s:unknown)=>
      Array.isArray(s)&&s[0]===bed.first&&s[1]===12&&s[2]===bed.source))dressPlanter(host,bed.first,noise)
  }
  return count
}
