// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import {clamp} from '../../kernel/math'
import {soleHeight,type FootSurface} from './ground'
import type {StrideTarget} from './measuredStride'

const shoe=()=>({foot:new Vector3(),pitch:0,yaw:0,free:0,bend:0})
const sample=()=>({hip:new Vector3(),shoes:[shoe(),shoe()]})

/** Keep the stance, toe roll and knee target at the same instant during
 * changes of direction. Filter in the body frame, before terrain queries.
 * Interpolate clearance above the sole rather than its absolute height. */
export class StrideFilter{
  private history=[sample(),sample()]
  private live=false
  private travel=0
  apply(weight:number,dt:number,reset:boolean,h:number,hip:Vector3,feet:Vector3[],pitch:number[],
    yaw:number[],motion:StrideTarget[],speed:number,delta?:FootSurface['motion']){
    const alpha=reset||!this.live||dt>.08||!weight?1:1-Math.exp(-dt*(50+Math.max(0,speed-1.46)*7))
    this.live=weight>0
    for(let i=0;i<2;i++)feet[i].y-=soleHeight(h,pitch[i])
    const start=this.history[0],end=this.history[1]
    if(delta&&alpha<1&&dt>0){
      // Rebase the preceding samples to the new heading. In a turn
      // a stationary sole changes position in the actor frame.
      const t=clamp((3.06-this.travel)/1.42)
      const c=Math.cos(delta.yaw*t),s=Math.sin(delta.yaw*t)
      for(const state of this.history)for(const shoe of state.shoes){
        const v=shoe.foot,x=v.x
        v.x=x*c-v.z*s-t*delta.x
        v.z=v.z*c+x*s-t*delta.z
        shoe.yaw-=delta.yaw*t*.43
      }
    }
    this.travel+=(speed-this.travel)*(alpha===1?1:1-Math.exp(-dt*8))
    start.hip.lerp(hip,alpha)
    end.hip.lerp(start.hip,alpha)
    hip.lerp(end.hip,weight)
    for(let i=0;i<2;i++){
      const a=start.shoes[i],b=end.shoes[i],src=motion[i]
      a.foot.lerp(feet[i],alpha)
      a.pitch+=(pitch[i]-a.pitch)*alpha
      a.yaw+=(yaw[i]-a.yaw)*alpha
      a.free+=(src.free-a.free)*alpha
      a.bend+=(src.bend-a.bend)*alpha
      b.foot.lerp(a.foot,alpha)
      b.pitch+=(a.pitch-b.pitch)*alpha
      b.yaw+=(a.yaw-b.yaw)*alpha
      b.free+=(a.free-b.free)*alpha
      b.bend+=(a.bend-b.bend)*alpha
      feet[i].lerp(b.foot,weight)
      pitch[i]+=(b.pitch-pitch[i])*weight
      yaw[i]+=(b.yaw-yaw[i])*weight
      src.free+=(b.free-src.free)*weight
      src.bend+=(b.bend-src.bend)*weight
    }
    // A low-pass mix of two consecutive single supports can leave
    // both feet suspended. Only a running clip may retain that flight.
    const share=Math.max(0,Math.min(feet[0].y,feet[1].y))*clamp((2.33-speed)/.79)*weight
    for(let i=0;i<2;i++){
      const flight=motion[i].free*motion[i].weight*clamp((feet[i].y-share)/.008)
      // Round the corner where the 57 mm heel and 216 mm toe meet.
      // Their hard maximum would snap a swinging ankle at pitch zero.
      const slope=.273*Math.sin(pitch[i])
      const pad=.5*(Math.hypot(slope,.031)-Math.abs(slope))*clamp((3.85-speed)/1.18)
      feet[i].y+=soleHeight(h,pitch[i])-share+pad*flight
    }
  }
}
