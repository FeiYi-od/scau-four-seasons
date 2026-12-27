// SPDX-License-Identifier: MIT
// Source performances are CC BY 4.0. See src/vendor/LICENSES.txt.
import {Euler,Quaternion,Vector3} from 'three'
import {clamp,approach} from '../../kernel/math'
import {joints,readClip,sampleClip,clipSample,type Joint,type MotionClip} from '../../systems/clips'
import type {AvatarFrame} from '../avatar'
import {anatomy} from './identity'
import {soleHeight} from './ground'
import rest from '../../systems/clips/100style/low-rest.json'
import walk from '../../systems/clips/100style/low-walk.json'
import stride from '../../systems/clips/100style/low-stride.json'
import fast from '../../systems/clips/100style/low-fast.json'
import side from '../../systems/clips/100style/low-side.json'
import back from '../../systems/clips/100style/low-back.json'
import pivot from '../../systems/clips/100style/pivot.json'
import lowPivot from '../../systems/clips/100style/low-pivot.json'
import cut from '../../systems/clips/100style/cut.json'
import lowCut from '../../systems/clips/100style/low-cut.json'
import reverse from '../../systems/clips/100style/reverse.json'
import lowReverse from '../../systems/clips/100style/low-reverse.json'

export const lowIdle=readClip(rest),lowWalk=readClip(walk)
const longer=readClip(stride),quick=readClip(fast),shuffle=readClip(side),retreat=readClip(back)
const arc=readClip(cut),corner=readClip(lowCut),swap=readClip(reverse),drop=readClip(lowReverse)
const rotate=readClip(pivot),kneel=readClip(lowPivot)
const smooth=(n:number)=>{const x=clamp(n);return x*x*(3-2*x)}
const other=Object.fromEntries(joints.map(k=>[k,k.endsWith('L')?k.slice(0,-1)+'R':k.endsWith('R')?k.slice(0,-1)+'L':k])) as Record<Joint,Joint>
const rotations=()=>Object.fromEntries(joints.map(k=>[k,new Quaternion()])) as Record<Joint,Quaternion>
const torsoJoints=joints.filter(k=>!k.startsWith('thigh')&&!k.startsWith('shin')&&!k.startsWith('foot'))
const foot=()=>({weight:0,pivot:0,x:0,z:0,lift:0,pitch:0,yaw:0,pole:new Vector3(),support:0})
export type CapturedFoot=ReturnType<typeof foot>

/** Sample true 100STYLE limb tracks in the body's frame. The stride
 * clock, the contact events and the sole solver all use the same phase.
 * A pivot has no stride, so it follows actual body yaw instead. */
export class RecordedMotion {
  readonly q=rotations()
  readonly hip=new Vector3()
  readonly feet=[foot(),foot()]
  private readonly sample=clipSample()
  private readonly rot=new Quaternion()
  private readonly euler=new Euler(0,0,0,'YXZ')
  private readonly offset=new Vector3()
  private readonly upper=new Vector3()
  private readonly lower=new Vector3()
  private readonly ankle=new Vector3()
  private readonly axis=new Vector3()
  private lateral=0
  private reverse=0
  private speed=0
  private amount=0
  private direction=1
  private swept=0
  private stationary=false
  private sideSign=1
  private running=0
  private lastYaw?:number
  private readonly masks=[0,0]
  private readonly previous=rotations()
  private readonly origin=new Vector3()
  private readonly carried=rotations()
  private readonly carriedHip=new Vector3()
  private following=false
  private fade=0
  private step=-1
  private turningLow=false
  private pivot=false
  weight=0
  turnWeight=0
  lowWeight=0
  turnName=''
  constructor(private readonly sizes=anatomy){}

  private blend(clip:MotionClip,phase:number,weight:number,mirror=false){
    if(weight<=0)return
    const frame=sampleClip(clip,clamp(phase)*clip.duration,false,this.sample)
    const v=this.offset.fromArray(frame.hip)
    if(mirror)v.x=-v.x
    this.hip.lerp(v,weight)
    for(const k of joints){
      const a=this.rot.fromArray(frame.q[mirror?other[k]:k])
      if(mirror){a.y=-a.y;a.z=-a.z}
      if(weight>=1)this.q[k].copy(a)
      else this.q[k].slerp(a,weight)
    }
    for(let i=0;i<2;i++){
      const bits=frame.contact>>((mirror?1-i:i)*2)&3
      this.masks[i]+=((bits?1:0)-this.masks[i])*weight
    }
  }

