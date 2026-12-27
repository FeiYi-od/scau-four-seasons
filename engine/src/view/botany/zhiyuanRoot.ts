// SPDX-License-Identifier: MIT
import type {Matrix4} from 'three'
import type {SurfaceData} from '../../content/surface'

// The eastern flare of this banyan reaches a wet cell, although its centre
// rests on dry soil. Only use the inset on the fitted bank which owns the
// measured root. Keep cut-outs, raised beds and every other tree unchanged.
export function zhiyuanRoot(s:SurfaceData,i:number,matrix:Matrix4,loop:number[],
    open:(x:number,z:number)=>boolean){
  if(i!==14952*6)return 0
  const ring=s.layers?.relief?.fan?.('48a86ba74b82e287',7)
  if(!ring||ring[2]!==11740||ring[3]!==415)return 0
  const patch=ring[7].find(([id])=>id===285)?.[2]
  // WSP frame [852,-9,411], 2 mm. Require the actual tree-seat vertex.
  if(!patch?.some((v,j)=>j%3===0&&v===-15150&&patch[j+1]===1035&&patch[j+2]===6950))return 0
  const e=matrix.elements,x=e[12],y=e[13],z=e[14]
  if(x!==Math.fround(821.7)||y!==Math.fround(-6.93)||z!==Math.fround(424.9)||
     s.trees[i+3]!==Math.fround(7.97)||s.trees[i+4]!==Math.fround(16.64)||s.trees[i+5]!==1)return 0

  // A missing floor is a separate condition. A retreat is warranted
  // only for the wet side of this bank, never over a cut or map edge.
  const {shape:{x:x0,z:z0,step},cols}=s
  let wet=false
  for(let j=0;j<loop.length;j+=3){
    const a=loop[j],c=loop[j+2],u=x+e[0]*a+e[8]*c,v=z+e[2]*a+e[10]*c
    if(!s.inBounds(u,v)||s.omitted(Math.floor((v-z0)/step)*(cols-1)+Math.floor((u-x0)/step)))return 0
    wet||=s.isWet(u,v)
  }
  if(!wet)return 0

  // Match gust() in materials.ts. Retract along the original rays until
  // both near and middle loops lie entirely in dry soil, with the normal
  // 4 cm overlap. bankRoots stores the result once in its instance cache.
  const buried=(code:number)=>{
    const depth=code/255,t=Math.min(1,depth/.62)
    const scale=1-.61*t*t*(3-2*t)
    for(let j=0;j<loop.length;j+=3){
      const a=loop[j]*scale,b=loop[j+1],c=loop[j+2]*scale
      const u=x+e[0]*a+e[8]*c,v=z+e[2]*a+e[10]*c
      if(open(u,v)||y+e[5]*b-1.125*depth>s.height(u,v)-.04)return false
    }
    return true
  }
  let lo=0,hi=254
  if(!buried(hi))return 0
  while(hi-lo>1){
    const mid=(hi+lo)>>1
    if(buried(mid))hi=mid
    else lo=mid
  }
  return hi
}
