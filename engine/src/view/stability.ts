// SPDX-License-Identifier: MIT
import * as T from 'three'

/** Track the local light basis between frames, including a moving sun at
 * zenith. A camera translation moves the projection only by whole shadow
 * texels. Sun rotation pivots here, not around a distant map origin. */
export class ShadowGrid{
  private delta=new T.Vector3()
  private across=new T.Vector3()
  follow(sun:T.DirectionalLight,eye:T.Vector3,direction:T.Vector3){
    const target=sun.target.position,{camera:c,mapSize}=sun.shadow
    const dx=(c.right-c.left)/c.zoom/mapSize.x,dy=(c.top-c.bottom)/c.zoom/mapSize.y
    const u=this.across.crossVectors(c.up,direction)
    if(u.lengthSq()<1e-8){
      // First frame directly overhead or a large jump in the clock.
      u.set(0,0,1)
      if(Math.abs(direction.z)>.9)u.set(1,0,0)
      u.cross(direction)
    }
    u.normalize()
    const v=c.up.crossVectors(direction,u).normalize()
    const delta=this.delta.subVectors(eye,target)
    target.addScaledVector(u,Math.round(delta.dot(u)/dx)*dx)
      .addScaledVector(v,Math.round(delta.dot(v)/dy)*dy)
      .addScaledVector(direction,delta.dot(direction))
    sun.position.copy(target).addScaledVector(direction,65)
  }
}

/** The entering radius is inside the leaving radius. Offset a row's
 * transitions by its stable specimen seed to avoid changing every crown
 * and every shadow caster along a boulevard simultaneously. */
export function treeBand(d2:number,seed:number,compact:boolean,previous:number){
  const near=(compact?19:31)+seed*1.8+(previous===0?2.1:0)
  if(d2<=near*near)return 0
  const middle=(compact?58:86)*(1+(seed-.5)*.086)+(previous===1?4.6:0)
  return d2<=middle*middle?1:2
}

/** Residency has its own, wider hold band (nine metres). Alter only draw
 * priority here, never the memory cap or culling of a new field of view. */
export function drawPriority(d:number,level:number,range:number,shown:boolean){
  if(d>range+(shown?(level===0?6:level===1?4:2):0))return Infinity
  return d+4*level-(shown?2:0)
}
