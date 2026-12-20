// SPDX-License-Identifier: MIT
// Passenger service inspired by FeiYi-od's Zijing-04 preview (PR #35).
// The stop positions here are in the live campus, not the demo oval.
import type {World} from '../kernel/world'
import type {Vec} from '../content/schema'
import {HZ,rest,type Motion,type Vehicle} from '../kernel/protocol'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {clearance,steerCurve,pursuitCurve} from './driveLane'

import {services,lanes,nextStation} from './shuttleLines'
export {services,nextStation} from './shuttleLines'
const paths=new Map([...services].map(([id,line])=>[id,lanes(line)]))

export type Service={
  initial:boolean;turnback?:'out'|'back'|'exit';stop:number;segment:number;phase:'boarding'|'driving'|'braking'|'blocked'|'paused'
  departAt?:number;guestAt?:number;pickup?:number
  since:number;seat:string;cause:number;exit:boolean
  throttle:number;turn:number;brake:boolean;halt:number
}
export type Signal=(type:string,host:string,target:string,data:Record<string,unknown>,cause:number)=>void
export const boardTicks=3*HZ,changeTicks=6*HZ
export function stopAt(id:string,p:Vec,yaw:number){
  const line=services.get(id)
  if(!line)return
  const legs=paths.get(id)!
  const i=line.stops.findIndex(({at,turnback},k)=>{
    if(plane(p,at)>=4||Math.abs(p[1]-at[1])>=2)return false
    const incoming=legs[(k+legs.length-1)%legs.length]
    const heading=turnback!==undefined?look(incoming.at(-2)!,at):look(at,legs[k][1])
    return Math.abs(wave(heading-yaw))<.34
  })
  if(i!==-1)return {line,i}
}
// A route belongs to its chassis. The player is just one possible passenger.
export function startService(w:World,id:string,cause:number){
  const v=w.state.vehicles[id],stop=stopAt(id,w.physics.p(id),v.yaw)
  if(!stop||!w.defs.get(id)?.ride?.cabin)return
  const tick=w.state.tick
  const seat=guestSeat(w,id)
  if(!seat)return
  v.service={initial:true,segment:0,stop:stop.i,seat,phase:'boarding',since:tick,exit:false,cause,
    guestAt:tick+4*HZ,departAt:tick+20*HZ,throttle:0,turn:0,brake:true,halt:0}
}
function guestSeat(w:World,id:string){
  const slots=w.defs.get(id)!.seat!.slots
  const player=w.actor.seated?.slot??w.actor.transition?.id
  const here=slots.find(s=>id+'.'+s.id===player)
  return slots.find(s=>s.entry&&s.at[0]<0&&s.at[2]>0&&(!here||Math.abs(here.at[2]-s.at[2])>.6)&&!s.yaw)?.id
}
export function boardService(w:World,id:string){
  const v=w.state.vehicles[id],s=v.service
  if(!s)return
  const tick=w.state.tick
  v.lastUsed=tick
  if(s.phase==='boarding'){
    if(s.pickup===s.stop)delete s.pickup
    if(s.initial&&s.guestAt&&tick<=s.guestAt)s.guestAt=tick
    const ready=s.initial?(s.guestAt??s.since)+boardTicks:s.since+changeTicks
    s.departAt=Math.max(ready,tick+HZ)
  }
  return nextStation(services.get(id)!,s.stop).name
}
export function requestPickup(id:string,s:Service,p:Vec,tick:number){
  const stops=services.get(id)!.stops
  const k=stops.reduce((best,b,i)=>plane(b.at,p)<plane(stops[best].at,p)?i:best,0)
  s.pickup=k
  if(s.phase==='boarding'&&s.stop===k)s.departAt=Math.max(s.departAt??0,tick+20*HZ)
  return stops[k]
}
export function journey(id:string,s:Service){
  const line=services.get(id)!,{stops,name}=line
  const stop=stops[s.stop].name,next=nextStation(line,s.stop).name
  const moving=s.phase==='driving'||s.phase==='braking'
  return {name,stop,next,moving,pickup:s.pickup===undefined?undefined:stops[s.pickup].name,label:s.phase==='paused'?'临时停靠':s.exit?'正在停车':s.phase==='blocked'?'前方受阻，可下车':
    moving?'下一站 · '+next:stop+' · 开往'+next,
    action:s.exit?'停车中':moving?'请求下车':'下车'}
}
function previous(id:string,s:Service){
  const count=services.get(id)!.stops.length
  return (s.stop+count-1)%count
}
// Shared by the view, belts and Agent API. Boarding follows the simulation clock.
export function manifest(id:string,s:Service,tick:number){
  const age=(tick-s.since)/HZ,link=s.phase==='boarding',arrived=link&&!s.initial
  const riding=!link
  const change=arrived?3:((s.guestAt??s.since)-s.since)/HZ
  const driver={id:id+'.driver',seat:'00',progress:1}
  const riders:{id:string;seat:string;progress:number;leaving:boolean}[]=[]
  if(arrived&&age<2.8)riders.push({id:id+'.rider.'+previous(id,s),seat:s.seat,progress:1-clamp((age-.25)/2.55),leaving:true})
  if(riding||link&&age>=change)riders.push({id:id+'.rider.'+s.stop,seat:s.seat,progress:riding?1:clamp((age-change)/2.55),leaving:false})
  return {driver,riders}
}
export function validService(id:string,v:Vehicle,tick:number,player?:string){
  const s=v.service,line=services.get(id)
  if(!s||!line||v.coast||v.fall||!Number.isSafeInteger(s.stop)||s.stop<0||s.stop>=line.stops.length)return false
  return typeof s.initial==='boolean'&&['boarding','driving','braking','blocked','paused'].includes(s.phase)&&
    (s.pickup===undefined||Number.isSafeInteger(s.pickup)&&s.pickup>=0&&s.pickup<line.stops.length)&&
    (s.departAt===undefined||Number.isSafeInteger(s.departAt)&&s.departAt>=s.since&&s.departAt<=tick+20*HZ)&&
    (s.guestAt===undefined||s.initial&&s.phase==='boarding'&&Number.isSafeInteger(s.guestAt)&&s.guestAt>=s.since&&s.guestAt<=tick+4*HZ)&&
    (!s.exit||!!player)&&
    (s.turnback===undefined||line.stops[s.stop].turnback!==undefined&&['out','back','exit'].includes(s.turnback))&&
    (s.phase!=='boarding'||!s.segment&&!s.turnback&&!s.exit)&&
    Number.isSafeInteger(s.segment)&&s.segment>=0&&s.segment<=line.stops[s.stop].via.length&&
    Number.isSafeInteger(s.since)&&s.since>=0&&s.since<=tick&&Number.isSafeInteger(s.cause)&&s.cause>0&&
    typeof s.seat==='string'&&id+'.'+s.seat!==player&&typeof s.exit==='boolean'&&typeof s.brake==='boolean'&&
    Number.isFinite(s.throttle)&&s.throttle>=-.4&&s.throttle<=1&&Number.isFinite(s.turn)&&Math.abs(s.turn)<=1&&
    Number.isSafeInteger(s.halt)&&s.halt>=0&&s.halt<=tick&&(!v.speed||s.phase==='driving'||s.phase==='braking')
}
// Supply ordinary controls to the same axle, tyre, clearance and collision
// simulation used by the player. No warp, navigation pins or camera control.
export function dispatch(w:World,id:string,s:Service,emit:Signal):Motion|undefined{
  const v=w.state.vehicles[id],line=services.get(id)!,tick=w.state.tick
  const current=line.stops[s.stop],next=nextStation(line,s.stop)
  const player=w.actor.seated?.host===id
  const target=player?'player':id+'.driver'
  const boarding=w.actor.transition?.host===id
  if(s.phase==='paused'||s.phase==='blocked'){
    if(boarding||tick<(s.departAt??s.since+2*HZ))return
    if(s.phase==='blocked'){
      if((tick-s.since)%30||clearance(w,id,s.turnback==='back',0,1)<1)return
    }
    delete s.departAt
    s.phase='driving';s.halt=0;s.since=tick
  }
  if(s.phase==='boarding'){
    const age=tick-s.since
    if(s.initial&&s.guestAt&&tick<=s.guestAt&&boarding)s.seat=guestSeat(w,id)??s.seat
    if(!s.initial&&age===Math.ceil(2.8*HZ))emit('shuttle.alighted',id,id+'.rider.'+previous(id,s),{seat:s.seat,stop:current.name},s.cause)
    const enter=s.initial?(s.guestAt??s.since):s.since+3*HZ
    if(tick===enter+Math.ceil(2.55*HZ))emit('shuttle.boarded',id,id+'.rider.'+s.stop,{seat:s.seat,stop:current.name},s.cause)
    if(boarding||tick<(s.departAt??s.since+(s.initial?boardTicks:changeTicks)))return
    if(s.pickup===s.stop)delete s.pickup
    delete s.departAt;delete s.guestAt
    s.phase='driving';s.since=tick
    if(current.turnback!==undefined)s.turnback='out'
    emit('shuttle.departed',id,target,{stop:current.name,next:next.name,initial:s.initial},s.cause)
  }
  const p=w.physics.p(id),rem=plane(p,next.at),speed=Math.abs(v.speed)
  if(rem<.48||s.exit)s.phase='braking'
  if(s.phase==='braking'){
    s.brake=true;s.throttle=s.turn=0
    if(speed)return {...rest(),brake:true}
    delete v.engine;delete v.axles
    if(s.exit){
      s.phase='paused';s.since=tick;s.departAt=tick+3*HZ;s.halt=0
      return
    }
    s.initial=false;s.since=tick;s.stop=(s.stop+1)%line.stops.length;s.segment=0;s.halt=0
    s.phase='boarding'
    s.departAt=tick+(s.pickup===s.stop?20*HZ:changeTicks)
    emit('shuttle.arrived',id,target,{stop:next.name,next:nextStation(line,s.stop).name},s.cause)
    return
  }
  if(speed>.08)s.halt=0
  else if(!s.halt)s.halt=tick
  if(s.halt&&tick-s.halt>3*HZ&&!speed){
    s.phase='blocked';s.since=tick;s.brake=true;delete v.engine;delete v.axles
    emit('shuttle.blocked',id,target,{next:next.name},s.cause)
    return
  }
  if(s.turnback){
    // Three-point turn at the terminus. Stop before each change in direction
    // and sweep the rear of the bus when reversing.
    const angle=wave(v.yaw-(current.turnback??0))
    if(s.turnback==='out'&&angle>1.07)s.turnback='back'
    if(s.turnback==='back'&&angle>1.86)s.turnback='exit'
    const reverse=s.turnback==='back'
    if(s.turnback==='exit'&&angle>2.65)delete s.turnback
    const gap=clearance(w,id,reverse,.16,speed)
    const brake=reverse?v.speed>0:v.speed<0
    s.brake=brake||gap<.44
    s.throttle=reverse?-.28:.25
    s.turn=reverse?1:-1
    return {...rest(),forward:s.throttle,right:s.turn,brake:s.brake}
  }
  if((tick-s.since)%5===0){
    const spec=w.defs.get(id)!.ride!,rear=vadd(p,forward(v.yaw),-spec.rearHub![2])
    const path=paths.get(id)![s.stop]!
    const follow=steerPath(path,s.segment,rear,speed)
    s.segment=follow.segment
    const {aim,bend}=follow
    const curve=pursuitCurve(wave(look(rear,aim)-v.yaw),plane(rear,aim))
    const right=steerCurve(spec,speed,curve)
    const gap=clearance(w,id,false,curve,speed)
    const wanted=Math.min(line.speed,bend>.6?3.2:bend>.22?4.8:Infinity,
      Math.sqrt(2.4/Math.max(.01,Math.abs(curve))),Math.sqrt(3.6*Math.max(0,rem-.24)),Math.sqrt(4*Math.max(0,gap-.65)))
    s.turn=right;s.throttle=wanted/spec.maxSpeed;s.brake=speed>wanted+.18||!wanted
  }
  return {...rest(),forward:s.throttle,right:s.turn,brake:s.brake}
}

