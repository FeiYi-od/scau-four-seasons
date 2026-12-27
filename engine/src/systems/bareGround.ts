// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {ContactPage,SurfaceData} from '../content/surface'
import {HEIGHT,RADIUS} from '../kernel/protocol'

/** The far end of a short walk can be in a neighbouring, unloaded tile.
 * Accept only exposed terrain there. Sweep samples are at most .19 m apart:
 * widen each box by half that interval and reject even potential contact
 * with an archived wall, slab or trunk. Never load or infer a missing floor. */
export function bareGround(s:SurfaceData,active:ReadonlyMap<string,unknown>){
  const pages=new Map<ContactPage,Float32Array>(),t=s.shape.tile,r=RADIUS+.1
  return ([x,y,z]:Vec)=>{
    const id='surface.ground.'+Math.floor(x/t)+'.'+Math.floor(z/t)
    if(active.has(id))return
    const levels=s.levels(x,z)
    if(levels.length!==1||levels[0].id!==id||Math.abs(y-levels[0].y)>.235)return
    const floor=levels[0].y
    for(const d of [-r,r]){
      if(Math.abs(s.height(x+d,z)-floor)>.235||Math.abs(s.height(x,z+d)-floor)>.235)return
    }
    const pad=r+.32 // largest trunk radius
    for(let i=Math.floor((x-pad)/t);i<=Math.floor((x+pad)/t);i++){
      for(let j=Math.floor((z-pad)/t);j<=Math.floor((z+pad)/t);j++){
        const key=i*65536+j
        for(const k of s.forest.get(key)??[]){
          if(Math.abs(s.trees[k]-x)<=pad&&Math.abs(s.trees[k+2]-z)<=pad)return
        }
        for(const row of s.pages.get(key)??[]){
          let v=pages.get(row)
          if(!v)pages.set(row,v=s.triangles(row))
          for(let k=0;k<v.length;k+=9){
            if(Math.max(v[k],v[k+3],v[k+6])<x-r||Math.min(v[k],v[k+3],v[k+6])>x+r||
               Math.max(v[k+2],v[k+5],v[k+8])<z-r||Math.min(v[k+2],v[k+5],v[k+8])>z+r)continue
            if(Math.max(v[k+1],v[k+4],v[k+7])>floor&&Math.min(v[k+1],v[k+4],v[k+7])<floor+HEIGHT+.1)return
          }
        }
      }
    }
    return levels[0]
  }
}
