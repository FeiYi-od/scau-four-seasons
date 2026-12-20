// SPDX-License-Identifier: MIT
// The view orients the controls. Free locomotion can point the chest and
// eyes elsewhere without steering the camera, grip, or physics capsule.
import type {Actor} from '../kernel/protocol'
import {DT,HZ} from '../kernel/protocol'
import {approach,clamp,wave} from '../kernel/math'
import type {Facing} from './facing'
import {cadence} from './stride'

export type Course={
  intent:number;view:number;look:number;age:number;side:-1|1
}
const valid=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=Math.PI
export function validCourse(c:Course){
  return !!c&&valid(c.intent)&&valid(c.view)&&valid(c.look)&&Number.isInteger(c.age)&&
    c.age>=0&&c.age<=HZ&&(c.side===1||c.side===-1)
}
const smooth=(n:number)=>{const x=clamp(n);return x*x*(3-2*x)}

// A near U-turn has two equally short arcs. Turn away from the foot that
// will carry the cut, rather than across its knee. Estimate the remaining
// fraction of a stride under braking (nominal walking motor 22 m/s²) and
// the first eighth of the next stride when the inside leg clears the pivot.
function supportTurn(phase:number,speed:number){
  const braking=Math.min(.24,speed/22)
  const support=(phase+.125+.5*braking*(cadence(speed,0)+cadence(0,0)))%1
  return support<.5?-1:1
}

/** The contact solver determines velocity. During a fast reversal the
 * intent can lead it, so the head starts turning before the load changes
 * legs. An uncommitted backstep can still end on the original bearing. */
export function steerOnFoot(a:Actor,f:Facing,speed:number,previousRate:number){
  const m=a.motion
  if(m.orient!=='travel'||a.held||a.water?.swimming)return false
  let course=f.course
  const input=Math.hypot(m.forward,m.right)
  const walking=input>.035&&a.grounded
  const before=f.yaw
  let target=before
  if(walking){
    const goal=wave(a.yaw+Math.atan2(-m.right,m.forward))
    const diff=wave(goal-before)
    const changed=!course||!course.age||Math.abs(wave(course.intent-goal))>1.9
    if(changed){
      let sign=Math.sign(diff)
      if(Math.abs(diff)>Math.PI-.074){
        sign=course?.age&&a.stride!==undefined&&speed>.15&&Math.abs(previousRate)<.4
          ?supportTurn(a.stride,speed)
          :Math.sign(previousRate)||Math.sign(-m.right)||((a.stride??.22)<.5?1:-1)
      }
      course=f.course={intent:goal,view:a.yaw,age:0,look:0,side:sign<0?-1:1}
    }
    const c=course!
    c.age=Math.min(HZ,c.age+1);c.intent=goal;c.view=a.yaw
    const longWay=Math.abs(diff)>Math.PI-.125?c.side*Math.abs(diff):diff
    const reversal=smooth((Math.abs(longWay)-1.62)/.76)
    const commitment=1-reversal*(1-smooth((c.age-6)/12))
    // A small look ahead precedes a hard cut. Shoulders and feet retain
    // independent response times in the articulated pose.
    c.look=clamp(longWay,-1.19,1.19)*(1-reversal*(1-smooth((c.age-2)/10)))
    target=before+longWay*commitment
  }else{
    if(!course)return false
    if(course.age){
      // The final half step absorbs residual yaw. Do not turn back to the
      // follow camera on key-up, or rotate a stopped actor through 180°.
      course.intent=wave(before+previousRate*Math.abs(previousRate)/104)
      course.age=0;course.view=a.yaw
    }
    const glance=wave(a.yaw-course.view)
    if(Math.abs(glance)>1.02&&Math.abs(wave(a.yaw-before))<1.76)return false
    target=course.intent
    course.look=clamp(wave(target-before+glance),-1.19,1.19)
  }
  if(f.pivot){
    if(f.pivot.index*2>=f.pivot.duration)f.steps++
    delete f.pivot
  }
  f.delay=0
  const difference=target-before
  const arc=walking?difference:wave(difference)
  // Angular acceleration is finite even for alternating keys. Brake as
  // the remaining turn gets short enough to absorb in one planted step.
  const cap=Math.min(a.grounded?6.4+.38*speed:2.35,7.65)
  const brake=Math.sqrt(104*Math.abs(arc)+(26*DT)**2)-26*DT
  const desired=Math.sign(arc)*Math.min(cap,Math.abs(arc)*16,brake)
  const rate=approach(previousRate,desired,DT*52)
  f.yaw=wave(before+rate*DT)
  f.rate=rate
  return true
}
