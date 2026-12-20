// SPDX-License-Identifier: MIT
import type {PerspectiveCamera} from 'three'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {clamp,delta,dist,forward,vadd,wave} from '../kernel/math'

/** A camera-only tracking rig. Heading follows the subject, never the
 * other way round. Keep the native follow lens under trees / in tunnels. */
export class TravelShot{
  private yaw=0
  private time=0
  private reach=0
  private subject=''
  reset(){this.subject='';this.reach=this.time=0}
  frame(w:World,cam:PerspectiveCamera,pivot:Vec,heading:number,id:string,scale:number,speed:number,
        skip:string[],dt:number,reduced:boolean){
    if(this.subject!==id){
      this.reset();this.subject=id;this.yaw=heading
    }
    const step=clamp(dt,0,.1)
    this.time+=step
    this.yaw+=wave(heading-this.yaw)*(1-Math.exp(-step*4.4))
    const travel=reduced?0:this.time
    const arc=.69*Math.cos(travel*.245)
    const far=clamp(speed/9)
    const view=scale*(cam.aspect<1?1.18:1)
    const radius=(6.45+1.85*far+.65*Math.sin(.31*travel))*view
    const arm=forward(this.yaw+arc,-.238-.145*Math.sin(.29*travel))
    const focus=vadd(pivot,forward(heading),.69*far)
    const goal=vadd(pivot,arm,-radius)
    const hit=w.physics.castCamera(pivot,goal,.23,skip,true)
    const ceiling=w.physics.stream?.data.cover?.cast(pivot,goal)
    const limit=Math.min(radius,hit?hit.distance-.08:radius,ceiling?ceiling.distance-.3:radius)
    // Pull in immediately at obstructions. Damp only the recovery.
    this.reach=Math.max(0,Math.min(limit,this.reach?this.reach+(radius-this.reach)*(1-Math.exp(-step*3)):radius))
    if(this.reach<2.55*scale)return false
    const ordinary=cam.position.toArray() as Vec
    const to=vadd(pivot,arm,-this.reach)
    const blend=reduced?1:clamp(this.time/.68)
    const eye=vadd(ordinary,delta(to,ordinary),blend*blend*(3-2*blend))
    if(blend<1){
      const block=w.physics.castCamera(pivot,eye,.22,skip,true)
      if(block&&block.distance<dist(pivot,eye))return false
    }
    cam.position.fromArray(eye)
    cam.lookAt(...focus)
    cam.fov+=(Math.min(63,43+(cam.aspect<1?11:0)+4*far+5*(radius-this.reach)/radius)-cam.fov)*blend
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    return true
  }
}
