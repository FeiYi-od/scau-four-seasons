// SPDX-License-Identifier: MIT
import type {BufferAttribute,Mesh} from 'three'
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'

// Some suspended signs have two opaque faces but no collision body. For
// the chase lens keep only broad vertical panels with a horizontal edge.
// Region chunks have one uniform scale and baked, unindexed triangles.
function panels(p:BufferAttribute,scale:number){
  const a=p.array,out:number[]=[]
  for(let j=0;j<a.length;j+=9){
    const bottom=Math.min(a[j+1],a[j+4],a[j+7])
    const height=(Math.max(a[j+1],a[j+4],a[j+7])-bottom)*scale
    if(height<.12||height>1.36)continue
    for(let k=0;k<3;k++){
      const i=j+3*k,b=j+3*((k+1)%3),c=j+3*((k+2)%3)
      if(Math.abs(a[i+1]-a[b+1])*scale>.008)continue
      const dx=(a[b]-a[i])*scale,dz=(a[b+2]-a[i+2])*scale,w=dx*dx+dz*dz
      if(w<.096||w>144)continue
      const cross=scale*((a[c]-a[i])*dz-(a[c+2]-a[i+2])*dx)
      if(cross*cross>w*.0004)continue
      out.push(a[i]*scale,a[i+2]*scale,dx,dz,bottom*scale,height,1/Math.sqrt(w))
      break
    }
  }
  return new Float32Array(out)
}

export class Lintels{
  private nearby:Mesh[]=[]
  private cache=new WeakMap<BufferAttribute,{version:number;edges:Float32Array}>()
  reset(){this.nearby.length=0}
  include(mesh:Mesh){this.nearby.push(mesh)}
  lower(pivot:Vec,goal:Vec){
    const dx=goal[0]-pivot[0],dz=goal[2]-pivot[2],rise=goal[1]-pivot[1]
    if(rise<.46||!this.nearby.length)return 0
    const length=Math.hypot(dx,dz)
    if(length<1.5)return 0
    let drop=0
    for(const mesh of this.nearby){
      const attr=mesh.geometry.getAttribute('position') as BufferAttribute
      let entry=this.cache.get(attr)
      if(!entry||entry.version!==attr.version){
        entry={version:attr.version,edges:panels(attr,mesh.scale.x)}
        this.cache.set(attr,entry)
      }
      const e=entry.edges,o=mesh.position
      for(let i=0;i<e.length;i+=7){
        const bottom=e[i+4]+o.y-pivot[1]
        if(bottom<.46||bottom>rise+.38)continue
        const u=e[i+2],v=e[i+3],det=dx*v-dz*u
        if(Math.abs(det)*e[i+6]<length*.25)continue
        const x=e[i]+o.x-pivot[0],z=e[i+1]+o.z-pivot[2]
        const t=(x*v-z*u)/det,gap=length*(1-t)
        if(t<=0||gap<-.9||rise*t>bottom+e[i+5]+.4)continue
        const side=(x*dz-z*dx)/det
        // Keep the near plane below the lip, including its raised trim.
        // Taper just beyond each end and as the boom clears the opening.
        const fade=clamp((gap+.9)/.65)*clamp((.38-Math.max(-side,side-1)/e[i+6])/.24)
        drop=Math.max(drop,fade*Math.min(.95,rise-(bottom-.29)/t))
      }
    }
    return drop
  }
}
