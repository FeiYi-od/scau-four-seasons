// SPDX-License-Identifier: MIT
// The same lens and release point are used by physical play, headless
// commands and presentation. No browser or inventory globals.
import type {Entity,Quat,Vec} from '../content/schema'
import {capacity,roundId,radiusOf,speedOf} from '../content/loads'
import type {Physics} from '../kernel/physics'
import {HZ,type Actor,type Position,type Save,type TravelState} from '../kernel/protocol'
import {clamp,dist,dot,mul,vadd,wave} from '../kernel/math'
import {crouchDepth} from './stance'
import {placeHandPose,rotateBy} from './handPose'
import {carryPose,type DeviceKind} from './toolPose'
import {canPair,eachHand,exchange,freeGrip,heldBy,sideOf,opposite,passTicks,handover,type Exchange,type Side} from './hands'
import {folded,shelter} from './clearGrip'
import {palmSockets} from './palmSockets'

export type Handheld={
  id:string;kind:DeviceKind;raised:boolean;lift:number
  side?:Side;brace?:number;offhand?:{id:string;jam?:number;brace?:number};next?:string
  pass?:{at:number;cause:number;from:Side}
  feed?:Exchange;pending?:{at:number;cause:number;id?:string}
}
export type DeviceState={uses:number;last?:number;spent?:number;zoom?:number;reload?:number}
export type OpticalFrame={p:Vec;q:Quat;fov:number;zoom:number}
const neutral:Readonly<DeviceState>={uses:0}
export function reading(s:TravelState,id:string){
  return s.devices?.[id]??neutral
}
export function editable(s:TravelState,id:string){
  const devices=s.devices??={}
  const record:DeviceState=devices[id]??={uses:0}
  return record
}
export function devicePhase(s:TravelState,id:string){
  const since=reading(s,id).last
  return since===undefined?10:Math.min(10,(s.tick-since)/HZ)
}
export function moveDevice(a:Actor){
  const device=a.device
  if(!device)return
  const goal=device.raised||device.pending?1:0
  const speed=device.kind==='camera'?.29:.175
  device.lift=clamp(device.lift+clamp(goal-device.lift,-1/(.24*HZ),1/(speed*HZ)))
}
/** A wrist can track a glance immediately. For bigger turns the shoulder
 * and feet have to catch up. The physical object still respects obstacles. */
export function toolBearing(a:Actor){
  const base=a.facing?.yaw??a.yaw
  return base+clamp(wave(a.yaw-base),-.58,.58)
}
function openPose(e:Entity,s:TravelState,at:Position,hand?:Side,paired=false){
  const a=s.actor,d=heldBy(a,e.id)?a.device:undefined
  const pose=carryPose(e,hand??(d?sideOf(d,e.id):'right'),paired||!!d?.offhand,at.pitch,
    devicePhase(s,e.id),d?.lift??(paired?a.device?.lift:0)??0,crouchDepth(a),exchange(e,s)?.progress,hand?undefined:d&&handover(s))
  return placeHandPose(pose,at.p,at===a?toolBearing(a):at.yaw)
}
export function devicePose(e:Entity,s:TravelState,at:Position=s.actor,hand?:Side,paired=false){
  const free=openPose(e,s,at,hand,paired),a=s.actor,d=a.device
  if(at!==a||!d||hand||d.kind!=='blaster'||!heldBy(a,e.id))return free
  return folded(free,e,a,sideOf(d,e.id),toolBearing(a))
}
/** Advance clearance exactly once per simulated tick, never on a read
 * from a view, Agent, prospective equipment slot or travel plan. */
