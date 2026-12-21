// SPDX-License-Identifier: MIT
import * as T from 'three'
import {potLeaves} from './botany/potted'
import {titleArea,deskArea,timberArea,paperArea,press,type Exhibit} from './art/printshop'

const applied=new WeakSet<T.Mesh>()
export function exhibitionUV(g:T.BufferGeometry,sheet:Exhibit){
  const pos=g.getAttribute('position'),index=g.index
  if(!index||index.count!==sheet.faces*3||!pos||pos.count!==sheet.vertices)return
  const uv=new Uint16Array(2*pos.count)
  function fit(face:number,[x,y,w,h]:number[],flat=false){
    if(!Number.isSafeInteger(face)||face<0||face+2>sheet.faces)return false
    const vertices=[...new Set(index!.array.slice(face*3,face*3+6))]
    if(vertices.length!==4)return false
    const points=vertices.map(i=>new T.Vector3().fromBufferAttribute(pos,i))
    const n=new T.Triangle(points[0],points[1],points[2]).getNormal(new T.Vector3())
    const u=new T.Vector3(n.z,0,-n.x).normalize()
    if(flat){
      if(n.y<.9999)return false
      const edges=points.slice(1).map(p=>p.clone().sub(points[0])).sort((a,b)=>a.lengthSq()-b.lengthSq())
      u.copy(edges[1]).normalize()
    }else if(Math.abs(n.y)>.03||u.lengthSq()<.9)return false
    const v=n.clone().cross(u)
    const across=points.map(p=>p.dot(u)),up=points.map(p=>p.dot(v))
    const left=Math.min(...across),width=Math.max(...across)-left
    const top=Math.max(...up),height=top-Math.min(...up)
    if(width<.28||height<.21||Math.abs(Math.log(width/height*h/w))>.1)return false
    let corners=0
    for(let i=0;i<vertices.length;i++){
      const a=(across[i]-left)/width,b=(top-up[i])/height
      if(Math.abs(a-Math.round(a))>.005||Math.abs(b-Math.round(b))>.005)return false
      if(uv[2*vertices[i]])return false
      corners|=1<<(Math.round(a)+2*Math.round(b))
      // Leave a texel and a half of gutter on each edge of the printed sheet.
      uv[2*vertices[i]]=Math.round((x+1.5+(w-3)*a)*65535/1024)
      uv[2*vertices[i]+1]=Math.round((y+1.5+(h-3)*b)*65535/1024)
    }
    return corners===15
  }
  if(!fit(sheet.sign.face,titleArea)||!fit(sheet.desk.face,deskArea))return
  for(const card of sheet.prints.panels){
    if(!Number.isInteger(card.plate)||card.plate<0||card.plate>5||!fit(card.face,paperArea(card.plate)))return
  }
  const seats=sheet.seats?.tops??[]
  for(const face of seats)if(!fit(face,timberArea,true))return
  // Refuse a shared corner which would extend ink onto an adjacent frame.
  let triangles=0
  for(let i=0;i<index.count;i+=3){
    const k=+!!uv[2*index.getX(i)]+ +!!uv[2*index.getX(i+1)]+ +!!uv[2*index.getX(i+2)]
    if(k&&k!==3)return
    if(k)triangles++
  }
  if(triangles!==4+2*(sheet.prints.panels.length+seats.length))return
  return new T.BufferAttribute(uv,2,true)
}
export function dressExhibit(root:T.Object3D,sheet:Exhibit|undefined,hash:string,compact:boolean){
  if(!sheet||sheet.sha256!==hash)return
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||applied.has(o)||
      o.userData.name!==sheet.node&&o.name!==sheet.node&&o.parent?.userData.name!==sheet.node)return
    const base=o.material
    if(!(base instanceof T.MeshStandardMaterial)||base.transparent||base.map)return
    const uv=exhibitionUV(o.geometry,sheet)
    if(!uv)return
    const ink=press(sheet,compact)
    o.geometry.setAttribute('exhibit',uv)
    if(sheet.pots)potLeaves(o,sheet.pots.first,sheet.pots.faces,compact,sheet.vessels)
    const old=base.onBeforeCompile,cache=base.customProgramCacheKey()
    // Keep the already-attached lifetime of the light volume. The site
    // owns and releases this atlas together with the material.
    Object.assign(base,{printSheet:ink})
    base.customProgramCacheKey=()=>cache+'-print-surface'
    base.onBeforeCompile=(s,r)=>{
      old.call(base,s,r)
      s.uniforms.printSheet={value:ink}
      s.vertexShader='attribute vec2 exhibit; varying vec2 pressUV;\n'+s.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\npressUV=exhibit;')
      s.fragmentShader='uniform sampler2D printSheet;varying vec2 pressUV;\n'+s.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec2 printDX=dFdx(pressUV),printDY=dFdy(pressUV);
          if(pressUV.x>.0001){
            vec3 pigment=textureGrad(printSheet,pressUV,printDX,printDY).rgb;
            diffuseColor.rgb=pigment;
            if(pressUV.x<.5&&pressUV.y<.56){
              totalEmissiveRadiance+=pigment*.13*smoothstep(.11,.49,pigment.r);
            }
          }`)
    }
    applied.add(o)
  })
}
