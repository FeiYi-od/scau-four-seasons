// SPDX-License-Identifier: MIT
// Passenger service inspired by FeiYi-od's Zijing-04 preview (PR #35).
// The stop positions here are in the live campus, not the demo oval.
import type {World} from '../kernel/world'
import type {Vec} from '../content/schema'
import {HZ,rest,type Motion,type Vehicle} from '../kernel/protocol'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {clearance,steerCurve,pursuitCurve} from './driveLane'

import {clearQueue,stepOut,openDoor,walkToDoor,guestTicks,slideTicks,type Relief} from './shuttleFoot'
import {services,nextStation} from './shuttleLines'
import {joinApproach,serviceRange,serviceLanes as paths} from './shuttleCall'
export {services,nextStation} from './shuttleLines'

export type Service={
  initial:boolean;turnback?:'out'|'back'|'exit';stop:number;segment:number;phase:'boarding'|'driving'|'braking'|'blocked'|'paused'
  departAt?:number;guestAt?:number;pickup?:number;callAt?:number;drop?:number
  hail?:{at:Vec;tick:number};door?:Vec;doorYaw?:number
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
  openDoor(w,id)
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
  delete s.pickup;delete s.callAt
  if(s.hail){
    delete s.hail
    if(s.phase==='paused')s.departAt=tick+HZ
  }
  if(s.phase==='boarding'){
    // An early boarder can shorten the wait, never the walk from the
    // queue to the step. Advancing a stride in progress would pop a guest.
    if(s.initial&&s.guestAt)s.guestAt=Math.min(s.guestAt,tick+walkToDoor)
    const ready=s.initial?(s.guestAt??s.since)+boardTicks:s.since+changeTicks
    s.departAt=Math.max(ready,tick+HZ)
  }
  return nextStation(services.get(id)!,s.stop).name
}
/** Stops use chassis centres. Route walkers to the open passenger side, so
 * someone waiting exactly on the marker never blocks the bus they called. */
export function platform(id:string,index:number){
  const at=services.get(id)?.stops[index]?.platform
  return at?[...at] as Vec:undefined
}
export function nearestStation(id:string,p:Vec){
  const stops=services.get(id)!.stops
  return stops.reduce((best,b,i)=>plane(b.at,p)<plane(stops[best].at,p)?i:best,0)
}
// A reservation made across campus stays valid while walking to the
// stop. Do not exhaust the dwell time on a passenger still a kilometre away.
export function enRoute(id:string,s:Service,p:Vec){
  return s.callAt!==undefined&&s.pickup!==undefined&&plane(p,services.get(id)!.stops[s.pickup].platform)>52
}
export function cancelPickup(s:Service,tick:number){
  if(s.phase==='boarding'&&s.pickup===s.stop&&!s.initial){
    s.departAt=Math.max(s.since+changeTicks,tick+HZ)
  }
  delete s.pickup;delete s.callAt
  if(s.hail){
    if(s.phase==='paused')s.departAt=tick+HZ
    if(s.phase==='braking')s.phase='driving'
    delete s.hail
  }
}
export function requestPickup(id:string,s:Service,p:Vec,tick:number,index?:number){
  const k=index??nearestStation(id,p)
  const stops=services.get(id)!.stops
  if(s.pickup!==k)cancelPickup(s,tick)
  s.pickup=k
  if(index!==undefined)s.callAt??=tick
  if(s.phase==='boarding'&&s.stop===k&&!enRoute(id,s,p)){
    delete s.callAt
    s.departAt=Math.max(s.departAt??0,tick+20*HZ)
  }
  return stops[k]
}
/** ETA uses the remaining lane, not a straight line to the bus. Times are
 * simulation seconds, unaffected by the decorative accelerated wall clock. */