export function advanceDevicePose(e:Entity,s:TravelState,p:Physics,step:Vec){
  const a=s.actor,d=a.device!,free=openPose(e,s,a)
  if(d.kind!=='blaster')return free
  shelter(p,e,a,free,step)
  return folded(free,e,a,sideOf(d,e.id),toolBearing(a))
}
export function optic(p:Physics,e:Entity,zoom=1):OpticalFrame{
  const q=p.q(e.id),b=e.body!
  if(b.shape!=='box')throw Error('invalid-device')
  const [x,y,z]=b.size,local:Vec=[-x*.018/.186,y*.004/.116,-z*.5-.003]
  const fov=360/Math.PI*Math.atan(Math.tan(Math.PI*27/180)/zoom)
  return {p:vadd(p.p(e.id),rotateBy(local,q)),q,fov,zoom}
}
export function releasePoint(p:Physics,e:Entity,i:number){
  return releaseAt(p,e,i,p.p(e.id),p.q(e.id))
}
export function releaseAt(p:Physics,e:Entity,i:number,at:Vec,q:Quat,holder=e.id){
  const b=e.body!
  if(b.shape!=='box')throw Error('invalid-device')
  const [,y,z]=b.size,axis=rotateBy([0,0,-1],q)
  const radius=radiusOf(e)
  const lip=vadd(at,rotateBy(e.grip?.feed?.muzzle??[0,y*.023/.238,-z*.5],q))
  const id=roundId(e.id,i)
  const start=vadd(lip,axis,radius+.007)
  // Check the entire segment and include the player. A soft round can
  // bounce off a doorway, but cannot appear on the far side of one.
  const contact=p.cast(at,start,radius+.002,[holder,id])
  if(contact)return {blocked:contact.id} as const
  return {id,start,q,axis,velocity:mul(axis,speedOf(e))} as const
}

type Result={ready:false;reason:'obstructed'|'turning'}|{ready:true}
export function readyToUse(s:TravelState,p:Physics,e:Entity):Result{
  const d=s.actor.device!
  if(s.actor.reach||d.lift<.99)return {ready:false,reason:'turning'}
  const hand=d.offhand?.id===e.id?d.offhand:d
  if(hand.brace)return {ready:false,reason:'obstructed'}
  const target=devicePose(e,s)
  if(dist(target.p,p.p(e.id))>.128)return {ready:false,reason:'obstructed'}
  const f=rotateBy([0,0,-1],p.q(e.id))
  const g=rotateBy([0,0,-1],target.q)
  if(dot(f,g)<.993)return {ready:false,reason:'turning'}
  return {ready:true}
}
export function remaining(e:Entity,s:TravelState){return capacity(e)-(reading(s,e.id).spent??0)}
export function report(e:Entity,s:TravelState,p:Physics){
  const id=e.id,tool=e.grip?.tool,d=s.actor.device
  if(!tool)return
  const state=reading(s,id)
  const held=heldBy(s.actor,id),pair=held&&d?.offhand,feed=exchange(e,s)
  const loan=s.social?.intro?.handoff??s.social?.loan
  const donor=loan?.item===id&&loan.taken===undefined?loan:undefined
  const contacts=e.body?.shape==='box'?palmSockets(tool,e.body.size,e.grip?.sockets):undefined
  const side=held&&d?sideOf(d,id):'right'
  const hands=contacts?.left?['right','left']:[side]
  return {id,kind:tool,name:e.name,held,p:p.p(id),q:p.q(id),...state,
    paired:!!e.grip?.handling?.paired,contacts:structuredClone(contacts),
    ...(donor?{owner:donor.host,offeredTo:s.social?.intro?'player':null}:{}),
    ...(held?{owner:'player',hands,side,...pair&&{partner:id===d.id?pair.id:d.id}}:{}),
    ...(held&&d?{lift:d.lift,raised:d.raised,brace:(d.offhand?.id===id?d.offhand:d).brace??0,pending:!!d.pending&&(d.pending.id??d.id)===id,
      selected:(d.next??d.id)===id,...d.pass&&{handoff:handover(s)},...feed&&{exchange:structuredClone(feed)}}:{}),
    ...(tool==='camera'?{lens:optic(p,e,state.zoom)}:{}),
    ...(tool==='blaster'?{remaining:remaining(e,s),
      contents:Array.from({length:capacity(e)},(_,i)=>roundId(id,i)).filter(key=>p.stored.has(key))}:{})}
}

/** Carried state lives on the actor, history and charges on the device.
 * A save can never make a child both loaded and held in the world. */
