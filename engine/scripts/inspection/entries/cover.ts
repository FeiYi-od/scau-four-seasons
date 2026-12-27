// SPDX-License-Identifier: MIT
// Keep full-height profiles from the final mesh, even when the current
// collision level came from a separate foundation or a ramp surrogate.
import type {Vec} from '../../../src/content/schema'
import type {Face,Source,Tread,capture} from './treads'

type Layer={source:Source;paint:number;rgb:string;y:number}
export type Sample={p:Vec;ground?:Layer;cover?:Layer}
type Read=ReturnType<typeof capture>['visit']
const cell=(x:number)=>Math.floor(x*.5)
const key=(u:number,v:number)=>u*1_000_000+v

function at(t:Tread,offset:number):Vec{
  // The cap can have crossfall. Sample each lane on the actual triangle.
  const x=t.p[0]+t.ux*offset,z=t.p[2]+t.uz*offset
  for(const face of t.faces){
    const [a,b,c]=face.triangle,dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2]
    const det=dx*ez-ex*dz,u=((x-a[0])*ez-(z-a[2])*ex)/det,v=(dx*(z-a[2])-dz*(x-a[0]))/det
    if(u>=-.001&&v>=-.001&&u+v<=1.001)return [x,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]),z]
  }
  throw Error('Unresolved tread face '+t.faces[0].source.page)
}

/** Project only the columns over the discovered caps. A near-by upper
 * finish covering several successive treads is evidence of a backing
 * layer. A soil face above the step is recorded separately, never used
 * to classify the step as decorative concrete. */
export function crossSections(flights:Tread[][],visit:Read){
  const bins=new Map<number,Sample[]>()
  const rows=flights.map(run=>run.map(t=>{
    const offset=Math.min(t.width*.30,t.width*.5-.22)
    return [0,-offset,offset].map(d=>{
      const p=at(t,d),k=key(cell(p[0]),cell(p[2]))
      const column:Sample={p}
      const list=bins.get(k)
      if(list)list.push(column)
      else bins.set(k,[column])
      return column
    })
  }))
  const groups=[...bins.values()]
  visit((v,k,paint,read)=>{
    const soil=paint===4||paint===7||paint===8
    if(!soil&&(paint===3||paint===9))return
    const x=v[k],y=v[k+1],z=v[k+2]
    const dx=v[k+3]-x,dz=v[k+5]-z,ex=v[k+6]-x,ez=v[k+8]-z,det=dx*ez-ex*dz
    if(Math.abs(det)<1e-5||(!soil&&det>0))return
    const a=cell(Math.min(x,v[k+3],v[k+6])),b=cell(Math.max(x,v[k+3],v[k+6]))
    const c=cell(Math.min(z,v[k+5],v[k+8])),d=cell(Math.max(z,v[k+5],v[k+8]))
    let face:Face|undefined
    const project=(samples:Sample[])=>{
      for(const sample of samples){
        const px=sample.p[0]-x,pz=sample.p[2]-z
        const u=(px*ez-pz*ex)/det,w=(dx*pz-dz*px)/det
        if(u<-.00001||w<-.00001||u+w>1.00001)continue
        const h=y+u*(v[k+4]-y)+w*(v[k+7]-y),gap=h-sample.p[1]
        if(soil?(gap>1.76||gap<-.6||h<=(sample.ground?.y??-Infinity)):
          (gap<=.004||gap>.27||h>=(sample.cover?.y??Infinity)))continue
        face??=read()
        const layer={source:face.source,paint,rgb:face.rgb,y:h}
        if(soil)sample.ground=layer
        else sample.cover=layer
      }
    }
    // Background triangles can span kilometres. Don't rasterise their
    // bounding boxes into the index.
    if((b-a+1)*(d-c+1)>Math.max(groups.length,128)){
      for(const list of groups)project(list)
    }else for(let u=a;u<=b;u++)for(let w=c;w<=d;w++){
      const list=bins.get(key(u,w))
      if(list)project(list)
    }
  })
  return rows
}
