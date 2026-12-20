// SPDX-License-Identifier: MIT
import {Euler,Quaternion,Vector3,type Bone} from 'three'
import {clamp} from '../kernel/math'
import type {Lace} from '../systems/story/lace'
import {soleHeight} from './avatar/ground'
import {anatomy as size,type BodyRig} from './avatar/identity'

const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}

/** Coordinates in the same local frame as the campus skeleton. The lead
 * shoe plants first. Follow its instep, including the actual ground tilt. */
export function lacing(rig:BodyRig){
  const at=new Vector3(),axis=new Euler(),q=new Quaternion()
  const {hip,spine,thorax,head,footL}=rig
  let d=0,pull=0,gather=0
  function begin(cue:Lace){
    d=clamp(cue.depth)
    const t=cue.time??1.3
    // A first tug, both hands meeting again, then the final pull.
    pull=smooth(.87,1.13,t)*(1-smooth(1.15,1.4,t))*.68+smooth(1.62,1.87,t)*(1-smooth(1.96,2.16,t))
    gather=smooth(1.18,1.42,t)*(1-smooth(1.45,1.67,t))
    const plant=smooth(0,.38,d),kneel=smooth(.22,.79,d)
    hip.position.x=hip.position.x*(1-d)+.04*d+.056*Math.sin(Math.PI*plant)-.025*Math.sin(Math.PI*kneel)
    hip.position.y+=(.447+.009*pull-hip.position.y)*d
    hip.position.z+=(.08+.01*pull-hip.position.z)*d
    hip.quaternion.slerp(q.setFromEuler(axis.set(-.147,-.147,-.024,'YXZ')),d)
  }
  function step(side:number,foot:Bone){
    const front=side<0,s=front?smooth(0,.39,d):smooth(.39,.84,d)
    const arc=Math.sin(Math.PI*s),pitch=front?.12*arc:-1.12*s
    foot.position.x+=((front?-.125:.167)-foot.position.x)*s
    foot.position.z+=((front?-.238:.273)-foot.position.z)*s
    foot.position.y+=soleHeight(size.ankle,pitch)-size.ankle+.043*arc+(front?0:.0015*s)
    return pitch
  }
  function knee(side:number,pole:Vector3){
    // A cross slope raises the surface under the back knee. Estimate
    // that height at its support point from the planted shoe's incline.
    const grade=.26*Math.sin(footL.rotation.z)+.073*Math.sin(footL.rotation.x)
    const brace=.121+clamp(grade/.15,-.075,.17)*smooth(.66,1,d)
    pole.lerp(at.set(side<0?-.81:brace,0,-1),d)
  }
  function bend(){
    const lean=-1.082+.042*pull-.013*gather
    spine.quaternion.slerp(q.setFromEuler(axis.set(lean+.166,-.05,-.162,'YXZ')),d)
    thorax.quaternion.slerp(q.setFromEuler(axis.set(lean-.235,.19,-.086,'YXZ')),d)
    head.quaternion.slerp(q.setFromEuler(axis.set(-1.785+.084*pull,.173,-.08,'YXZ')),smooth(0,.88,d))
  }
  function wrist(side:number,shoulder:Vector3,target:Vector3,pose:Quaternion,pole:Vector3,curl:number){
    const u=smooth(.07,.94,d),lead=side<0
    const dx=(lead?.114:.116)+.078*pull
    const y=.103+.057*pull+(lead?-.007:.002)*gather
    // Let the shoulder blades travel before constraining arm length.
    const reach=smooth(.32,.83,d)
    if(lead){
      shoulder.x-=.007*reach;shoulder.z-=.045*reach
    }else{
      shoulder.x-=.029*reach;shoulder.y-=.052*reach
    }
    target.x+=side*Math.max(0,.253-side*target.x)*(1-smooth(.075,.48,d))
    at.set(.013+side*dx,y,-.166+side*.011*gather).applyQuaternion(footL.quaternion).add(footL.position)
    at.sub(shoulder)
    const length=at.length(),span=size.arm+size.sleeve-.009
    if(length>span)shoulder.addScaledVector(at,Math.min(.019,length-span)*reach/length)
    at.clampLength(.19,span).add(shoulder)
    target.lerp(at,u)
    // Sweep outside the moving knees before the wrists meet.
    target.x+=side*(lead?.062:.079)*Math.sin(Math.PI*smooth(0,.51,d))
    target.z-=(lead?.218:.085)*Math.sin(Math.PI*smooth(.01,.97,d))
    target.sub(shoulder).clampLength(.08,size.arm+size.sleeve-.002).add(shoulder)
    pole.lerp(at.set(lead?-.28:.76,.06,-.91),u)
    pose.slerp(q.setFromEuler(axis.set(.12,side*2.32,-side*(.91+.125*pull),'ZXY')),u)
    return curl+(.41+.09*pull-curl)*u
  }
  return {begin,step,knee,bend,wrist}
}
