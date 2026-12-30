// SPDX-License-Identifier: GPL-3.0-only
// Compact crop of the rendered LOD0 grass, lane and road deck. Resolve
// contact terraces and post-drape geometry just as the browser does.
import {groundProjection} from '../../../../src/adapters/mapGroundProjection.ts'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages.ts'
export function visibleBed(atlas,s){
  const reader=new SpatialPages(atlas,'.')
  const triangles=[]
  for(const r of reader.near(-245,491,46)){
    if(r.level)continue
    const project=groundProjection(atlas,s,r.bounds)
    for(const {chunk,fragment,part,position,ink} of reader.blocks(r)){
      if(part[5]||!(ink instanceof Uint8Array))continue
      const {position:p,ink:paint}=project(chunk,fragment,part,position.slice(),ink.slice())
      const [,x,y,z,k]=part
      for(let j=0,i=0;j<p.length;j+=9,i+=12){
        const kind=paint[i+3]
        const a=x+p[j]*k,b=z+p[j+2]*k,c=x+p[j+3]*k,d=z+p[j+5]*k,e=x+p[j+6]*k,f=z+p[j+8]*k
        if(Math.max(a,c,e)<-287||Math.min(a,c,e)>-198||Math.max(b,d,f)<474||Math.min(b,d,f)>511||
           (c-a)*(f-b)-(d-b)*(e-a)>=-1e-7)continue
        const h=y+p[j+1]*k,m=y+p[j+4]*k,n=y+p[j+7]*k
        if(Math.max(h,m,n)< -7||Math.min(h,m,n)>-3)continue
        triangles.push([kind,paint[i],paint[i+1],paint[i+2],a,h,b,c,m,d,e,n,f])
      }
    }
  }
  return triangles
}
