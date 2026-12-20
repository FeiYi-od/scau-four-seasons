// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {Vec} from '../content/schema'
import {wave} from '../kernel/math'
import type {AvatarFrame} from './avatar'
import {Gait} from './avatar/gait'
import {StridePose} from './avatar/stridePose'

/** Sample the displacement the world actually allowed, even during a
 * sidestep. Both actors with routes and actors waiting at a location use
 * the player's gait. No velocity, motion phase or leg history is shared. */
export class Pedestrian {
  gait=new Gait()
  stride=new StridePose()
  private motion={x:0,z:0,yaw:0,reset:true}
  private frame:AvatarFrame={time:0,dt:0,action:'free',speed:0,strafe:0,grounded:true,vertical:0,
    charge:0,release:0,steer:0,pitch:0,carry:null,ride:null,held:null,
    ground:{motion:this.motion,rise:0,height:()=>0}}
  private prev=new Vector3()
  private heading?:number
  sample(p:Readonly<Vec>,v:Readonly<Vec>,yaw:number,width:number,time:number,dt:number,reset:boolean,
    low=0,pitch=0,carry=false,contact?:number){
    if(reset&&this.heading!==undefined){this.gait=new Gait();this.stride=new StridePose()}
    const {frame,motion,prev}=this,c=Math.cos(yaw),s=Math.sin(yaw)
    const dx=(p[0]-prev.x)/width,dz=(p[2]-prev.z)/width
    motion.x=c*dx-s*dz;motion.z=s*dx+c*dz;motion.yaw=wave(yaw-(this.heading??0))
    motion.reset=reset||Math.hypot(dx,dz)>.68||Math.abs(motion.yaw)>.72
    prev.fromArray(p);this.heading=yaw
    frame.stridePhase=contact
    frame.action=carry?'carry':'free'
    frame.time=time;frame.dt=dt;frame.yaw=yaw;frame.crouch=low;frame.pitch=pitch
    frame.strafe=(c*v[0]-s*v[2])/width
    frame.speed=(-s*v[0]-c*v[2])/width
    this.gait.advance(frame,dt,true,yaw)
    this.stride.advance(this.gait,low,true,dt,reset)
    return this
  }
}
