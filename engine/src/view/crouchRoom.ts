// SPDX-License-Identifier: MIT
import type {Physics} from '../kernel/physics'
import {HZ,type Actor} from '../kernel/protocol'
import type {Vec} from '../content/schema'
import {approach,clamp,forward,right,wave} from '../kernel/math'
import {actorHeight,crouchDepth} from '../systems/stance'
import {crouchLift,strideLift} from './avatar/crouch'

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
  private stridePhase=0
  private mobile=false
  private tall=false
  strideRoom=0
  room=1
  lift=0

  sample(p:Pick<Physics,'box'>,a:Actor,yaw:number,tick:number,epoch:number,mobile=false){
    const depth=crouchDepth(a)
    if(!depth||a.riding||a.seated||a.water?.swimming){
      this.time=-Infinity
      this.lift=0
      this.strideRoom=0
      return this.room=1
    }
    const [x,y,z]=a.p,dx=x-this.position[0],dz=z-this.position[2],h=y+actorHeight(a)
    const elapsed=(tick-this.time)/HZ
    const reset=epoch!==this.epoch||elapsed<0||elapsed>.27||dx*dx+dz*dz>.36
    this.time=tick
    if(reset||mobile!==this.mobile||tick-this.sampled>=HZ*.12||dx*dx+dz*dz>.05**2||Math.abs(h-this.level)>.014||
       Math.abs(wave(yaw-this.yaw))>.1){
      this.mobile=mobile
      this.position=[x,y,z];this.yaw=yaw;this.level=h;this.epoch=epoch;this.sampled=tick
      const f=forward(yaw),r=right(yaw),ignore=['player',a.held??'',a.device?.offhand?.id??'']
      // The bent neck puts the crown in front of the standing capsule.
      // Cover the raised slice plus a short runway along the actual motion,
      // including strafing and reverse. Only test the inner box when needed.
      const ahead=clamp((f[0]*a.v[0]+f[2]*a.v[2])*.16,-.32,.32)
      const across=clamp((r[0]*a.v[0]+r[2]*a.v[2])*.16,-.32,.32)
      const blocked=(u:number,v:number,rise=crouchLift)=>{
        const at:Vec=[x+f[0]*(.21+u/2)+r[0]*v/2,h+rise*depth/2,z+f[2]*(.21+u/2)+r[2]*v/2]
        const size:Vec=[.45+Math.abs(v),rise*depth+.06,.66+Math.abs(u)]
        const hit=p.box(at,size,ignore,yaw)
        if(!hit)return false
        // A wall or a parked vehicle alongside the player can overlap
        // the look-ahead box at BOTH head and shoulder height. Bending
        // lower cannot clear that face. Keep any separate overhead beam
        // and the area directly over the capsule in the query.
        if(p.box([at[0],h-.25,at[2]],size,ignore,yaw)!==hit)return true
        return !!(p.box([x,at[1],z],[.32,size[1],.32],ignore,yaw)||
          p.box(at,size,[...ignore,hit],yaw))
      }
      // One query outdoors. If the full stride cannot fit, distinguish
      // an ordinary low walk from a fully compressed tunnel pose.
      this.tall=mobile&&!blocked(ahead,across,crouchLift+strideLift)
      this.open=this.tall||!blocked(ahead,across)
      if(reset)this.phase=this.open?1:0
      else if(!this.open&&this.phase>0&&(!ahead&&!across||blocked(0,0)))this.phase=0
      if(reset)this.stridePhase=this.tall?1:0
      else if(!this.tall&&this.stridePhase>0&&(!mobile||!ahead&&!across||blocked(0,0,crouchLift+strideLift)))this.stridePhase=0
    }
    if(!reset)this.phase=approach(this.phase,this.open?1:0,elapsed/(this.open?.18:.105))
    if(!reset)this.stridePhase=approach(this.stridePhase,this.tall?1:0,elapsed/(this.tall?.21:.11))
    this.strideRoom=this.stridePhase*this.stridePhase*(3-2*this.stridePhase)
    this.room=this.phase*this.phase*(3-2*this.phase)
    this.lift=crouchLift*depth*this.room
    return this.room
  }
}
