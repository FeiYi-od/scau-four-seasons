// SPDX-License-Identifier: MIT
import {onPaving} from '../../../../models/southwest-walk/footway.mjs'
import type {ContactLayers} from '../../content/contactLayers'
import {yanshanApron} from '../../content/yanshanFootings'
import {songshanCorners} from '../../content/songshanCorners'
import baked from './pathRoots.json'
import bend from './trackRoots.json'

// Ground strips in independent Blender/GLB parcels have no WSP ink. The
// compiler has already rejected raised decks, opened the planting islands
// and included a tuft's actual clearance. Never fetch triangles for grass.
type Mask=(x:number,z:number)=>boolean
type Layer=Pick<ContactLayers,'roadbed'|'fit'|'regionSites'|'relief'>
const cells=new WeakMap<Layer,Mask>()
const cell=(v:number)=>Math.floor(v/8)
export const pathInset=baked.inset

export function pathRoots(layer?:Layer):Mask|undefined{
  if(!layer||layer.fit?.file.sha256!==baked.fit||layer.roadbed?.file?.sha256!==baked.roadbed)return
  const cached=cells.get(layer)
  if(cached)return cached
  const live=layer.regionSites
  const tiles=new Map<number,number[]>()
  function stencil(origin:number[],points:number[],indices:number[]){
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
  for(const {asset,site,sha256,origin,points,indices} of baked.groups)
    if(live.some(r=>r.asset===asset&&r.site===site&&r.sha256===sha256))stencil(origin,points,indices)
  // Only the repaired Huashan 4 bank now supports blades under this bend.
  // Both the verified verge revision and the track itself must be present.
  const turf=layer.relief?.spec.graded?.find(p=>p.asset==='hsporch'&&p.part==='hsporch-verge-0')
  if(turf&&live.some(r=>r.asset===turf.asset&&r.sha256===turf.sha256)&&
    live.some(r=>r.asset===bend.asset&&r.site===bend.site&&r.sha256===bend.sha256)){
    stencil(bend.origin,bend.points,bend.indices)
    // The second half meets the swimming pool. Earlier versions of this
    // slope only had the eastern fan and must keep their original footprint.
    if(layer.relief?.fan('63a978b7546dacd5',1)?.[2]===267&&
      layer.relief.fan('2950f329a51f6197',12)?.[2]===4613)
      stencil(bend.west.origin,bend.west.points,bend.west.indices)
    const bank=layer.relief?.fan('2950f329a51f6197',11),turn=layer.relief?.fan('2950f329a51f6197',12)
    if(bank?.[2]===4251&&bank[5]===356&&turn?.[2]===4613&&turn[5]===954)
      stencil(bend.bank.origin,bend.bank.points,bend.bank.indices)
  }
  // Yanshan 5: the two signed panels (16/19) share the grey wearing
  // course. Stop at the half-weight contour, retaining the planted bank.
  if(yanshanApron(layer.relief)){
    const pad=Math.round(pathInset*1000)
    stencil([133300,-581200],[-pad,-pad,3700+pad,-pad,3700+pad,1550+pad,-pad,1550+pad],[0,1,2,0,2,3])
  }
  // Agronomy 76. The re-seated walk is close enough for the underlying
  // lawn to sprout through it. Follow the 101.5 contour of 308 and 3874
  // to the stone end of 3873, including the measured tuft root radius.
  const course=layer.relief?.groundEdges?.rims?.get('b13aefc34e50a8d2',8)
  if(course?.[2]===2980&&course[3]===3888){
    stencil([52000,-351300],[975,-49,394,-2140,-1761,-98,-1965,613,123,2402,1552,2024],
      [0,1,2,0,2,3,0,3,4,0,4,5])
    // Plate 297 is entirely paved (100, 100, 101). Its three sides
    // include the same 182 mm clearance as the other signed paths.
    if(course[6].some(([id])=>id===297))
      stencil([50000,-374000],[-3303,985,1587,2236,1474,-2768],[0,1,2])
    // Recessed lawn under 298 / 315 and the first landing of 3fad.
    // The eastern edge follows the slant of 147, clear of the next row.
    if(course[6].some(([id])=>id===1038))
      stencil([50000,-372000],[-182,-626,1575,-182,1610,1198,-182,1218],[0,1,2,0,2,3])
  }
  // Songshan 51. The fine lawn continues underneath stone 293. Use
  // that parent's half-weight contour with the existing 182 mm root
  // clearance. Adjacent planted stones still grow their own grass.
  const bank=layer.relief?.groundEdges?.rims?.get('3017366fbec78485',6)
  if(bank&&songshanCorners(bank)?.cut(293)){
    stencil([-63200,-102200],[2257,-2411,-588,310,2688,-383,4084,-1718],[0,1,2,0,2,3])
  }
  const contains=(x:number,z:number)=>{
    if(onPaving(x,z,pathInset))return true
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
