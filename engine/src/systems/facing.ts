// SPDX-License-Identifier: MIT
// View and aim can change instantly. The hips are a different reference
// frame. Keep the planted step in the save so a headless replay, a restored
// hand and the character in a rendering agree on what is in front of them.
import type {Actor} from '../kernel/protocol'
import {DT,HZ,RADIUS} from '../kernel/protocol'
import {clamp,wave} from '../kernel/math'
import {steerOnFoot,validCourse,type Course} from './travelFacing'

type Pivot={from:number;angle:number;index:number;duration:number}
export type Facing={yaw:number;rate:number;steps:number;delay:number;pivot?:Pivot;course?:Course}
const rad=Math.PI/180
const turnThreshold=56*rad,restAngle=20*rad,maxStep=68*rad,minStep=34*rad
const smooth=(n:number)=>{const x=clamp(n);return x*x*(3-2*x)}
const span=(angle:number)=>Math.round(HZ*(.26+.12*clamp((Math.abs(angle)-minStep)/(maxStep-minStep))))
const turning=(p:Pivot)=>wave(p.from+smooth(p.index/p.duration)*p.angle)
export const face=(yaw:number):Facing=>({yaw:wave(yaw),rate:0,steps:0,delay:0})

export function validFacing(f:Facing){
  const heading=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=Math.PI
  if(!f||!heading(f.yaw)||!Number.isFinite(f.rate)||Math.abs(f.rate)>10||
    !Number.isSafeInteger(f.steps)||f.steps<0||!Number.isInteger(f.delay)||f.delay<0||f.delay>5)return false
  if(f.course!==undefined&&(!validCourse(f.course)||f.pivot))return false
  const p=f.pivot
  return p===undefined||!!p&&heading(p.from)&&heading(p.angle)&&Math.abs(p.angle)>=minStep&&Math.abs(p.angle)<=maxStep&&
    p.duration===span(p.angle)&&Number.isInteger(p.index)&&p.index>0&&p.index<p.duration&&
    f.delay===0&&Math.abs(wave(f.yaw-turning(p)))<1e-6
}

/** A physical grip follows the reachable arc of the hands. A small glance
 * should not sweep a table or the ball in a circle around the player. */
export function handYaw(a:Actor,span=0){
  const body=a.facing?.yaw??a.yaw
  const lag=wave(a.yaw-body)
  // Allow a glance to move the outer end at most half a body radius.
  const reach=Math.min(.28+clamp(a.charge*3)*.31,Math.atan2(.5*RADIUS,span))
  return wave(body+clamp(lag*(.38+.48*clamp(a.charge*3)),-reach,reach))
}

export function turnSample(f?:Facing){
  const t=f?.pivot?f.pivot.index/f.pivot.duration:0
  return {turnRate:f?.rate??0,turnPhase:((f?.steps??0)+t)*Math.PI,
    pivotWeight:smooth(t/.12)*smooth((1-t)/.12)}
}

/** One update per physics tick. A seat, vehicle or transfer owns the root
 * during contact. Turning the view never steers that host. */
export function advanceFacing(a:Actor,moving:number,hostYaw?:number,loadLimit=Infinity,receiving=false,guideYaw?:number){
  const f=a.facing??=face(a.yaw)
  const before=f.yaw,previousRate=f.rate
  f.rate=0
  // A planted final step can hold a walking heading indefinitely. Once
  // suspended it must yield, even on a touch stick still held forwards.
  const airborne=!a.grounded&&!!(a.flight||a.tether)
  if(guideYaw===undefined&&hostYaw===undefined&&!airborne&&!receiving&&steerOnFoot(a,f,moving,previousRate))return
  delete f.course
  if(hostYaw!==undefined||!a.grounded||moving>.13){
    if(f.pivot){if(f.pivot.index*2>=f.pivot.duration)f.steps++;delete f.pivot}
    f.delay=0
    if(hostYaw!==undefined){f.yaw=wave(hostYaw);return}
    // A long load must sweep with the shoulders. The camera and motion
    // input remain free while the torso follows the permitted turn.
    if(airborne&&!a.held){
      const diff=wave(a.yaw-before)
      const desired=clamp(8.2*diff,-4.45,4.45)
      const speed=previousRate+clamp(desired-previousRate,-29*DT,29*DT)
      f.rate=clamp(speed,-4.45,4.45)
      f.yaw=wave(before+f.rate*DT)
      return
    }
    const maxRate=a.grounded?Math.min(7.5,4.8+moving*.54,loadLimit):Math.min(2.35,loadLimit)
    const diff=wave((guideYaw??a.yaw)-before)
    const amount=Math.abs(diff)<.0004?diff:diff*(1-Math.exp(-(a.grounded?15:5)*DT))
    f.yaw=wave(before+clamp(amount,-maxRate*DT,maxRate*DT))
  }else{
    const diff=wave(a.yaw-before),extent=Math.abs(diff)
    if(!f.pivot){
      // Brief excursions across the shoulder are just a glance. A committed
      // step always finishes even if the view reverses midway through.
      // A two-handed reach needs the shoulders within the wrist arc.
      // Use an ordinary planted turn, leaving the player's view alone.
      if(extent<=(receiving?minStep:turnThreshold)){f.delay=0;return}
      if(extent<110*rad&&f.delay<5){f.delay++;return}
      f.delay=0
      const desired=extent-restAngle
      const count=Math.ceil((desired-4*rad)/maxStep)
      const angle=Math.sign(diff)*clamp(desired/count,minStep,maxStep)
      f.pivot={from:before,angle,index:0,duration:span(angle)}
    }
    const p=f.pivot
    p.index++
    f.yaw=turning(p)
    if(p.index===p.duration){
      f.steps++
      delete f.pivot
      return {angle:p.angle,yaw:f.yaw,step:f.steps}
    }
  }
  f.rate=wave(f.yaw-before)*HZ
}
