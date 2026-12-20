// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {HZ,type Vehicle} from '../kernel/protocol'
import type {World} from '../kernel/world'
import {screened} from './community/screen'
import {toVehicle} from './riding'
import {serviceLanes,serviceRange} from './shuttleCall'
import {services} from './shuttleLines'

/** The queue, the seat animation and the departing pedestrian share an
 * identity. Foot traffic survives the departure of the vehicle and a save.
 * Only nearby stations need a representation. No simulated rigid bodies
 * or terrain loads for the rest of the loop. */
export type Commuter={rider:number;p:Vec;yaw:number;dir:number;since:number;to:Vec;until:number;steps:number;hidden?:number}
// The player can borrow the wheel without despawning the crew. Keep the
// relief driver on the front bench until the parked shuttle can rejoin.
// No second timetable, vehicle identity, or off-screen copy of the bus.
export type Relief={
  stop:number;seat:string
  guest?:{rider:number;since:number;leaving:boolean}
  returning?:number
}
export const reliefSlot='s01'
export const slideTicks=HZ
export const guestTicks=Math.ceil(2.55*HZ)

export function reliefManifest(id:string,r:Relief,tick:number){
  const g=r.guest,phase=g?clamp((tick-g.since)/(2.55*HZ)):0
  return {driver:{id:id+'.driver',seat:reliefSlot,progress:1},riders:g?[{
    id:id+'.rider.'+g.rider,seat:r.seat,leaving:g.leaving,progress:g.leaving?1-phase:phase
  }]:[]}
}
export type PlatformTraffic={vacant:number[];walking:Commuter[];relief?:Relief}
export const walkLimit=serviceRange-2
export const walkToDoor=Math.ceil(HZ*1.86)

export function waitPoint(id:string,k:number){
  const stops=services.get(id)!.stops,at=stops[k].at,leg=serviceLanes.get(id)![(k+stops.length-1)%stops.length]
  const yaw=look(leg.at(-2)!,at)
  const p=stops[k].waiting
  return {p,yaw:wave(yaw+2.57)}
}
export function stepAside(entry:Vec,leaving:boolean):Vec{
  return vadd(entry,[.61,0,leaving?1.10:-.77])
}
// The queue is present even before the bus enters the field of view.
// Resolve the final stride against the actual doorway (including slope),
// not a guessed stop centre. A saved trip can resume mid-stride.
export function waitingPose(id:string,stop:number,v:Vehicle,tick:number){
  const s=v.service
  if(!s&&!v.curb?.relief||v.curb?.vacant.includes(stop)||s?.stop===stop&&s.phase!=='boarding'||
    v.curb?.relief?.guest?.rider===stop)return
  const {p,yaw}=waitPoint(id,stop)
  if(s?.stop===stop&&s.phase==='boarding'){
    const enter=s.initial?(s.guestAt??s.since):s.since+3*HZ
    if(tick>=enter)return
    const span=Math.min(enter-s.since,walkToDoor)
    if(s.door&&span&&tick>enter-span){
      const t=clamp(1-(enter-tick)/span),u=smooth(t)
      const goal=look(p,s.door)
      return {p:vadd(p,delta(s.door,p),u),yaw:wave(yaw+wave(goal-yaw)*smooth(clamp(t*2.6))+
        wave(s.doorYaw!-goal)*smooth(clamp((t-.63)/.37))),speed:6*t*(1-t)*plane(p,s.door)*HZ/span}
    }
  }
  return {p,yaw,speed:0}
}
export function openDoor(w:World,id:string){
  const v=w.state.vehicles[id],s=v.service!
  const slot=w.defs.get(id)!.seat!.slots.find(k=>k.id===s.seat)!
  const walk=stepAside(slot.entry!,false)
  s.door=vadd(w.position(id),toVehicle(walk,v.yaw,v.pitch,v.roll))
  s.doorYaw=wave(v.yaw+look(walk,slot.entry!))
}
function curb(v:Vehicle){
  return v.curb??={walking:[],vacant:[]}
}
export function clearQueue(w:World,id:string,stop:number){
  const v=w.state.vehicles[id]
  if(plane(w.actor.p,services.get(id)!.stops[stop].at)>serviceRange+9)return
  const c=curb(v)
  if(!c.vacant.includes(stop))c.vacant.push(stop)
}
export function stepOut(w:World,id:string,rider:number,seat:string){
  const v=w.state.vehicles[id],e=w.defs.get(id)!,tick=w.state.tick
  const slot=e.seat!.slots.find(k=>k.id===seat)
  if(!slot?.entry||plane(w.actor.p,w.position(id))>serviceRange+9)return
  const local=stepAside(slot.entry,true)
  const p=vadd(w.position(id),toVehicle(local,v.yaw,v.pitch,v.roll))
  const floor=w.physics.support(p,.43,.43,[id])
  if(floor)p[1]=floor.y
  const c=curb(v)
  // A player may have followed the previous alighting guest for a full
  // circuit. Bound the pool per origin rather than every vehicle tick.
  if(c.walking.some(k=>k.rider===rider))return
  const yaw=wave(v.yaw-Math.PI+.41)
  c.walking.push({rider,p,yaw,dir:yaw,since:tick,to:p,until:tick+17,steps:0})
}
const smooth=(x:number)=>x*x*(3-2*x)
export function walkingAt(person:Commuter,tick:number){
  const {p,to,since,until,yaw}=person
  const t=clamp((tick-since)/(until-since))
  const length=plane(p,to)
  return {p:vadd(p,delta(to,p),t),yaw:length?wave(yaw+wave(look(p,to)-yaw)*smooth(clamp(t*1.85))):yaw,
    speed:length*HZ/(until-since)}
}

