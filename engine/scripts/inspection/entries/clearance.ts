// SPDX-License-Identifier: MIT
// Clip the contact terrain under *real* replacement stair treads. Use the
// projected triangles of the assembled map, not a doorway name or a route.
import type {SurfaceData} from '../../../src/content/surface'
import {divisions} from '../../../src/content/roadRefinement'

export function flightCeilings(s:SurfaceData){
  const ceilings=new Map<number,number>()
  const step=s.shape.step/divisions,pitch=(s.cols-1)*divisions+1
  const {x:x0,z:z0}=s.shape
  if(!s.layers?.cuts?.renewal)return ceilings
  const spread=.47/step
  for(const p of new Set([...s.pages.values()].flat())){
    if(!p.support||!p.kind.startsWith('ascent-r78-')||p.kind.endsWith('base')||p.kind.endsWith('shared'))continue
    const v=s.triangles(p)
    for(let k=0;k<v.length;k+=9){
      const x=[0,3,6].map(i=>(v[k+i]-x0)/step),z=[2,5,8].map(i=>(v[k+i]-z0)/step)
      const y=[1,4,7].map(i=>v[k+i])
      const ax=x[1]-x[0],az=z[1]-z[0],bx=x[2]-x[0],bz=z[2]-z[0],det=ax*bz-bx*az
      if(Math.abs(det)<.00001)continue
      const r=Math.ceil(Math.min(...x)-spread),t=Math.floor(Math.max(...x)+spread)
      const u=Math.ceil(Math.min(...z)-spread),b=Math.floor(Math.max(...z)+spread)
      for(let i=r;i<=t;i++)for(let j=u;j<=b;j++){
        const l=((i-x[0])*bz-(j-z[0])*bx)/det,m=((j-z[0])*ax-(i-x[0])*az)/det
        let h=y[0]+l*(y[1]-y[0])+m*(y[2]-y[0]),dist=0
        if(l<0||m<0||l+m>1){
          dist=Infinity
          for(let a=0;a<3;a++){
            const q=(a+1)%3,dx=x[q]-x[a],dz=z[q]-z[a]
            const f=Math.max(0,Math.min(1,((i-x[a])*dx+(j-z[a])*dz)/(dx*dx+dz*dz)))
            const d=Math.hypot(i-x[a]-dx*f,j-z[a]-dz*f)
            if(d<dist){dist=d;h=y[a]+f*(y[q]-y[a])}
          }
          if(dist>spread)continue
        }
        // A separate lower floor is not ground. Preserve the elevation of
        // unrelated streets, bridges and higher terraces in the same column.
        const base=s.height(x0+step*i,z0+step*j)
        if(base<h-.03||base>h+.85)continue
        const id=i+j*pitch
        const ceiling=Math.floor((h-.026+.05*Math.max(0,dist-.52))*100)
        if(ceiling<Math.round(base*100))ceilings.set(id,Math.min(ceiling,ceilings.get(id)??Infinity))
      }
    }
  }
  return ceilings
}
