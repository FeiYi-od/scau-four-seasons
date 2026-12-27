// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import type {Joint} from '../../systems/clips'
import {MotionSkeleton} from './motionSkeleton'
import {strikeTakes} from '../../systems/strikeTrack'
import {meleeDuration,peakTick,smooth,strikePose,type StrikeFrame} from '../../systems/strike'
import {clamp} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {BodyRig} from './identity'
import type {Side} from './model'

const clips=strikeTakes.map(t=>t.clip)
const bridgeBones=['hip','spine','thorax','head','handL','handR','elbowL','elbowR','footL','footR'] as const
type Link=typeof bridgeBones[number]
/** Phase-align the measured shoulder turn to extension, compress the
 * original hold, then sample the recorded return. FK drives the trunk,
 * balance and free hand. IK owns the exact planted sole and impact. */
export class CombatMotion{
  private skeleton?:MotionSkeleton
  dispose(){this.skeleton?.dispose();this.skeleton=undefined}
  private rotation=new Quaternion()
  private offset=new Quaternion()
  private vector=new Vector3()
  private mirror=false
  private knee=new Vector3()
  private shin=new Vector3()
  private last=-Infinity
  private start=-1
  private ends=-Infinity
  private join=false
  private prior?:Record<Link,{p:Vector3;q:Quaternion}>
  private holding=0
  private planting=0
  // A queued swing may interrupt recovery before either hand returns to
  // guard. Retain its actual endpoints, not an assumed rest pose. Blend
  // the IK goals, never the solved lengths or the gameplay contact.
  sample(f:StrikeFrame,rig:BodyRig,now:number){
    const age=f.phase*meleeDuration(f.kind),start=Math.round(now*HZ-age)
    if(this.start!==start||this.last>now){
      this.join=!!f.chained&&start<this.ends&&now>=this.last&&now-this.last<.105
      this.ends=start+meleeDuration(f.kind)
      if(this.join){
        this.prior??=Object.fromEntries(bridgeBones.map(k=>[k,{p:new Vector3(),q:new Quaternion()}])) as Record<Link,{p:Vector3;q:Quaternion}>
        for(const k of bridgeBones){
          const b=this.prior[k]
          b.p.copy(rig[k].position);b.q.copy(rig[k].quaternion)
        }
      }
      this.start=start
    }
    this.last=now
    const s=strikePose(f,this.join),kick=f.kind==='kick'
    // Complete the upper-body transfer by contact. When a punch follows
    // a kick the unweighted leg has its own landing, independent of the
    // faster arm. A short target still takes precedence over either fade.
    this.holding=this.join?1-smooth(age/Math.min(f.stop??Infinity,kick?9:8)):0
    this.planting=this.join&&!kick?1-smooth(age/14):this.holding
    if(f.surface){
      const hit=strikePose({...f,phase:(f.stop??peakTick(f.kind))/meleeDuration(f.kind)}).point
      for(let i=0;i<3;i++)s.point[i]+=clamp(f.surface[i]-hit[i],-.215,.105)*(1-s.back)
    }
    const pose=this.skeleton??=new MotionSkeleton(clips)
    pose.sample(s.clip,s.path.time)
    this.mirror=kick&&f.side<0
    return s
  }
  carry(key:Link,p?:Vector3,q?:Quaternion){
    const weight=key==='footL'||key==='footR'?this.planting:this.holding
    if(!weight)return
    const b=this.prior![key]
    p?.lerp(b.p,weight)
    q?.slerp(b.q,weight)
  }
  carryArm(k:Side,shoulder:Vector3,wrist:Vector3,pole:Vector3,hand:Quaternion){
    if(!this.holding)return
    this.carry(`hand${k}`,wrist,hand)
    const elbow=this.prior![`elbow${k}`].p
    pole.lerp(this.vector.subVectors(elbow,shoulder).normalize(),this.holding)
  }
  private orient(joint:Joint){
    const q=this.skeleton!.rotation(joint,this.rotation)
    if(this.mirror){q.y=-q.y;q.z=-q.z}
    return q
  }
  drive(q:Quaternion,joint:'hip'|'spine'|'thorax'|'head',weight:number){
    const rotation=this.orient(joint)
    // Take the winding of the torso, but the viewer still owns the gaze.
    const angle=this.offset.identity().angleTo(rotation)
    const limit=joint==='head'?.39:joint==='hip'?.62:joint==='spine'?.79:1.04
    if(angle>limit)rotation.slerp(this.offset,1-limit/angle)
    q.slerp(rotation,clamp(weight))
  }
  leg(pole:Vector3,weight:number){
    const thigh=this.knee.set(0,-.415,0).applyQuaternion(this.orient('thighR'))
    const axis=this.shin.set(0,-.394,0).applyQuaternion(this.orient('shinR')).add(thigh).normalize()
    thigh.addScaledVector(axis,-thigh.dot(axis))
    const amount=clamp((thigh.length()-.035)/.105)
    if(amount)pole.lerp(thigh.normalize(),amount*weight)
  }
  // Work from a shoulder-relative chain so the original take's body
  // proportions and authored root displacement cannot pull the hands off.
  arm(s:number,shoulder:Vector3,wrist:Vector3,pole:Vector3,weight:number,a:number,b:number){
    const key=(this.mirror?-s:s)<0?'L':'R'
    const d=this.vector.set(0,-a,0).applyQuaternion(this.orient(`arm${key}`))
    const x=d.x,y=d.y,z=d.z
    d.set(0,-b,0).applyQuaternion(this.orient(`sleeve${key}`))
    d.x+=x;d.y+=y;d.z+=z
    const length=d.lengthSq()
    const t=(d.x*x+d.y*y+d.z*z)/(length||1)
    const ax=x-d.x*t,ay=y-d.y*t,az=z-d.z*t
    wrist.lerp(d.add(shoulder),weight)
    if(ax*ax+ay*ay+az*az>.005) pole.lerp(d.set(ax,ay,az).normalize(),weight*.63)
  }
}
