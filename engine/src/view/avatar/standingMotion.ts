// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import {clamp} from '../../kernel/math'
import {joints,clipSample,readClip,sampleClip,type Joint,type MotionClip} from '../../systems/clips'
import {anatomy} from './identity'
import {soleHeight} from './ground'
import type {MotionSkeleton} from './motionSkeleton'
import type {AvatarFrame} from '../avatar'
import type {CapturedFoot} from './recordedMotion'
import idle from '../../systems/clips/performance/rest.json'
import walk from '../../systems/clips/performance/walk.json'
import jog from '../../systems/clips/performance/jog.json'
import run from '../../systems/clips/performance/run.json'
import side from '../../systems/clips/performance/side.json'
import back from '../../systems/clips/performance/backstep.json'
import guard from '../../systems/clips/performance/guard.json'
import start from '../../systems/clips/performance/walk-start.json'
import stop from '../../systems/clips/performance/walk-stop.json'
import launch from '../../systems/clips/performance/run-start.json'
import brake from '../../systems/clips/performance/run-stop.json'
import accelerate from '../../systems/clips/performance/accelerate.json'
import slow from '../../systems/clips/performance/slow.json'
import lift from '../../systems/clips/performance/guard-up.json'
import lower from '../../systems/clips/performance/guard-down.json'

const flip=(k:Joint):Joint=>(k.endsWith('L')?k.slice(0,-1)+'R':k.endsWith('R')?k.slice(0,-1)+'L':k) as Joint
const opposite=Object.fromEntries(joints.map(k=>[k,flip(k)])) as Record<Joint,Joint>
const smooth=(x:number)=>{const u=clamp(x);return u*u*(3-2*u)}
function leftStep(clip:MotionClip){
  // The mirrored cycle begins half a cycle later, on the new left heel.
  const last=clip.frames.length-1
  const frames=clip.frames.map((_,i)=>{
    const f=clip.frames[(i+last/2)%last]
    const q=joints.flatMap(k=>{
      const j=joints.indexOf(opposite[k])*4
      return [f.q[j],-f.q[j+1],-f.q[j+2],f.q[j+3]]
    })
    const travel=clip.frames[i].travel,root=clip.frames[i].root
    return {...f,hip:[-f.hip[0],f.hip[1],f.hip[2]],yaw:-f.yaw,travel:[-travel[0],travel[1]],
      root:[-root[0],root[1],root[2]],contact:(f.contact>>2)|((f.contact&3)<<2),curl:[f.curl[1],f.curl[0]],q}
  })
  return readClip({...clip,frames,source:{...clip.source,name:'side-left'}})
}
export const standingClips=[idle,walk,jog,run,side,back,guard].map(readClip).concat(leftStep(readClip(side)))
// Duration in game seconds, source range, and maximum influence.
// The simulation changes pace faster than the long rehearsal takes.
const section=(raw:unknown,seconds:number,from:number,to:number,gain:number)=>({clip:readClip(raw),seconds,from,to,gain})
const enter=section(start,.39,.14,.66,.65),exit=section(stop,.41,.30,.93,.67)
const push=section(launch,.42,.27,.81,.66),halt=section(brake,.44,.20,.88,.68)
const up=section(accelerate,.35,.32,.81,.57),down=section(slow,.36,.19,.69,.58)
const guardUp=section(lift,.32,.22,.81,.9),guardDown=section(lower,.37,.12,.63,.84)
const rotations=()=>Object.fromEntries(joints.map(k=>[k,new Quaternion()])) as Record<Joint,Quaternion>
// Bend is the captured knee flexion in radians, zero when straight.
const shoe=():CapturedFoot&{bend:number}=>({weight:0,pivot:0,lift:0,pitch:0,yaw:0,x:0,z:0,support:0,bend:0,pole:new Vector3()})

/** Time comes from the support clock in Kinema. A transition selects
 * the take whose first moving foot agrees with that clock. During a
 * reversal keep the previous pose for the incoming blend, never force
 * the controller to finish an animation before accepting input. */