export function approaching(id:string,s:Service,at:Vec,index:number,tick:number){
  const route=paths.get(id)!,line=services.get(id)!
  const here=s.phase==='boarding'
  const stopped=here&&index===s.stop
  const departure=here?Math.max(0,((s.departAt??tick)-tick)/HZ):0
  if(stopped)return {stops:0,metres:0,seconds:0,departure}
  const stops=(index-s.stop+route.length)%route.length||route.length
  let metres=0
  for(let i=0;i<stops;i++){
    const leg=route[(s.stop+i)%route.length]
    let last=i?leg[0]:at
    for(let j=(i?0:s.segment)+1;j<leg.length;j++){
      metres+=plane(last,leg[j]); last=leg[j]
    }
  }
  // Allow for braking and the exchange between trips. Do not promise an
  // arrival time when the driver is stopped behind an obstacle.
  const seconds=s.phase==='blocked'?undefined:departure+metres/(line.speed*.89)+(stops-1)*changeTicks/HZ+stops*4
  return {stops,metres,seconds,departure}
}
export function journey(id:string,s:Service){
  const line=services.get(id)!,{stops,name}=line
  const stop=stops[s.stop].name,next=nextStation(line,s.stop).name
  const moving=s.phase==='driving'||s.phase==='braking'
  return {name,stop,next,moving,...s.drop!==undefined&&{drop:stops[s.drop].name},...s.hail&&{hail:[...s.hail.at]},pickup:s.pickup===undefined?undefined:stops[s.pickup].name,label:s.hail?(s.phase==='paused'?'路边等候':'正在靠站'):s.phase==='paused'?'临时停靠':s.exit?'正在停车':s.phase==='blocked'?'前方受阻，可下车':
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
/** During an interrupted mount the original driver is still on duty.
 * Move control only once the player is seated. Keep both the door animation
 * and the current commuter's identity when a handover overlaps a stop. */
export function borrowWheel(w:World,id:string){
  const v=w.state.vehicles[id],s=v.service,tick=w.state.tick
  if(!s)return
  const {seat,stop}=s,r=manifest(id,s,tick).riders[0]
  const c=v.curb??={walking:[],vacant:[]}
  const relief:Relief=c.relief={seat,stop}
  if(r){
    relief.guest={rider:r.leaving?previous(id,s):stop,leaving:r.leaving,
      since:Math.max(0,tick-Math.round((r.leaving?1-r.progress:r.progress)*2.55*HZ))}
  }
  delete v.service
}

/** If we stopped in the original bay, let the driver slide back and
 * depart normally. Else wait for an unloaded, unseen vehicle before
 * resuming on the surveyed lane, including after a manual detour. */
export function returnWheel(w:World,id:string,onDuty:()=>number,request=false){
  const v=w.state.vehicles[id],r=v.curb?.relief,a=w.actor,tick=w.state.tick
  if(!r)return
  if(v.speed||v.coast||v.fall||a.riding===id||a.transition?.host===id||a.seated?.host===id){
    delete r.returning
    return
  }
  if(!request&&r.returning===undefined&&tick%45)return
  const p=w.physics.p(id)
  if(stopAt(id,p,v.yaw)?.i===r.stop&&(!r.guest||!r.guest.leaving&&tick-r.guest.since>=guestTicks)){
    r.returning??=tick
    if(tick-r.returning<slideTicks)return
    startService(w,id,onDuty())
    if(!v.service)return
    if(r.guest){
      const s=v.service
      s.seat=r.seat
      s.guestAt=s.since=tick-guestTicks
      s.departAt=tick+changeTicks
      openDoor(w,id)
    }
  }else{
    delete r.returning
    if(plane(p,a.p)<serviceRange+9)return
    const s:Service={initial:false,stop:r.stop,seat:r.seat,phase:'paused',exit:false,
      segment:0,since:tick,cause:0,brake:true,turn:0,throttle:0,halt:0,
      pickup:(r.stop+1)%services.get(id)!.stops.length}
    if(!joinApproach(w,id,s,Infinity))return
    delete s.pickup
    s.cause=onDuty()
    v.service=s
  }
  delete v.curb!.relief
}

export function validService(id:string,v:Vehicle,tick:number,player?:string){
  const s=v.service,line=services.get(id)
  if(!s||!line||v.coast||v.fall||!Number.isSafeInteger(s.stop)||s.stop<0||s.stop>=line.stops.length)return false
  return typeof s.initial==='boolean'&&['boarding','driving','braking','blocked','paused'].includes(s.phase)&&
    (s.pickup===undefined||Number.isSafeInteger(s.pickup)&&s.pickup>=0&&s.pickup<line.stops.length)&&
    (s.door===undefined?s.doorYaw===undefined:s.phase==='boarding'&&Array.isArray(s.door)&&s.door.length===3&&
      s.door.every(Number.isFinite)&&plane(s.door,line.stops[s.stop].at)<10&&Number.isFinite(s.doorYaw))&&
    (s.callAt===undefined||s.pickup!==undefined&&Number.isSafeInteger(s.callAt)&&s.callAt>=0&&s.callAt<=tick)&&
    (s.drop===undefined||!!player&&Number.isSafeInteger(s.drop)&&s.drop>=0&&s.drop<line.stops.length)&&
    (s.hail===undefined||!!s.hail&&s.pickup===undefined&&!s.exit&&!player&&s.phase!=='boarding'&&!s.turnback&&
      Number.isSafeInteger(s.hail.tick)&&s.hail.tick>=0&&s.hail.tick<=tick&&Array.isArray(s.hail.at)&&
      s.hail.at.length===3&&s.hail.at.every(Number.isFinite))&&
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
// simulation used by the player. Even a dispatched service drives the
// final approach, brakes, takes passengers and departs under its own power.
export function dispatch(w:World,id:string,s:Service,emit:Signal):Motion|undefined{
  const v=w.state.vehicles[id],line=services.get(id)!,tick=w.state.tick
  if(s.callAt!==undefined&&s.pickup!==undefined&&tick>s.callAt&&(tick-s.callAt)%45===0&&!enRoute(id,s,w.actor.p)){
    const {metres}=approaching(id,s,w.physics.p(id),s.pickup,tick)
    if(!metres&&s.phase==='boarding')requestPickup(id,s,w.actor.p,tick,s.pickup)
    else if(metres<=148)delete s.callAt
    else{
      const joined=joinApproach(w,id,s,metres)
      if(joined)emit('shuttle.approaching',id,'player',joined,s.cause)
    }
  }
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
    if(s.phase==='paused')delete s.hail
    s.phase='driving';s.halt=0;s.since=tick
  }
  if(s.phase==='boarding'){
    const age=tick-s.since
    if(s.initial&&s.guestAt&&tick<=s.guestAt&&boarding){
      if(w.actor.transition?.kind==='mount')s.guestAt=Math.min(s.guestAt,tick+walkToDoor)
      const slot=guestSeat(w,id)
      if(slot&&slot!==s.seat){s.seat=slot;openDoor(w,id)}
    }
    if(!s.initial&&age===Math.ceil(2.8*HZ)){
      stepOut(w,id,previous(id,s),s.seat)
      emit('shuttle.alighted',id,id+'.rider.'+previous(id,s),{seat:s.seat,stop:current.name},s.cause)
    }
    const enter=s.initial?(s.guestAt??s.since):s.since+3*HZ
    if(tick===enter)clearQueue(w,id,s.stop)
    if(tick===enter+Math.ceil(2.55*HZ))emit('shuttle.boarded',id,id+'.rider.'+s.stop,{seat:s.seat,stop:current.name},s.cause)
    if(boarding||tick<(s.departAt??s.since+(s.initial?boardTicks:changeTicks)))return
    if(s.pickup===s.stop&&!enRoute(id,s,w.actor.p)){
      delete s.pickup;delete s.callAt
    }
    delete s.departAt;delete s.guestAt;delete s.door;delete s.doorYaw
    s.phase='driving';s.since=tick
    if(current.turnback!==undefined)s.turnback='out'
    emit('shuttle.departed',id,target,{stop:current.name,next:next.name,initial:s.initial},s.cause)
  }
  const p=w.physics.p(id),speed=Math.abs(v.speed)
  const rem=plane(p,s.hail?.at??next.at)
  // The projected point can be slightly lateral to the front axle. Test
  // progress along the lane as well, so a late wave never causes a U-turn.
  const close=s.hail&&((s.hail.at[0]-p[0])*Math.sin(v.yaw)+(s.hail.at[2]-p[2])*Math.cos(v.yaw)>-.43||
    speed===0&&rem<4.7)
  if(rem<.48||s.exit||close)s.phase='braking'
  if(s.phase==='braking'){
    s.brake=true;s.throttle=s.turn=0
    if(speed)return {...rest(),brake:true}
    delete v.engine;delete v.axles
    if(s.hail){
      s.phase='paused';s.since=tick;s.departAt=tick+20*HZ;s.halt=0
      emit('shuttle.halted',id,'player',{p},s.cause)
      return
    }
    if(s.exit){
      s.phase='paused';s.since=tick;s.departAt=tick+3*HZ;s.halt=0
      return
    }
    s.initial=false;s.since=tick;s.stop=(s.stop+1)%line.stops.length;s.segment=0;s.halt=0
    s.phase='boarding';openDoor(w,id)
    const waiting=s.pickup===s.stop&&!enRoute(id,s,w.actor.p)
    if(waiting)delete s.callAt
    s.departAt=tick+(waiting?20*HZ:changeTicks)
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
