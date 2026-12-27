// SPDX-License-Identifier: MIT
import {Euler,Quaternion,Vector3} from 'three'
import {readClip,type Joint} from '../../systems/clips'
import {approach,clamp} from '../../kernel/math'
import {soleHeight,type SoleMotion} from './ground'
import {MeasuredStride} from './measuredStride'
import type {AnimationProfile} from '../../vendor/kinema/AnimationProfile'
import type {StateId} from '../../vendor/kinema/campusTypes'
import {MotionSkeleton} from './motionSkeleton'
import {RecordedMotion,lowIdle,lowWalk} from './recordedMotion'
import type {AvatarFrame} from '../avatar'
import type {Side} from './model'
import {anatomy} from './identity'
import {standingClips,StandingMotion} from './standingMotion'
import dodgeLeft from '../../systems/clips/movement/dodge-left.json'
import dodgeRight from '../../systems/clips/movement/dodge-right.json'
import dodgeBack from '../../systems/clips/movement/dodge-back.json'

const movement=standingClips.concat(lowIdle,lowWalk)
const dodges=[dodgeLeft,dodgeRight,dodgeBack].map(readClip)
const loop=(clip:string)=>({clip,loop:true})
const profile:AnimationProfile={
  id:'campus',modelUrl:'',animationUrls:[],
  stateMap:{idle:loop('rest'),guard:loop('guard'),left:loop('side-left'),
    right:loop('side'),back:loop('backstep')},
  locomotion:{walk:'walk',jog:'jog',sprint:'run',thresholds:[1.48,3.58]},
  crouchLocomotion:{idle:'low-rest',moving:'low-walk'}
}
// Every paired stride has been resampled around its two physical contacts.
const contact:Record<string,number>={}
const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}

function softLimit(a:number,b:number,margin:number){
  const overlap=margin-Math.abs(a-b)
  return Math.min(a,b)-(overlap>0?overlap*overlap/(4*margin):0)
}

