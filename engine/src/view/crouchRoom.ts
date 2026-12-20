// SPDX-License-Identifier: MIT
import type {Physics} from '../kernel/physics'
import {HZ,type Actor} from '../kernel/protocol'
import type {Vec} from '../content/schema'
import {approach,clamp,forward,right,wave} from '../kernel/math'
import {actorHeight,crouchDepth} from '../systems/stance'
import {crouchLift} from './avatar/crouch'

/** Extra room available to the animated head. The controller and held
 * items still use the authored low pose, including through saved tunnels. */
export class CrouchRoom{
  private sampled=-Infinity
  private time=-Infinity
  private epoch=-1
  private position:Vec=[0,0,0]
  private yaw=0
  private level=0
  private open=true
  private phase=1
  room=1
  lift=0

  sample(p:Pick<Physics,'box'>,a:Actor,yaw:number,tick:number,epoch:number){
    const depth=crouchDepth(a)
    if(!depth||a.riding||a.seated||a.water?.swimming){
      this.time=-Infinity
      this.lift=0
      return this.room=1
    }
    const [x,y,z]=a.p,dx=x-this.position[0],dz=z-this.position[2],h=y+actorHeight(a)
    const elapsed=(tick-this.time)/HZ
    const reset=epoch!==this.epoch||elapsed<0||elapsed>.27||dx*dx+dz*dz>.36
    this.time=tick
    if(reset||tick-this.sampled>=HZ*.12||dx*dx+dz*dz>.05**2||Math.abs(h-this.level)>.014||
       Math.abs(wave(yaw-this.yaw))>.1){
      this.position=[x,y,z];this.yaw=yaw;this.level=h;this.epoch=epoch;this.sampled=tick
      const f=forward(yaw),r=right(yaw),ignore=['player',a.held??'',a.device?.offhand?.id??'']
      // The bent neck puts the crown in front of the standing capsule.
      // Cover the raised slice plus a short runway along the actual motion,
      // including strafing and reverse. Only test the inner box when needed.
      const ahead=clamp((f[0]*a.v[0]+f[2]*a.v[2])*.16,-.32,.32)
      const across=clamp((r[0]*a.v[0]+r[2]*a.v[2])*.16,-.32,.32)
      const blocked=(u:number,v:number)=>p.box(
        [x+f[0]*(.21+u/2)+r[0]*v/2,h+crouchLift*depth/2,z+f[2]*(.21+u/2)+r[2]*v/2],
        [.45+Math.abs(v),crouchLift*depth+.06,.66+Math.abs(u)],ignore,yaw)
      this.open=!blocked(ahead,across)
      if(reset)this.phase=this.open?1:0
      else if(!this.open&&this.phase>0&&(!ahead&&!across||blocked(0,0)))this.phase=0
    }
    if(!reset)this.phase=approach(this.phase,this.open?1:0,elapsed/(this.open?.18:.105))
    this.room=this.phase*this.phase*(3-2*this.phase)
    this.lift=crouchLift*depth*this.room
    return this.room
  }
}