export function validDevices(defs:ReadonlyMap<string,Entity>,save:Save){
  const {state:s,seq}=save,a=s.actor,d=a.device
  const tool=a.held?defs.get(a.held)?.grip?.tool:undefined
  const tick=(v:number)=>Number.isSafeInteger(v)&&v>=0&&v<=s.tick
  const clean=(x:object,keys:string[])=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k))
  if(tool==='camera'||tool==='blaster'||tool==='prop'){
    if(!d||!clean(d,['id','kind','raised','lift','pending','side','offhand','next','feed','pass','brace'])||d.kind!==tool||d.id!==a.held||typeof d.raised!=='boolean'||
      !Number.isFinite(d.lift)||d.lift<0||d.lift>1||a.riding||a.seated||a.charge||a.turn||a.racket)return false
    const ok=(v:number|undefined)=>v===undefined||d.kind==='blaster'&&Number.isFinite(v)&&v>0&&v<=1
    if(!ok(d.brace))return false
    const primary=defs.get(d.id)!
    if(d.side!==undefined&&(d.side!=='left'&&d.side!=='right'||!freeGrip(primary)))return false
    const off=d.offhand
    if(off!==undefined){
      if(!clean(off,['id','jam','brace'])||!ok(off.brace)||!defs.has(off.id)||!canPair(primary,defs.get(off.id)!)||
         off.jam!==undefined&&(!Number.isSafeInteger(off.jam)||off.jam<0||off.jam>s.tick))return false
    }
    if(d.pass!==undefined){
      const m=d.pass
      if(!clean(m,['at','cause','from'])||!freeGrip(primary)||off||d.feed||d.pending||a.reach||
        (m.from!=='left'&&m.from!=='right')||!tick(m.at)||s.tick-m.at>=passTicks||
        !Number.isSafeInteger(m.cause)||m.cause<=0||m.cause>seq||
        (d.side??'right')!==(s.tick-m.at<passTicks/2?m.from:opposite(m.from)))return false
    }
    const held=eachHand(d)
    if(d.next!==undefined&&(!off||!held.includes(d.next)))return false
    const f=d.feed
    if(f!==undefined){
      if(tool!=='blaster'||!clean(f,['id','at','cause','after'])||!held.includes(f.id)||!tick(f.at)||
        !Number.isSafeInteger(f.cause)||f.cause<=0||f.cause>seq||
        f.after!==undefined&&(!held.includes(f.after)||f.id===f.after||!s.devices?.[f.after]?.spent))return false
      const m=exchange(defs.get(f.id)!,s)!
      if(m.age>=m.ticks||(m.age<m.seat?!s.devices?.[f.id]?.spent:
        s.devices?.[f.id]?.reload!==f.at+m.seat||s.devices[f.id].spent!==0))return false
    }
    const c=d.pending
    if(c!==undefined&&(!clean(c,['at','cause','id'])||!tick(c.at)||s.tick-c.at>HZ*2||
      !held.includes(c.id??d.id)||f?.id===(c.id??d.id)||
      !Number.isSafeInteger(c.cause)||c.cause<=0||c.cause>seq))return false
  }else if(d!==undefined)return false
  if(s.devices!==undefined){
    if(!s.devices||typeof s.devices!=='object'||Array.isArray(s.devices))return false
    for(const [id,u] of Object.entries(s.devices)){
      const e=defs.get(id),kind=e?.grip?.tool
      if(!e||kind!=='camera'&&kind!=='blaster'&&kind!=='prop'||!clean(u,['uses','last','spent','zoom','reload'])||
        !Number.isSafeInteger(u.uses)||u.uses<0||u.uses>s.tick||
        (u.uses?u.last===undefined||!tick(u.last):u.last!==undefined))return false
      if(u.zoom!==undefined&&(kind!=='camera'||!Number.isFinite(u.zoom)||u.zoom<1||u.zoom>4))return false
      if(u.reload!==undefined&&(kind!=='blaster'||!tick(u.reload)||!u.uses||u.spent===undefined||u.spent>=u.uses||
        (u.spent?u.last!<u.reload:u.last!>u.reload)))return false
      if(u.spent!==undefined&&(kind!=='blaster'||!Number.isInteger(u.spent)||u.spent<0||u.spent>capacity(e)||u.spent>u.uses))return false
      if(kind==='blaster'&&u.reload===undefined&&(u.spent??0)!==u.uses)return false
    }
  }
  if(a.held&&defs.get(a.held)?.tags?.includes('softRound')){
    const pos=a.held.lastIndexOf('.soft.'),owner=a.held.slice(0,pos),n=Number(a.held.slice(pos+6)),host=defs.get(owner)
    if(host&&n<=capacity(host)&&(reading(s,owner).spent??0)<n)return false
  }
  return true
}
