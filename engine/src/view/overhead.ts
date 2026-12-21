// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'

/** A hanging prop reserves space for the lens without blocking the actor.
 * A flat underside tapers outward on each axis, so the boom starts to dip
 * before the near plane reaches the edge. All distances are in metres. */
export type Overhead={
  x:number;z:number;width:number;depth:number;bottom:number
}

export function overheadLimit(pivot:Vec,eye:Vec,box:Overhead,padding=.34,slope=.48){
  const plane=box.bottom-padding
  const room=Math.max(0,plane-pivot[1])
  const w=box.width/2+padding,d=box.depth/2+padding
  const x=eye[0]-box.x,z=eye[2]-box.z
  const u=pivot[0]-box.x,v=pivot[2]-box.z
  // At fraction t along the arm the clearance must hold in both axes
  // at the SAME point. With r=(1-t)/t the permitted lens rise is the
  // maximum of five lines in r. Its minimum is at the eye or where a
  // descending edge meets a non-descending one. Independent axis minima
  // can snap to a distant sign when the pivot rises above its underside.
  const at=[0,slope*(x-w),slope*(-x-w),slope*(z-d),slope*(-z-d)]
  const rate=[room,room+slope*(u-w),room+slope*(-u-w),room+slope*(v-d),room+slope*(-v-d)]
  let bound=Math.max(...at)
  if(!bound)return plane
  for(let i=1;i<5;i++){
    if(rate[i]>=0)continue
    for(let j=0;j<5;j++){
      if(rate[j]<0||at[i]<=at[j])continue
      const r=(at[i]-at[j])/(rate[j]-rate[i])
      const gap=Math.max(0,Math.abs(x+r*u)-w*(1+r),Math.abs(z+r*v)-d*(1+r))
      bound=Math.min(bound,slope*gap+room*r)
    }
  }
  return plane+bound
}
