// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../content/surface'

/** Apply an authored correction to every copy of the same mesh vertex,
 * including copies split across LOD pages. Coordinates are local Int16.
 * Preserve upper floors, railings and the rest of the surveyed model. */
export function alignJoints(joins:SurfaceData['shape']['joins'],p:Int16Array,
  x:number,y:number,z:number,step:number){
  if(!joins)return
  for(const [u,h,v,cap] of joins){
    const a=Math.round((u-x)/step),b=Math.round((h-y)/step),c=Math.round((v-z)/step),d=Math.round((cap-y)/step)
    if(Math.max(Math.abs(a),Math.abs(b),Math.abs(c),Math.abs(d))>32767)continue
    for(let k=0;k<p.length;k+=3){
      if(p[k]===a&&p[k+1]===b&&p[k+2]===c)p[k+1]=d
    }
  }
}