  update(f:AvatarFrame,phase:number,dt:number,low:number,walk:number,free:number,reset:boolean){
    const speed=Math.hypot(f.speed,f.strafe)
    const motion=f.ground?.motion
    const yaw=f.yaw??0
    const delta=motion?.yaw??(this.lastYaw===undefined?0:Math.atan2(Math.sin(yaw-this.lastYaw),Math.cos(yaw-this.lastYaw)))
    this.lastYaw=yaw
    const rate=reset||dt<=0?0:Math.abs(delta)>.00001?delta/dt:f.turnRate??0
    const active=f.grounded&&free>.01
    const factor=active?free*(1-clamp(f.evade??0))*(1-.82*clamp(f.guard??0)):0
    const bend=smooth((low-.09)/.82)
    const turn=Math.abs(rate)
    const sign=Math.sign(rate)||this.direction
    const previous=this.direction
    const wasTurning=this.turnWeight>.025
    const step=f.pivotWeight&&f.turnPhase!==undefined?Math.floor(f.turnPhase/Math.PI):-1
    const nextStep=step!==-1&&step!==this.step
    if(reset||!active){
      this.amount=0;this.swept=0;this.stationary=false
      this.fade=0;this.step=-1
    }
    if(turn>.42&&active){
      if(!this.amount||this.direction!==sign||nextStep){
        this.swept=0;this.direction=sign
        this.stationary=speed<.18;this.step=step
      }
      if(step>=0)this.step=step
      if(speed>.52){this.stationary=false;this.step=-1}
      else if(speed<.085&&walk<.35&&!this.stationary){
        this.stationary=true;this.swept=0
      }
      this.swept+=turn*dt
    }
    this.amount=approach(this.amount,active?smooth((turn-.39)/1.94):0,dt*(turn>.55?8.7:6.8))
    this.turnWeight=smooth(this.amount)*factor
    this.lowWeight=bend*factor
    const crouched=low>.46
    const pivot=this.stationary||!!f.pivotWeight&&speed<.13
    if(!reset&&wasTurning&&this.turnWeight>0&&(this.direction!==previous||this.pivot!==pivot||
       crouched!==this.turningLow||nextStep)){
      // A reversal can arrive mid-swing. The source is mirrored, but
      // the outgoing pose and each loaded footprint stay on their side.
      for(const k of joints)this.previous[k].copy(this.q[k])
      this.origin.copy(this.hip)
      this.fade=1
    }
    this.pivot=pivot
    this.turningLow=crouched
    this.weight=Math.max(this.lowWeight,this.turnWeight)
    this.turnName=''
    for(const s of this.feet)s.weight=s.pivot=0
    if(this.weight<=0){this.fade=0;this.following=false;return}
    const follow=reset?1:1-Math.exp(-dt*17)
    const side=speed>.1?f.strafe/speed:0
    this.lateral+=(smooth((Math.abs(side)-.19)/.78)-this.lateral)*follow
    this.reverse+=(smooth((-f.speed/Math.max(speed,.12)-.03)/.59)-this.reverse)*follow
    this.speed+=(speed-this.speed)*follow
    this.running+=(smooth((speed-1.6)/.83)-this.running)*follow
    if(Math.abs(side)>.22)this.sideSign=Math.sign(side)
    if(this.lowWeight){
      this.blend(lowWalk,phase,1)
      this.blend(longer,phase,.63*smooth((this.speed-.77)/.77))
      this.blend(quick,phase,this.running)
      this.blend(retreat,phase,this.reverse)
      const left=this.sideSign<0
      this.blend(shuffle,left?(phase+.5)%1:phase,this.lateral,left)
      this.blend(lowIdle,(f.time/lowIdle.duration)%1,1-walk)
    }
    if(this.turnWeight){
      const clip=pivot?(crouched?kneel:rotate):crouched?corner:arc
      // One-shots follow the actual turn, not the wrapping stride clock.
      // Crossfade at the exit of a corner so a 90° cut cannot snap to
      // an unrelated frame of a U-turn while the feet still bear weight.
      const u=pivot?0:smooth((this.swept-1.49)/.84)
      const w=this.lowWeight?this.turnWeight/this.weight:1
      // On the last frame pivotWeight is already zero. Hold the end
      // pose through recovery instead of seeking back to swept/angle.
      const progress=pivot&&this.step>=0&&f.turnPhase!==undefined?clamp(f.turnPhase/Math.PI-this.step):undefined
      if(u<1)this.turn(clip,w*(1-u)/(1-w*u),progress)
      if(u)this.turn(crouched?drop:swap,w*u)
    }
    if(this.fade>0){
      this.fade=Math.max(0,this.fade-dt/.123)
      const keep=smooth(this.fade)
      this.hip.lerp(this.origin,keep)
      for(const k of joints)this.q[k].slerp(this.previous[k],keep)
    }
    this.solve(phase,walk,low)
    // A fast cut can skip several source frames in a single tick.
    // Keep the sampled foot anchors and let the upper body follow.
    const movingTurn=this.turnWeight>0&&!pivot&&low<.02
    if(movingTurn){
      const keep=this.following&&!reset?Math.exp(-dt*16):0
      this.hip.lerp(this.carriedHip,keep)
      this.carriedHip.copy(this.hip)
      for(const k of torsoJoints){
        this.q[k].slerp(this.carried[k],keep)
        this.carried[k].copy(this.q[k])
      }
    }
    this.following=movingTurn
  }