export class Locomotion {
  readonly base:MotionSkeleton
  readonly recording:RecordedMotion
  readonly standing:StandingMotion
  readonly measured:MeasuredStride
  get guardChange(){return this.standing.guardChange}
  private readonly mixedFeet=[0,1].map(()=>({pitch:0,yaw:0,x:0,z:0,lift:0,weight:0,support:0,pivot:0,pole:new Vector3()}))
  foot(i:number){
    const v=this.recording.feet[i],source=this.standing.feet[i]
    if(v.pivot>0||this.low>=.31)return v
    const w=Math.max(smooth((this.low-.055)/.255),smooth(this.recording.weight/.81))
    if(!w)return source
    if(w>=1)return v
    // Leave both source poses intact. The knee and ankle must see the
    // same continuous hand-off when the last turning step straightens.
    const f=this.mixedFeet[i]
    f.pitch=source.pitch+(v.pitch-source.pitch)*w
    f.yaw=source.yaw+(v.yaw-source.yaw)*w
    f.x=source.x+(v.x-source.x)*w;f.z=source.z+(v.z-source.z)*w
    f.lift=source.lift+(v.lift-source.lift)*w
    f.weight=source.weight+(v.weight-source.weight)*w
    f.support=source.support+(v.support-source.support)*w
    f.pole.copy(source.pole).lerp(v.pole,w)
    return f
  }
  private dodge?:MotionSkeleton
  private mix=0
  private low=0
  private brace=0
  private speed=0
  private blend=0
  private bend=0
  private plant=0
  private step=0
  private stride=0
  strideRoom=0
  private rearLift=0
  private bank=0
  private previousY=NaN
  private settle=0
  private lastTime?:number
  private state:StateId='idle'
  private readonly a=new Quaternion()
  private readonly b=new Quaternion()
  private readonly angles=new Euler(0,0,0,'YXZ')
  private readonly upper=new Vector3()
  private readonly fore=new Vector3()
  constructor(private readonly sizes=anatomy){
    this.base=new MotionSkeleton(movement,profile,sizes)
    this.recording=new RecordedMotion(sizes)
    this.standing=new StandingMotion(sizes)
    this.measured=new MeasuredStride(sizes)
  }
  private choose(f:AvatarFrame,low:number):StateId{
    if(low>(this.state==='crouch'?.24:.46))return 'crouch'
    const travel=this.speed>(this.state==='idle'?.26:.12)
    if(!travel)return this.brace>.14?'guard':'idle'
    const side=this.state==='left'||this.state==='right'
    if(Math.abs(f.strafe)>(side?.91:1.16)*Math.abs(f.speed))return f.strafe<0?'left':'right'
    return f.speed<-.13?'back':'move'
  }
  update(f:AvatarFrame,phase:number,dt:number,low:number,free:number,walk:number,room:number,pivot:boolean){
    const layer=this.base.controller
    this.speed=Math.hypot(f.speed,f.strafe)
    this.low=low
    this.brace=f.guard??0
    const t=f.time
    const reset=this.lastTime===undefined||t<this.lastTime||t-this.lastTime>.24||f.ground?.motion?.reset
    this.lastTime=t
    this.state=this.choose(f,low)
    layer.setState(this.state)
    layer.setSpeed(this.speed)
    const step=reset?.18:dt
    layer.alignStride(phase,step,contact)
    layer.update(step)
    this.base.commit()
    this.mix=clamp(f.evade??0)
    if(this.mix>0){
      const side=f.evadeSide??0
      const clip=dodges[Math.abs(side)<.4?2:side<0?0:1]
      const skeleton=this.dodge??=new MotionSkeleton(dodges,undefined,this.sizes)
      skeleton.sample(clip,clip.duration*(.14+.69*clamp(f.evadePhase??0)))
    }
    this.blend=clamp(free)
    this.recording.update(f,phase,dt,low,walk,this.blend,!!reset)
    this.standing.update(this.base,f,phase,dt,walk,low,this.blend,!!reset)
    this.measured.sample(f,this.standing,phase,dt,walk,this.recording.weight,!!reset)
    const yaw=clamp((f.looking??0)*.62+(f.turnRate??0)*.133,-1,1)
    const target=yaw*clamp(this.speed/.87)*(1-this.brace)*(1-low)
    this.bank=reset?0:this.bank+(target-this.bank)*(1-Math.exp(-dt*16))
    if(reset)this.previousY=NaN
    this.settle=Math.abs(this.bank)*this.blend
    this.bend=low*room*this.blend
    this.strideRoom=room*clamp(f.strideRoom??0)*this.blend
    this.stride=walk
    // A stopped walk can finish on either support. Transfer onto the
    // left shoe before dropping the trailing knee, even after braking.
    const open=low>.06&&!pivot&&this.speed<.10&&walk<.22
    const place=open?clamp((low-.06)/.84):0
    const pace=4.8+1.87*smooth((this.speed-.76)/.89)
    this.plant=reset?place:approach(this.plant,place,dt*(open?4.4:pace))
    const ready=smooth((room-.27)/.73)*this.blend
    this.step=smooth(this.plant)*ready
    // The left foot is already passing during a leftward start. Roll
    // the right heel at that point instead of stepping with both feet.
    const support=phase>.5&&this.speed>.09?1-smooth((this.speed-1.52)/.5):0
    this.rearLift=(.049-.037*support)*Math.sin(Math.PI*smooth(this.plant))*ready*(1-walk)
  }
  /** Transfer the split stance of the crouching clip to the scanned
   * body. World travel belongs to the capsule, so only use distances
   * between bones, never the absolute root position of the recording. */
  crouch(hip:Vector3){
    hip.y-=.047*this.settle*(1-.68*this.recording.turnWeight)
    hip.x-=.021*this.bank*this.blend
    const recording=this.recording
    const upright=this.standing.weight*(1-recording.weight)*this.stride*(1-.47*this.brace)
    if(upright){
      const hipTrack=this.standing.hip
      hip.x+=(hipTrack.x-hip.x)*.66*upright
      hip.y+=clamp(hipTrack.y+this.sizes.hip-anatomy.hip-hip.y,-.046,.041)*.66*upright
      hip.z+=clamp(hipTrack.z,-.029,.035)*upright
    }
    if(recording.weight){
      const take=recording.hip
      hip.x+=(take.x-hip.x)*Math.max(recording.weight*this.stride,.57*recording.feet[0].pivot)
      hip.z+=take.z*recording.turnWeight*(1-this.low)
      // The take already includes lowering into the turn. Apply only
      // the difference from this frame's turning and stride compression.
      hip.y+=clamp(take.y+this.sizes.hip-anatomy.hip-hip.y,-.031,.027)*recording.turnWeight*(1-this.low)
    }
    if(!this.bend)return
    // Map the performer's vertical excursion onto the lower campus
    // clearance. Keep the cyclic displacement rather than stacking a
    // synthetic bounce on top of the recording.
    const h=recording.weight?recording.hip.y:this.base.bones.hip.position.y
    const lift=this.strideRoom*(.092+.032*this.stride)
    const height=this.sizes.hip-.348+.036*this.stride+lift+.84*clamp(h-(.805+.074*this.stride),-.072,.047)
    // Stance depth is already eased by physics. Interpolate from the
    // standing height only once, including when the button is released.
    const up=this.sizes.hip+.007
    hip.y+=(up+(height-up)*this.low-hip.y)*this.bend
    hip.z+=((.162-.063*this.strideRoom)*this.low+.119*this.step+recording.hip.z*recording.weight-hip.z)*this.bend
    hip.x+=(-.036-hip.x)*this.step*this.bend
  }
  lowFoot(side:number,p:Vector3,angle:number){
    if(!this.bend&&!this.step)return angle
    const h=this.sizes.ankle
    const floor=soleHeight(h,angle)
    if(side>0&&this.step){
      // The source's ankle separation is .49 m. Scale once to the
      // target legs. Re-reading a moving foot during a fade slides it.
      const split=.396*(this.sizes.thigh+this.sizes.shin)
      const stride=this.step
      p.z+=(.034+split-p.z)*stride
      p.x+=(.163-p.x)*stride
      angle+=(-.732-angle)*stride
      // Only lift during the step. A partial ceiling allowance can last
      // indefinitely, with both soles bearing weight at the end.
      p.y+=this.rearLift
    }
    p.y+=soleHeight(h,angle)-floor
    return angle
  }
  balance(hip:Vector3,rotation:Quaternion,feet:Vector3[],dt:number,soles?:readonly SoleMotion[]){
    // Work in the rotated hip frame. Leave some knee flexion in reserve
    // and let the hips recover progressively as the old foot passes.
    const reach=this.sizes.thigh+this.sizes.shin-.005-.005*this.stride
    const margin=(.045-.011*this.measured.weight)*this.stride*(1-this.low)
    // Blend the two reach limits before applying either to the pelvis.
    // A hard min would reverse a knee as the other heel takes the load.
    let ceiling=Infinity
    for(let i=0;i<2;i++){
      const joint=this.upper.set(i?.089:-.089,0,0).applyQuaternion(rotation)
      const shoe=feet[i]
      const x=shoe.x-hip.x-joint.x,z=shoe.z-hip.z-joint.z
      const height=Math.sqrt(Math.max(.01,reach*reach-x*x-z*z))
      const fit=this.measured.feet[i]
      const support=shoe.y+height-joint.y
      // A swing can fold up to the required reach. Only a supporting
      // foot may pull down the pelvis, including on a late turn contact.
      const c=soles?.[i].contact
      if(c?.valid)fit.free*=smooth((c.clearance-.003)/.005)
      const free=fit.weight*fit.free
      ceiling=softLimit(ceiling,support+Math.max(0,hip.y+margin-support)*free,margin)
    }
    hip.y=softLimit(hip.y,ceiling,margin)
    if(this.low===0&&Number.isFinite(this.previousY)&&dt>0){
      const pace=this.measured.weight*(1-smooth((this.speed-1.66)/1.18))
      const filtered=(this.previousY-hip.y)*Math.exp(-dt*32)
      hip.y+=Math.min(.004,filtered)*pace
      hip.y=Math.min(hip.y,this.previousY+dt*(.76+.19*this.speed))
    }
    this.previousY=this.low>0?NaN:hip.y
    this.measured.lift(hip,rotation,feet,soles)
  }
  private read(k:Joint){
    this.a.copy(this.standing.q[k])
    if(this.recording.weight)this.a.slerp(this.recording.q[k],this.recording.weight)
    if(this.mix&&this.dodge)this.a.slerp(this.dodge.rotation(k,this.b),this.mix*.84)
    return this.a
  }
  trunk(q:Quaternion,key:'spine'|'thorax'|'hip'){
    if(this.blend<=0)return
    // Retain the campus gaze, low ceiling and glancing run lean. The
    // sprint take uses much more shoulder rotation than a walk.
    const e=this.angles.setFromQuaternion(this.read(key),'YXZ')
    const hip=key==='hip',run=clamp((this.speed-1.6)/3)
    const limit=hip?.155:.26+.086*run
    e.x=clamp(e.x,hip?-.34:-.35-.46*this.low,.14)
    e.y=clamp(e.y,-limit,limit)
    e.z=clamp(e.z,-.125,.125)
    const w=hip?.24:.45+.22*this.brace
    const active=this.standing.weight*(1-this.recording.weight)
    const amount=w+(.83-w)*active*(.55+.45*this.stride)
    q.slerp(this.b.setFromEuler(e),amount*this.blend*(1-.54*this.low))
    if(this.settle>.001&&!hip){
      // The eyes lead a cut. Rotate the shoulders into the upcoming
      // bearing, then unwind as the trailing leg recovers.
      const lead=this.bank*this.blend*(key==='thorax'?1:.61)
      q.premultiply(this.b.setFromEuler(e.set(-.089*this.settle,.209*lead,.098*lead,'YXZ')))
    }
    if(this.recording.weight){
      const r=this.recording
      // Bend only as far as the available passage requires. Preserve
      // the relative pelvis, lumbar and shoulder rotations on every step.
      e.setFromQuaternion(r.q[key],'YXZ')
      e.x-=(hip?.125:key==='thorax'?.111:.17)*this.low
      // Reserve the top of the recorded hip cycle. With the torso
      // upright the ceiling clips every crest into the same flat pose.
      if(!hip)e.x-=.096*this.low*this.strideRoom*this.stride
      e.y+=(hip?-.08:.08)*this.step
      const room=1-this.low+this.bend
      q.slerp(this.b.setFromEuler(e),r.weight*clamp(room))
    }
  }
  look(gaze:Quaternion){
    const r=this.recording
    const power=this.standing.weight*(1-r.weight)*this.stride
    if(power){
      const turn=this.angles.setFromQuaternion(this.standing.q.head,'YXZ')
      gaze.premultiply(this.b.setFromEuler(turn.set(clamp(turn.x,-.09,.09)*.49*power,
        clamp(turn.y,-.2,.2)*.66*power,clamp(turn.z,-.13,.13)*.6*power,'YXZ')))
    }
    if(!r.weight)return
    // The BVH head has a different rest pitch. Retain its turn lead
    // relative to the chest while the player still controls the gaze.
    const relative=this.b.copy(r.q.head).multiply(this.a.copy(r.q.thorax).invert())
    const e=this.angles.setFromQuaternion(relative,'YXZ')
    gaze.premultiply(this.b.setFromEuler(e.set(0,clamp(e.y,-.37,.37)*r.weight,.45*e.z*r.weight)))
  }
  arm(key:Side,shoulder:Vector3,wrist:Vector3,pole:Vector3,aim:Vector3,right:Vector3){
    if(this.blend<=0)return
    const a=this.upper.set(0,-this.sizes.arm,0).applyQuaternion(this.read(`arm${key}`))
    const target=this.fore.set(0,-this.sizes.sleeve,0).applyQuaternion(this.read(`sleeve${key}`)).add(a)
    const dir=key==='L'?-1:1
    const stride=clamp(this.speed/.92)
    // A crouched player's wrists should clear the knees even on a step.
    target.x=dir*Math.max(-.092,dir*target.x)
    target.z=clamp(target.z,-.49,.225-.12*this.low)
    const weight=Math.max(this.recording.weight,this.standing.weight*(.72+.23*stride+.12*this.brace),
      this.blend*(.44+.28*stride+.21*this.brace)*(1-.50*this.low))
    a.addScaledVector(target,-a.dot(target)/Math.max(.0001,target.lengthSq()))
    if(a.lengthSq()>.0007)pole.lerp(a.normalize(),.64*weight)
    wrist.lerp(target.add(shoulder),weight)
    wrist.z+=.062*dir*this.bank*this.blend
    wrist.x+=dir*.025*this.settle
    if(this.bend){
      // Keep a small lateral clearance between the recorded hands and
      // the deeper thigh fold on the shorter target rig.
      const open=this.recording.weight
      wrist.x=dir*Math.max(dir*wrist.x,.236*open)
      // Carry the elbow bend above the flexed target knee, through
      // starts and stops as well as the middle of a stride.
      wrist.y+=this.bend*open*(.068-.024*this.stride)
      wrist.z-=this.bend*open*(.082-.018*this.stride)
      const b=this.base.bones
      const lead=dir*clamp((b.footR.matrixWorld.elements[14]-b.footL.matrixWorld.elements[14])/.48,-1,1)
      const lane=dir*Math.max(.281-.054*lead,dir*shoulder.x+.036)
      const hand=this.fore.set(lane,shoulder.y-.364+.043*lead,shoulder.z-.148-.116*lead)
      wrist.lerp(hand,this.bend*(1-open))
      pole.lerp(a.set(dir*.115,-.62,.86).normalize(),this.bend*(1-.72*open))
      aim.lerp(a.set(-dir*.12,-.71+.21*lead,-.68).normalize(),this.bend).normalize()
      right.lerp(a.set(.94,dir*.22,dir*.09).normalize(),this.bend).normalize()
    }
  }
  knee(side:Side,pole:Vector3){
    if(this.blend<=0)return
    const axis=this.upper.set(0,-1,0).applyQuaternion(this.read(`thigh${side}`))
    const lateral=clamp(axis.x,-.36,.36)
    pole.x+=(lateral-pole.x)*(.19+.24*this.mix)*this.blend
    const i=side==='L'?0:1
    const captured=this.standing.feet[i]
    if(captured.weight)pole.lerp(captured.pole,.77*captured.weight*(1-this.recording.weight))
    const foot=this.recording.feet[i]
    if(foot.weight||foot.pivot)pole.lerp(foot.pole,Math.max(foot.weight,.68*foot.pivot))
    // Keep the knees on separate tracks as a moving reversal swaps
    // the planted shoe. This only changes the bend plane, never length.
    const pivot=this.recording.turnWeight*(1-this.low)*this.stride
    pole.x+=(i?1:-1)*.058*pivot*pivot
  }
  dispose(){this.base.dispose();this.dodge?.dispose()}
}
