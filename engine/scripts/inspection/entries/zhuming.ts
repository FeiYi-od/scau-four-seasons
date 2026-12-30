// SPDX-License-Identifier: MIT
// Rebuild with node --import tsx scripts/inspection/entries/zhuming.ts
// from the engine directory. Use the same survey grid as soilFans.
import {pathToFileURL} from 'node:url'
import {compileAtlas} from '../../../src/content/compileAtlas'
import type {SurfaceData} from '../../../src/content/surface'
import type {Vec} from '../../../src/content/schema'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {lawnCorner,zhumingPages,zhumingTurf} from '../../../src/view/grounds/zhuming'

type Knot={id:number;area:number;drop:number}
type Demand={knots:Knot[];weights:Vec;mm:number}

// Both surfaces are affine on each intersection. An extremum must be at a
// corner of either triangle or where a WSP edge crosses x, z, or x+z of
// the support triangulation. There are no road subcells under this lawn.
export function spanErrors(s:SurfaceData,points:Vec[],take:(weights:Vec,error:number)=>void){
  const [a,b,c]=points,step=s.shape.step
  const u=b[0]-a[0],v=b[2]-a[2],w=c[0]-a[0],r=c[2]-a[2]
  const det=u*r-v*w
  const sample=(x:number,z:number)=>{
    const t=((x-a[0])*r-(z-a[2])*w)/det,g=((z-a[2])*u-(x-a[0])*v)/det
    const h=1-t-g
    if(Math.min(h,t,g)<-1e-7)return
    take([Math.max(0,h),Math.max(0,t),Math.max(0,g)],1000*(h*a[1]+t*b[1]+g*c[1]-s.height(x,z)))
  }
  for(let i=0;i<3;i++){
    const [x,,z]=points[i],[ex,,ez]=points[(i+1)%3]
    sample(x,z)
    for(const [lo,hi] of [[x,ex],[z,ez],[x+z,ex+ez]]){
      for(let k=step*Math.ceil(Math.min(lo,hi)/step);k<Math.max(lo,hi);k+=step){
        const t=(k-lo)/(hi-lo)
        if(t>0&&t<1)sample(x+(ex-x)*t,z+(ez-z)*t)
      }
    }
  }
  for(let x=step*Math.ceil(Math.min(a[0],b[0],c[0])/step);x<=Math.max(a[0],b[0],c[0]);x+=step)
    for(let z=step*Math.ceil(Math.min(a[2],b[2],c[2])/step);z<=Math.max(a[2],b[2],c[2]);z+=step)sample(x,z)
  return Math.abs(det)*.5
}

export function fitLawn(surface:SurfaceData,pages:SpatialPages){
  // Solve before WestGrade moves the ground. The rendered crossings
  // are checked separately against the final support grid.
  const s=surface.west?.survey??surface
  const corners=new Map<number,Knot>(),demands:Demand[]=[]
  let faces=0,before=-Infinity
  const empty=new Map<number,number>()
  for(const key of zhumingPages){
    const page=pages.locate({page:key,chunk:0,sourceFace:0})
    for(const {part,position,ink} of pages.blocks(page)){
      if(!(ink instanceof Uint8Array))continue
      const skin=zhumingTurf(s,key,part,position,ink,empty)
      if(!skin)continue
      for(let i=0;i<part[0];i++){
        if(ink[12*i+3]===skin.ink[12*i+3])continue
        faces++
        const p=skin.position,[,x,y,z,q]=part
        const points=[i*9,i*9+3,i*9+6].map((k):Vec=>[x+p[k]*q,y+p[k+1]*q,z+p[k+2]*q])
        const knots=points.map(([x,,z])=>{
          const id=lawnCorner(x,z)
          if(!corners.has(id))corners.set(id,{id,area:0,drop:0})
          return corners.get(id)!
        })
        const area=spanErrors(s,points,(weights,mm)=>{
          before=Math.max(before,mm)
          // Even between vertices keep the skin inside 40 mm (the R41
          // short blades vary from 24 to 82 mm). Do not lift any point.
          if(mm>40)demands.push({weights,knots,mm:mm-40})
        })
        for(const k of knots)k.area+=area/3
      }
    }
  }
  // Resolve the highest protrusions first. Spend most of the displacement
  // on vertices near the crossing and least on broad adjacent triangles.
  // All barycentric weights are nonnegative: later steps cannot undo a cut.
  for(const {knots,weights,mm} of demands.sort((a,b)=>b.mm-a.mm)){
    const dot=(v:number[])=>v.reduce((sum,x,i)=>sum+x*weights[i],0)
    const need=mm-dot(knots.map(k=>k.drop))
    if(need<=0)continue
    const direction=knots.map((k,i)=>weights[i]/Math.sqrt(Math.max(1,k.area)))
    const scale=need/dot(direction)
    knots.forEach((k,i)=>k.drop+=scale*direction[i])
  }
  const rows:number[][]=[]
  let last=0
  for(const {id,drop} of [...corners.values()].sort((a,b)=>a.id-b.id))if(drop>1e-7){
    rows.push([id-last,Math.ceil(drop)])
    last=id
  }
  return {rows,faces,corners:corners.size,before}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {meta,surface}=compileAtlas('content/campus/atlas.json','.')
  const {rows}=fitLawn(surface,new SpatialPages(meta,'.'))
  console.log(JSON.stringify(rows))
}