  private turn(clip:MotionClip,weight:number,progress?:number){
    const angle=clip.frames.at(-1)!.yaw-clip.frames[0].yaw
    this.turnName=clip.source.name
    this.blend(clip,progress??this.swept/Math.abs(angle),weight,Math.sign(angle)!==this.direction)
  }

  private solve(phase:number,walk:number,low:number){
    const s=this.sizes,hip=this.hip
    const weight=this.weight*walk
    for(let i=0;i<2;i++){
      const key=i?'R':'L',sign=i?1:-1,foot=this.feet[i]
      const q=this.q
      const offset=this.offset.set(sign*.089,0,0).applyQuaternion(q.hip)
      const u=this.upper.set(0,-s.thigh,0).applyQuaternion(q[`thigh${key}`])
      const v=this.lower.set(0,-s.shin,0).applyQuaternion(q[`shin${key}`])
      const ankle=this.ankle.copy(u).add(v).add(offset).add(hip)
      const a=this.euler.setFromQuaternion(q[`foot${key}`],'YXZ')
      const pitch=clamp(a.x,-1.18,.42)
      const axis=this.axis.copy(u).add(v).normalize()
      // The pole is the recorded knee projected off the hip-ankle line.
      // It preserves the captured bend after adapting to a step or slope.
      foot.pole.copy(u).addScaledVector(axis,-axis.dot(u))
      // A nearly straight source leg has no stable pole. Bound its
      // lateral deviation in the shoe frame, never across the other knee.
      const bend=smooth(foot.pole.length()/.068)
      const outward=sign*foot.pole.normalize().x
      const plane=clamp(.13+(outward-.13)*bend,.091-.052*low,.36+.08*low)
      foot.pole.set(sign*plane,clamp(foot.pole.y*bend,-.4,.4),-1).normalize()
      const cycle=(phase+i*.5)%1
      const support=this.masks[i]
      const clearance=Math.max(0,ankle.y-soleHeight(s.ankle,pitch)-.003)
      // The source toes are shorter than the model's shoes. Refit the
      // heel and toe to the sole, leaving the actual recovery arc intact.
      const release=smooth((cycle-.5)/.1)*smooth((1-cycle)/.104)
      foot.pivot=this.pivot?this.turnWeight*(1-walk):0
      foot.lift=foot.pivot?clearance:release*clearance*(1-.86*support)
      foot.support=support
      foot.pitch=pitch
      foot.yaw=clamp(a.y,-.55,.55)
      foot.x=sign*clamp(sign*ankle.x+.033*low,.061,.354)
      foot.z=clamp(ankle.z+.063*low,-.37,.365)
      foot.weight=weight
    }
  }
}
