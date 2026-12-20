// SPDX-License-Identifier: MIT
import type {Quat,Vec} from '../content/schema'
import {clamp,delta,dot,mul,norm,vadd,yawQ} from '../kernel/math'
import type {BadmintonStroke} from './badminton'
import {composeQ,poseAtGrip,rotateBy} from './handPose'

// The authored model extends from 84 mm below the centre of the grip to
// 615 mm above it. Other tools can be authored as differently sized boxes.
export const racketSize:Vec=[.22,.699,.032]
export const racketGrip=(height=racketSize[1]):Vec=>[0,-.265*height/racketSize[1],0]
export const racketBed=(height=racketSize[1]):Vec=>[0,.211*height/racketSize[1],0]
export const palm=.074
export const racketGripRadius=.014

function ease(x:number){
  const t=clamp(x)
  return t*t*(3-2*t)
}
function unit(v:Vec):Vec{return mul(v,1/(norm(v)||1))}
function lerp(a:Vec,b:Vec,t:number):Vec{return vadd(a,delta(b,a),t)}

export function strokePhase(stroke:BadmintonStroke|undefined,tick:number){
  const age=stroke?tick-stroke.at:99
  const wind=stroke?ease((tick-stroke.start)/Math.max(1,(stroke.at-stroke.start)*.41)):0
  const strike=stroke?ease(1+age/Math.max(1,(stroke.at-stroke.start)*.59)):0
  const through=ease(age/11),relax=ease((age-11)/25)
  return {wind,strike,through,relax,active:wind*(1-relax)}
}

/** Shared by the opponent, the loaned match racket and the physical
 * player's racket. Solve the shoulder-wrist-strings triangle in the
 * player's local frame. Playback runs this same function without WebGL. */
export function racketArm(shoulder:Vec,stroke:BadmintonStroke|undefined,tick:number,serving:boolean,
  length=.55,low=0,practice=false){
  const ready=vadd(shoulder,[.144,serving?-.315:practice?-.264:-.149,-.35])
  const poised=unit(serving?[.035,.488,-.486]:practice?[.19,.79,-.573]:[.3,.79,-.61])
  const {wind,strike,through,relax,active}=strokePhase(stroke,tick)
  if(!stroke||!active)return {wrist:ready,axis:poised}
  const goal=stroke.local??(stroke.serve?[.022,1.017-low,-.521]:[.45,1.56-low,-.69]) as Vec
  const high=ease((goal[1]+low-1.28)/.62),back=goal[0]<-.075,turn=back?-1:1
  const diff=delta(goal,shoulder),d=Math.max(norm(diff),.05),dir=mul(diff,1/d)
  const arm=.48+.075*ease((d-.84)/.23)
  const along=clamp((d*d+arm*arm-length*length)/(2*d),-.12,arm)
  const out:Vec=[.87*turn,-.63,.09]
  const bend=unit(vadd(out,dir,-dot(out,dir)))
  const instant=vadd(vadd(shoulder,dir,along),bend,Math.sqrt(arm*arm-along*along))
  const direction=unit(delta(goal,instant))
  const pull=vadd(shoulder,[back?-.35:.347,-.329+.54*high,back?-.29:.084])
  const axis=unit([turn*.63,-.68+1.5*high,.47])
  const finish=vadd(shoulder,[-.225*turn,.24-.54*high,-.367])
  const whip=unit([-.79*turn,.48-.87*high,-.38])
  return {
    wrist:lerp(lerp(lerp(lerp(ready,pull,wind),instant,strike),finish,through),ready,relax),
    axis:unit(lerp(lerp(lerp(lerp(poised,axis,wind),direction,strike),whip,through),poised,relax))
  }
}

// Point local +Y along the shaft, then turn the strings (+Z) towards
// the incoming shuttle. The second rotation stays about the shaft.
function frame(axis:Vec,normal:Vec,twist:number):Quat{
  const [x,y,z]=axis,s=Math.hypot(x,z,1+y)
  const q:Quat=s<1e-6?[1,0,0,0]:[z/s,0,-x/s,(1+y)/s]
  const [i,j,k,w]=q
  const [side,,front]=rotateBy(normal,[-i,-j,-k,w])
  return composeQ(q,yawQ(twist+Math.atan2(side,front)))
}
export function racketPose(height:number,tick:number,stroke:BadmintonStroke|undefined,serving:boolean,
  low:number,turn:number,practice:boolean,grip=racketGrip(height)){
  const shaft=delta(racketBed(height),grip)
  const shoulder:Vec=[.195,1.35-low*.569,-.01-low*.09]
  const {wrist,axis}=racketArm(shoulder,stroke,tick,serving,palm+norm(shaft),low*.569,practice)
  const normal:Vec=practice&&stroke?.shot==='clear'?[0,1,-.16]:[0,.13,-1]
  let q=frame(axis,normal,turn)
  if(shaft[0]||shaft[2]){
    // Re-centre an offset custom handle without displacing the strings.
    const [x,y,z]=unit(shaft),s=Math.hypot(x,1+y,z)
    q=composeQ(q,[-z/s,0,x/s,(1+y)/s])
  }
  return poseAtGrip(vadd(wrist,axis,palm),q,grip)
}
