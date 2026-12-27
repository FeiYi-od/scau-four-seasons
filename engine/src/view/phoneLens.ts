// SPDX-License-Identifier: MIT
import {Matrix4,Quaternion,Vector3} from 'three'
import type {Vec,Quat} from '../content/schema'
import type {World} from '../kernel/world'
import {forward,right,vadd,clamp,dist,wave} from '../kernel/math'
import type {OpticalFrame} from '../systems/handheld'

import {sensorAim,type PhoneLens} from '../systems/phoneAim'
export type {PhoneLens} from '../systems/phoneAim'
const up=new Vector3(0,1,0)

/** The sensor is independent of the gameplay boom. A wall behind the
 * player can force first person but must not move a rear-facing sensor. */
export function phoneFrame(w:World,lens:PhoneLens,head:Vec,bodyYaw:number,aspect:number,sensor?:Vec):OpticalFrame{
  const a=w.actor,aimAt=sensorAim(lens,a),zoom=lens.zoom,self=lens.side==='selfie'
  let p:Vec,target:Vec,cone:number
  if(self){
    // The lens follows the shoulder rather than circling behind the head.
    // Allow a high angle and a modest tilt without losing the eye line.
    const yaw=bodyYaw+clamp(wave(aimAt.yaw-bodyYaw),-.78,.78)
    const angle=clamp(-aimAt.pitch*.54+.035,-.3,.55)
    const seated=a.riding&&w.defs.get(a.riding)?.ride?.cabin
    const reach=seated?.5:.8
    const eye=vadd(head,[0,.046,0])
    const goal=sensor??vadd(vadd(eye,forward(yaw,angle),reach),right(yaw),.108)
    const skip=['player',a.held??'',a.device?.offhand?.id??'',a.riding??'',a.seated?.host??'']
    const hit=w.physics.castCamera(eye,goal,.064,skip,true)
    const pane=w.physics.stream?.data.cover?.cast(eye,goal)
    const length=Math.max(.001,dist(eye,goal))
    const room=Math.min(length,hit?hit.distance-.035:length,pane?pane.distance-.08:length)
    const scale=clamp(room/length,.41,1)
    p=eye.map((x,i)=>x+(goal[i]-x)*scale) as Vec
    const centre=aspect<.82?.195:.083
    target=vadd(vadd(eye,[0,-centre/zoom,0]),right(yaw),.035/zoom)
    cone=(aspect<.82?.62:.435)/(scale*(seated?.62:1))
    if(sensor)cone=clamp(cone*.706/length,.51,1.29)
  }else{
    p=w.eye
    target=vadd(p,forward(aimAt.yaw,aimAt.pitch))
    cone=clamp(.72/Math.min(aspect,1.21),.55,.9)
  }
  const aim=new Matrix4().lookAt(new Vector3(...p),new Vector3(...target),up)
  const q=new Quaternion().setFromRotationMatrix(aim).toArray() as Quat
  return {p,q,fov:Math.atan(cone/zoom)*360/Math.PI,zoom}
}
