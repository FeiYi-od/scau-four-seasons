// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import {G,RADIUS} from '../kernel/protocol'
import {clamp,dist,vadd} from '../kernel/math'

/** Estimate the time left for the feet and shoulders to unfold. Sweeping
 * the same lower hemisphere as the walker catches an eave under one heel.
 * A wall beside that hemisphere is not a landing. No body or tile writes. */
export function landingBrace(p:Pick<Physics,'cast'>,foot:Vec,v:Vec){
  if(v[1]>=-1.2)return 0
  const r=RADIUS-.009,look=.337
  const start=vadd(foot,[0,RADIUS+.018,0])
  const end=vadd(start,v,look)
  end[1]-=.5*G*look**2
  const w:Vec=[0,0,0],skip=['player']
  const trace=(to:Vec)=>{
    const h=p.cast(start,to,r,skip,true,w)
    if(!h)return 0
    const u=clamp(h.distance/dist(start,to))
    // A lip can support a fraction of the shoe. A vertical facade
    // touching its flank has little or no component below the centre.
    const below=start[1]+u*(to[1]-start[1])-w[1]
    return below>r*.34?Math.sqrt(1-u):0
  }
  const incoming=trace(end)
  if(incoming||Math.hypot(v[0],v[2])<.2)return incoming
  // After a glancing hit the body may keep only its downward component.
  // Reject a shelf already being left behind at running speed.
  const vertical=trace([start[0],end[1],start[2]])
  return vertical*(1-clamp((Math.hypot(v[0],v[2])-1.6)/3.8)*(1-vertical))
}