export class StandingMotion{
  readonly q=rotations()
  readonly hip=new Vector3()
  readonly feet=[shoe(),shoe()]
  private readonly last=rotations()
  private readonly prior=new Vector3()
  private readonly sample=clipSample()
  private readonly r=new Quaternion()
  private readonly v=new Vector3()
  private readonly lower=new Vector3()
  private readonly upper=new Vector3()
  private section?:ReturnType<typeof section>
  private age=0
  private interrupt=0
  private mirror=false
  private moving=false
  private fast=false
  private raised=false
  private guardReady=false
  private initialized=false
  private previous=0
  private blend=0
  weight=0
  transition=0
  constructor(private readonly sizes=anatomy){}
  get name(){return this.section?.clip.source.name}
  private choose(shot:ReturnType<typeof section>){
    this.mirror=false
    if(shot!==guardUp&&shot!==guardDown){
      // Compare the candidate's knee and arm phase with the actual
      // outgoing pose. Short taps may reverse while a foot is in the air.
      const time=shot.clip.duration*(shot.from+.27*(shot.to-shot.from))
      const frame=sampleClip(shot.clip,time,false,this.sample)
      let direct=0,reflected=0
      for(const k of ['armL','armR','thighL','thighR','shinL','shinR'] as const){
        const v=this.r.fromArray(frame.q[k]),w=k.startsWith('thigh')?1.5:1
        direct+=Math.abs(v.dot(this.q[k]))*w
        v.y=-v.y;v.z=-v.z
        reflected+=Math.abs(v.dot(this.q[opposite[k]]))*w
      }
      this.mirror=reflected>direct
    }
    if(this.transition>.025){
      for(const k of joints)this.last[k].copy(this.q[k])
      this.prior.copy(this.hip)
      this.interrupt=.112
    }
    this.section=shot
    this.age=0
  }
  update(base:MotionSkeleton,f:AvatarFrame,phase:number,dt:number,walk:number,low:number,free:number,reset:boolean){
    const speed=Math.hypot(f.speed,f.strafe)
    const requested=f.moveSpeed??speed
    const moving=requested>(this.moving?.09:.24)
    const fast=requested>(this.fast?3.20:3.68)
    const guard=(f.guard??0)>(this.raised?.18:.26)
    // Keep the gait running under the strike's own fade. A tap must
    // not cancel a half-finished step when the guard is still down.
    const allowed=f.grounded&&low<.31
    const first=!this.initialized||reset
    if(first||!allowed){
      this.section=undefined
      this.interrupt=0
      this.blend=allowed&&first?1:0
    }else if(dt>0){
      if(!f.melee&&guard!==this.raised)this.choose(guard?guardUp:guardDown)
      else if(!f.melee&&!guard&&f.speed>=-.03&&Math.abs(f.strafe)<.42+.68*speed){
        if(moving!==this.moving)this.choose(moving?(fast?push:enter):(this.fast||this.previous>2.12?halt:exit))
        else if(moving&&fast!==this.fast)this.choose(fast?up:down)
      }
      this.blend=clamp(this.blend+dt*7)
    }
    this.moving=moving;this.fast=fast;this.raised=guard;this.previous=speed
    this.initialized=true
    const take=this.section
    const t=take?clamp(this.age/take.seconds):1
    this.guardReady=take===guardUp||take===guardDown
    this.transition=take?take.gain*smooth(t/.31)*smooth((1-t)/.43):0
    if(take){
      sampleClip(take.clip,take.clip.duration*(take.from+t*(take.to-take.from)),false,this.sample)
      this.age+=dt
      if(t>=1)this.section=undefined
    }
    const carry=smooth(this.interrupt/.112)
    this.interrupt=Math.max(0,this.interrupt-dt)
    this.weight=free*this.blend*(1-smooth((low-.01)/.29))*(1-clamp(f.evade??0))
    this.hip.copy(base.bones.hip.position)
    if(this.transition&&!this.guardReady)this.hip.lerp(this.v.fromArray(this.sample.hip),this.transition)
    if(carry)this.hip.lerp(this.prior,carry)
    for(const k of joints){
      const q=base.rotation(k,this.q[k])
      if(this.transition){
        const b=this.r.fromArray(this.sample.q[this.mirror?opposite[k]:k])
        if(this.mirror){b.y=-b.y;b.z=-b.z}
        const leg=k.startsWith('thigh')||k.startsWith('shin')||k.startsWith('foot')
        q.slerp(b,this.transition*(leg?(this.guardReady?0:.40):1))
      }
      if(carry)q.slerp(this.last[k],carry)
    }
    this.solve(phase,walk,speed,f)
  }
  private solve(phase:number,walk:number,speed:number,f:AvatarFrame){
    const s=this.sizes
    const straight=1-smooth((Math.abs(f.strafe)/Math.max(speed,.1)-.3)/.65)
    const influence=this.weight*walk*(.59+.41*straight)*(1-.52*clamp(f.guard??0))
    for(let i=0;i<2;i++){
      const k=i?'R':'L',sign=i?1:-1,foot=this.feet[i]
      const q=this.q
      const upper=this.upper.set(0,-s.thigh,0).applyQuaternion(q[`thigh${k}`])
      const lower=this.lower.set(0,-s.shin,0).applyQuaternion(q[`shin${k}`])
      foot.bend=upper.angleTo(lower)
      const axis=this.v.copy(upper).add(lower).normalize()
      foot.pole.copy(upper).addScaledVector(axis,-upper.dot(axis))
      const bend=smooth(foot.pole.length()/.087)
      foot.pole.normalize()
      foot.pole.set(sign*clamp(.14+(sign*foot.pole.x-.14)*bend,-.057,.29),
        clamp(foot.pole.y*bend,-.34,.49),-1).normalize()
      const point=this.v.set(.089*sign,0,0).applyQuaternion(q.hip).add(upper).add(lower).add(this.hip)
      // A running toe passes through vertical. Use the ankle's transverse
      // axis for heading so it cannot flip by half a turn at that point.
      const shoeQ=q[`foot${k}`]
      const right=this.upper.set(1,0,0).applyQuaternion(shoeQ)
      const tip=this.lower.set(0,0,-1).applyQuaternion(shoeQ)
      const yaw=Math.atan2(-right.z,right.x)
      foot.yaw=clamp(yaw,-.38,.38)
      foot.pitch=clamp(Math.atan2(tip.y,-tip.x*Math.sin(yaw)-tip.z*Math.cos(yaw)),-1.28,.37)
      foot.lift=clamp(point.y-soleHeight(s.ankle,foot.pitch),0,.37)
      foot.x=sign*clamp(sign*point.x,.055,.31)
      // Cadence is shared but long strides need room to clear the rear foot.
      foot.z=clamp(point.z*(1+.18*smooth((speed-3.5)/1.6)),-.41,.48)
      foot.support=(phase+i*.5)%1<.5?1:0
      foot.weight=.77*influence
    }
  }
  get guardChange(){return this.guardReady?this.transition:0}
}
