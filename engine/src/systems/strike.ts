// SPDX-License-Identifier: MIT
// A single actor-space strike, shared by the 90 Hz sweep and the rig.
// +Y up, -Z forward. The point is inside the knuckles or the toe box,
// not at the wrist, ankle, tip of an imaginary ray or target's centre.
import type {Vec} from '../content/schema'
import {strikeTake,stroke} from './strikeTrack'
import {clamp,forward,right,vadd} from '../kernel/math'

export type StrikeKind='punch'|'kick'
export type Aim={yaw:number;x:number;y:number;step:number}
export type StrikeFrame={kind:StrikeKind;side:-1|1;phase:number;aim?:Aim;stop?:number;chained?:boolean;combo?:number;surface?:Vec}
export const PUNCH_TICKS=44,PUNCH_HIT=11,KICK_TICKS=54,KICK_HIT=17
export const COMBO_WINDOW=96,FLOP_TICKS=225
// A landed contact spans draws at 30 Hz. Only the striking chain and
// receiving pose dwell. Ball flight and the rest of campus continue.
export const CONTACT_TICKS=4
export const meleeDuration=(kind:StrikeKind)=>kind==='kick'?KICK_TICKS:PUNCH_TICKS
export const meleeCooldown=(kind:StrikeKind)=>kind==='kick'?30:19
export const peakTick=(kind:StrikeKind)=>kind==='kick'?KICK_HIT:PUNCH_HIT
export const strikeRadius=(kind:StrikeKind)=>kind==='kick'?.089:.048
export const windTicks=(kind:StrikeKind)=>kind==='kick'?6:4
export function smooth(x:number){
  const u=clamp(x)
  return u*u*(3-2*u)
}
export const stepProgress=(kind:StrikeKind,t:number)=>smooth(t/peakTick(kind))
const mix=(a:number,b:number,u:number)=>a+(b-a)*u

// A combo can outlive its animation. Clip selection stays authoritative
// while the renderer only skips the lift if it holds the preceding pose.
export function strikePose(f:StrikeFrame,continuing=f.chained??((f.combo??1)>1)){
  const {kind,side,aim}=f,kick=kind==='kick',span=meleeDuration(kind),peak=peakTick(kind)
  const age=f.phase*span,stop=f.stop??peak,wind=windTicks(kind)
  // Arrest at first contact. A short hold keeps the contact legible even
  // at 30 fps. The return folds the elbow/knee before lowering the guard.
  const release=f.stop===undefined?stop+1:Math.ceil(stop)+CONTACT_TICKS-1
  const y=aim?.y??(kick?.86:1.32)
  const low=clamp(kick?(.86-y)/.68:(1.28-y)/.60)
  const chained=f.chained??((f.combo??1)>1)
  const c=strikeTake(kind,side,y,chained)
  const retreat=kick?17:side>0?16:12
  const back=smooth((age-release)/retreat)
  const settle=smooth((age-release-retreat)/Math.max(1,span-release-retreat))
  const u=clamp((Math.min(age,stop)-wind)/(peak-wind))
  const prep=smooth(Math.min(age,stop)/wind)
  const path=stroke(c,side,prep,u,back,settle)
  const drive=.78*path.extent+.22*smooth(u)*(1-back)
  const thrust=clamp(drive)
  const raise=continuing?1:smooth(age/Math.min(stop,kick?9:7.5))
  const env=raise*(1-smooth((age-span*.51)/(span*.49)))
  const fold=smooth(Math.min(age,stop)/(wind+1))*(1-smooth((age-release-1)/(kick?17:12)))
  const chamber=kick?clamp((.60+.40*path.knee)*fold+.31*thrust):fold
  const x=aim?.x??side*(kick?.055:.045)
  const reach=kick?.995-.215*low:.829-.02*low
  const point:Vec=kick?[
    mix(side*.125,x,thrust)+path.dx*.57,
    mix(.135+(.35-.235*low)*chamber,y,thrust)+path.dy*(.52-.34*low)*chamber,
    -mix(.125+.248*chamber,reach,thrust)
  ]:[
    mix(side*.164,x,thrust)+path.dx*.78,
    mix(1.33-.27*low*chamber,y,thrust)+path.dy*.65,
    -mix(.272+(side<0?.074:-.045)*chamber,reach,thrust)
  ]
  return {age,thrust,env,chamber,low,point,back,prep,path,clip:c.clip,continuing}
}

export function toWorld(p:Vec,yaw:number,local:Vec):Vec{
  const q=vadd(vadd(p,right(yaw),local[0]),forward(yaw),-local[2])
  q[1]+=local[1]
  return q
}