// Try short joined steps in the direction of the pavement, then either side
// around trunks and other residents. Check the entire standing capsule on
// both halves of the stride. Never walk through a wall to meet a timeout.
function choose(w:World,k:Commuter,tick:number){
  const p=w.physics,from=k.p
  const step=.68
  const avoid=w.actor.p
  if(k.steps<160)for(const offset of [0,.36,-.36,.78,-.78,1.24,-1.24,1.69,-1.69]){
    const yaw=wave(k.dir+offset)
    if(k.steps&&Math.abs(wave(yaw-k.yaw))>1.33)continue
    const d=forward(yaw)
    let pos=from
    for(let j=1;j<=2;j++){
      const at=vadd(from,d,j*step/2)
      at[1]=pos[1]
      const floor=p.support(at,.19,.21)
      if(!floor||!floor.id.startsWith('surface.')&&!floor.id.includes('floor'))break
      at[1]=floor.y
      if(p.dryEdge(at)||p.standBlocker(at,[],.07)||p.traceWalk(pos,at,[]))break
      if(plane(at,avoid)<.57&&Math.abs(at[1]-avoid[1])<1.72)break
      pos=at
    }
    if(plane(from,pos)<step-.02)continue
    k.to=pos;k.until=tick+45+(k.rider%3)*3;k.steps++
    return
  }
  k.to=from;k.until=tick+HZ
}

export function advanceTraffic(w:World,id:string){
  const v=w.state.vehicles[id],c=v.curb
  if(!c)return
  const tick=w.state.tick,a=w.actor.p,stops=services.get(id)!.stops
  const pending=c.relief?.guest
  if(c.relief&&pending?.leaving&&tick>=pending.since+guestTicks){
    stepOut(w,id,pending.rider,c.relief.seat)
    delete c.relief.guest
  }
  if(tick%30===0)for(let i=c.vacant.length-1;i>=0;i--)
    if(plane(a,stops[c.vacant[i]].at)>serviceRange+8)c.vacant.splice(i,1)
  for(let i=c.walking.length-1;i>=0;i--){
    const k=c.walking[i]
    if(tick<k.until)continue
    const pose=walkingAt(k,tick),d=plane(a,pose.p)
    // Keep a visible pedestrian even if the bus left a long time ago.
    // A tree, another student or the bus itself cannot retire the rig.
    if(d>serviceRange+8){c.walking.splice(i,1);continue}
    if(d>10&&screened(w,pose.p,pose.yaw)){
      k.hidden??=tick
      if(tick-k.hidden>HZ){c.walking.splice(i,1);continue}
    }else delete k.hidden
    k.p=pose.p;k.yaw=pose.yaw;k.since=tick
    choose(w,k,tick)
  }
  if(!c.vacant.length&&!c.walking.length&&!c.relief)delete v.curb
}

export function validTraffic(id:string,c:PlatformTraffic,tick:number){
  const n=services.get(id)?.stops.length
  if(!n||!c||!Array.isArray(c.walking)||!Array.isArray(c.vacant)||c.walking.length>n||c.vacant.length>n)return false
  const key=(x:number)=>Number.isSafeInteger(x)&&x>=0&&x<n
  const instant=(x:number)=>Number.isSafeInteger(x)&&x>=0&&x<=tick
  const point=(p:Vec)=>Array.isArray(p)&&p.length===3&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<1e5)
  if(c.relief!==undefined){
    const r=c.relief
    if(!r||!key(r.stop)||typeof r.seat!=='string'||r.seat===reliefSlot||
      r.returning!==undefined&&(!instant(r.returning)||tick-r.returning>slideTicks))return false
    const g=r.guest
    if(g!==undefined&&(!g||!key(g.rider)||typeof g.leaving!=='boolean'||!instant(g.since)||
      g.rider!==(g.leaving?(r.stop+n-1)%n:r.stop)||g.leaving&&tick-g.since>=guestTicks))return false
  }
  return c.vacant.every(key)&&new Set(c.vacant).size===c.vacant.length&&
    c.walking.every(k=>k&&key(k.rider)&&point(k.p)&&point(k.to)&&plane(k.p,k.to)<.701&&Math.abs(k.p[1]-k.to[1])<.45&&
      Number.isFinite(k.yaw)&&Number.isFinite(k.dir)&&instant(k.since)&&(k.hidden===undefined||instant(k.hidden))&&
      Number.isSafeInteger(k.steps)&&k.steps>=0&&k.steps<=160&&Number.isSafeInteger(k.until)&&k.until>tick&&k.until<=k.since+HZ)&&
    new Set(c.walking.map(k=>k.rider)).size===c.walking.length
}
