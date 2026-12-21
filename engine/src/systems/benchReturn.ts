// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import {transferSample,type SeatLocation} from './transfer'

/** The athlete owns one bench. Save the start of a walk, not a render
 * frame or an elapsed wall time. A camera cut or reload cannot skip it. */
export type BenchReturn={
  seat:string;from:Vec;since:number;cause:number;declined:boolean
  // Cancelling while still rising reverses contact, never snaps to feet.
  rise?:number;yaw?:number;stride?:number
}
export type CourtEntry={lane:1|-1;rematch?:Vec;manualLook?:true}
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const rise=70,sit=73,reach=19
export const liftTicks=reach+rise
const approach=(s:SeatLocation)=>vadd(s.p,forward(s.yaw),.69)

function contact(seat:SeatLocation,age:number,leaving:boolean){
  const via=approach(seat),duration=leaving?rise:sit
  const frame=transferSample({kind:leaving?'stand':'sit',id:seat.slot,host:seat.host,walk:via,via,dock:seat.p,side:1,
    yaw:seat.yaw,initialYaw:seat.yaw,initialPitch:0,reversing:false,duration,index:clamp(age-(leaving?reach:0),0,duration)})
  return {p:frame.p,yaw:seat.yaw,speed:0,contact:frame.dock,stage:frame.stage,
    stowed:leaving?1-smooth((age-3)/48):smooth((age-28)/62),nod:0}
}
function timing(from:Vec,to:Vec,pace:number){
  const distance=plane(from,to)
  const ramp=Math.min(.38,Math.sqrt(distance/pace))
  const duration=distance/pace+ramp
  const swivel=distance<.1?0:.42
  return {distance,ramp,duration,swivel,ticks:Math.ceil(HZ*(swivel+duration+.34))}
}
function stride(from:Vec,to:Vec,before:number,after:number,pace:number,age:number){
  const {distance,ramp,duration,swivel}=timing(from,to,pace)
  const seconds=age/HZ
  const t=clamp(seconds-swivel,0,duration),tail=duration-t
  // Integrated trapezoidal velocity. Feed its actual derivative to the
  // gait so feet slow down before the last planted turn.
  const run=ramp===0?0:t<ramp?t*t/(2*ramp):tail<ramp?duration-ramp-tail*tail/(2*ramp):t-ramp/2
  const speed=ramp?pace*clamp(Math.min(t,tail)/ramp):0
  const heading=distance<.1?after:look(from,to)
  const face=before+wave(heading-before)*smooth(seconds/.51)
  const yaw=wave(face+wave(after-face)*smooth((seconds-swivel-duration+.21)/.55))
  const p=vadd(from,delta(to,from),distance?clamp(run*pace/distance):1)
  return {p,yaw,speed,contact:0,stage:0,stowed:0,nod:0}
}
const back=1.61,onto=1.87
export function benchDuration(r:BenchReturn,seat:SeatLocation){
  if(r.declined)return HZ
  if(r.rise!==undefined)return r.rise+Math.round(.34*HZ)
  return timing(r.from,approach(seat),back).ticks+sit+Math.round(HZ*.36)
}
export function benchMotion(r:BenchReturn,seat:SeatLocation,tick:number){
  const age=Math.max(0,tick-r.since)
  if(r.declined)return {p:seat.p,yaw:seat.yaw,speed:0,contact:1,stage:1,
    stowed:1,nod:Math.sin(Math.PI*smooth(age/(HZ*.85)))}
  if(r.rise!==undefined)return contact(seat,r.rise-age,true)
  const via=approach(seat),settle=timing(r.from,via,back).ticks
  return age<settle?stride(r.from,via,r.yaw??seat.yaw,seat.yaw,back,age):contact(seat,age-settle,false)
}
export function receivingSpot([x,y,z]:Vec):Vec{return [x+4.1,y,z-1.05]}
export function entryMotion(entry:CourtEntry,seat:SeatLocation,center:Vec,age:number){
  if(!entry.rematch&&age<liftTicks)return {...contact(seat,age,true),ready:false}
  const from=entry.rematch??approach(seat),to=receivingSpot(center)
  const t=Math.max(0,age-(entry.rematch?0:liftTicks))
  const pace=entry.rematch?2.33:onto
  const motion=stride(from,to,seat.yaw,Math.PI/2,pace,t)
  return {...motion,ready:t>=timing(from,to,pace).ticks}
}
