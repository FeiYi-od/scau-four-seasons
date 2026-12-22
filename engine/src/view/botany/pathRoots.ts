// SPDX-License-Identifier: MIT
import type {ContactLayers} from '../../content/contactLayers'
import baked from './pathRoots.json'

// Ground strips in independent Blender/GLB parcels have no WSP ink. The
// compiler has already rejected raised decks, opened the planting islands
// and included a tuft's actual clearance. Never fetch triangles for grass.
type Mask=(x:number,z:number)=>boolean
type Layer=Pick<ContactLayers,'roadbed'|'fit'|'regionSites'>
const cells=new WeakMap<Layer,Mask>()
const cell=(v:number)=>Math.floor(v/8)
export const pathInset=baked.inset

export function pathRoots(layer?:Layer):Mask|undefined{
  if(!layer||layer.fit?.file.sha256!==baked.fit||layer.roadbed?.file?.sha256!==baked.roadbed)return
  const cached=cells.get(layer)
  if(cached)return cached
  const live=layer.regionSites
  const tiles=new Map<number,number[]>()
  for(const group of baked.groups){
    const {asset,site,sha256,origin,points,indices}=group
    if(!live.some(r=>r.asset===asset&&r.site===site&&r.sha256===sha256))continue
    const x=(i:number)=>(origin[0]+points[2*indices[i]])*.001
    const z=(i:number)=>(origin[1]+points[2*indices[i]+1])*.001
    for(let i=0;i<indices.length;i+=3){
      const a=x(i),b=z(i),c=x(i+1),d=z(i+1),e=x(i+2),f=z(i+2)
      const dx=c-a,dz=d-b,s=e-a,t=f-b
      const inv=1/(dx*t-dz*s)
      const right=cell(Math.max(a,c,e)),bottom=cell(Math.max(b,d,f))
      for(let u=cell(Math.min(a,c,e));u<=right;u++){
        for(let v=cell(Math.min(b,d,f));v<=bottom;v++){
          const key=u*65536+v
          let list=tiles.get(key)
          if(!list)tiles.set(key,list=[])
          list.push(a,b,t*inv,-s*inv,-dz*inv,dx*inv)
        }
      }
    }
  }
  const contains=(x:number,z:number)=>{
    const faces=tiles.get(cell(x)*65536+cell(z))
    if(!faces)return false
    for(let i=0;i<faces.length;i+=6){
      const u=x-faces[i],v=z-faces[i+1],a=faces[i+2]*u+faces[i+3]*v
      if(a< -1e-8||a>1.00000001)continue
      const b=faces[i+4]*u+faces[i+5]*v
      if(b>=-1e-8&&a+b<=1.00000001)return true
    }
    return false
  }
  cells.set(layer,contains)
  return contains
}
