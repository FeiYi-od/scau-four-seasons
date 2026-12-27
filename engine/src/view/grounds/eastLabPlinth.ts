// SPDX-License-Identifier: MIT
import * as T from 'three'
import {eastApron,northApron,hasEastLab,type Point} from '../../content/eastLabPlinth'
import type {SurfaceData} from '../../content/surface'
import type {Fragment} from '../pageGeometry'

// TS-006. Follow the two apron edges in the installed survey, not the
// coarser building polygon. Leave the slab nosing and its pick IDs intact.
// The corner turns twice. The original grey footing begins at Z 526.12.
type Edge={page:string;chunk:number;frame:Fragment;top:number;path:Point[]}
const north:Edge={page:'928831d579b90848',chunk:11,frame:[2606,716,12,496,.004,0],top:1.864,
  path:northApron}
const east:Edge={page:'595642edea0d8482',chunk:1,frame:[1354,787,12,521,.001,0],top:1.839,
  path:eastApron}
const edgeFor=(page:string)=>page===north.page?north:page===east.page?east:undefined
const bays=(a:Point,b:Point)=>Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/3)
export function plinthReserve(page:string){
  const e=edgeFor(page)
  if(!e)return 0
  return e.path.slice(1).reduce((sum,b,i)=>sum+4*bays(e.path[i],b),0)
}

/** The verandas are already in the campus packet. Return a skirt in the
 * same millimetre frame as each host. No floor, street or tree is moved. */
export function eastLabPlinth(s:SurfaceData,page:string,chunk:number,frame:Fragment,paint:T.Material){
  const e=edgeFor(page)
  if(!e||chunk!==e.chunk||e.frame.some((v,i)=>frame[i]!==v)||!hasEastLab(s))return
  const [,x,y,z,q]=frame,count=plinthReserve(page)
  const xyz=new Int16Array(count*9),ink=new Uint8Array(count*12)
  let k=0,j=0
  const vertex=(p:Point,h:number,tone:number)=>{
    xyz[k++]=Math.round((p[0]-x)/q);xyz[k++]=Math.round((h-y)/q);xyz[k++]=Math.round((p[1]-z)/q)
    ink[j++]=tone;ink[j++]=tone+3;ink[j++]=tone-4;ink[j++]=0
  }
  for(let i=1;i<e.path.length;i++){
    const a=e.path[i-1],b=e.path[i],n=bays(a,b)
    const pick=(t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
    const width=Math.hypot(b[0]-a[0],b[1]-a[1])
    for(let bay=0;bay<n;bay++){
      const p=pick(bay/n),seam=pick((bay+1)/n-.024/width),end=pick((bay+1)/n)
      // Bury the bottom below both the triangular grade and the visible
      // verge. No part of this return should be visible under the grass.
      const low=Math.min(s.height(...p),s.height(...end),e.top)-.8
      const panel=(u:Point,v:Point,tone:number)=>{
        vertex(u,e.top,tone);vertex(v,e.top,tone);vertex(u,low,tone)
        vertex(v,e.top,tone);vertex(v,low,tone);vertex(u,low,tone)
      }
      panel(p,seam,129+(bay%3)*2)
      panel(seam,end,97)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz,3))
  g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
  g.computeBoundingBox()
  const mesh=new T.Mesh(g,paint)
  mesh.name='eastlab.plinth.'+(e===north?'north':'east')
  mesh.matrixAutoUpdate=false
  mesh.receiveShadow=true
  return {mesh,count,bytes:xyz.byteLength+ink.byteLength}
}