// Only advance along the current leg. A nearest-point search on the whole
// line can jump to the return lane at a crossing or skip an entire stop.
function steerPath(path:Vec[],segment:number,rear:Vec,speed:number){
  let q:Vec
  for(;;){
    const a=path[segment],b=path[segment+1],d=delta(b,a),l=plane(a,b)
    const t=((rear[0]-a[0])*d[0]+(rear[2]-a[2])*d[2])/(l*l)
    q=vadd(a,d,clamp(t))
    if(segment+2>=path.length)break
    if(t<1&&plane(rear,b)>1){
      const to=delta(path[segment+2],b),r=delta(rear,b)
      const past=(to[0]*r[0]+to[2]*r[2])/plane(b,path[segment+2])
      if(past<=0||plane(q,b)>5||past<plane(q,b))break
    }
    segment++
  }
  let left=4.3+speed*.23,run=0,bend=0,aim=path.at(-1)!
  for(let i=segment+1;i<path.length;i++){
    const b=path[i],d=plane(q,b)
    if(left>0&&d>=left)aim=vadd(q,delta(b,q),left/d)
    left-=d;run+=d
    if(run>Math.max(10,speed*2.4)||i===path.length-1)break
    bend=Math.max(bend,Math.abs(wave(look(path[i-1],b)-look(b,path[i+1]))))
    q=b
  }
  return {segment,aim,bend}
}
