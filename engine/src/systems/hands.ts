// SPDX-License-Identifier: MIT
// Relationships between one actor, ordinary physical items and their
// contents. Nothing here needs a renderer, a phone app or a campus ID.
import type {Entity,Vec} from '../content/schema'
import type {Handheld} from './handheld'
import {HZ,type Actor,type TravelState} from '../kernel/protocol'
import {clamp} from '../kernel/math'
import {supplyOffset} from './cartridge'

export type Side='left'|'right'
export type Exchange={id:string;at:number;cause:number;after?:string}
export const opposite=(side:Side):Side=>side==='left'?'right':'left'
export const heldBy=(a:Actor,id:string)=>a.held===id||a.device?.offhand?.id===id
export {freeGrip,canPair} from '../content/grips'
export function sideOf(d:Handheld,id:string):Side{
  return id===d.id?d.side??'right':opposite(d.side??'right')
}
export function handItem(d:Handheld,side?:Side){
  return !side||side===(d.side??'right')?d.id:d.offhand?.id
}
export function eachHand(d:Handheld){
  return d.offhand?[d.id,d.offhand.id]:[d.id]
}
export function feedOf(e:Entity){
  const f=e.grip?.feed
  return {feed:f?.port??[0,-.115,.066] as Vec,axis:f?.axis??[0,-1,0] as Vec,
    ticks:Math.round((f?.seconds??1.06)*HZ)}
}
export const seatTime=.81
export function exchange(e:Entity,s:TravelState){
  const d=s.actor.device,f=d?.feed
  if(!d||!f||f.id!==e.id)return
  const {ticks,feed,axis}=feedOf(e),age=s.tick-f.at,progress=clamp(age/ticks)
  const seat=Math.ceil(seatTime*ticks)
  return {side:sideOf(d,e.id),feed,axis,ticks,age,seat,progress,offset:supplyOffset(progress,axis,!!d.offhand),
    stage:age>=seat?'seated':progress<.32?'reach':progress<.5?'remove':progress<.61?'exchange':'insert'}
}
// The rotating cassette has a well-defined phase even during a restore.
// One notch forward on release. Settle without moving any loose body.
export function indexOfRound(s:TravelState,e:Entity){
  const u=s.devices?.[e.id],count=u?.spent??0
  if(!count||u?.last===undefined||e.grip?.feed?.pattern!=='carousel')return count
  const t=clamp((s.tick-u.last)/(.152*HZ))
  return count-1+t*t*(3-2*t)
}

export const passTicks=60
export function handover(s:TravelState){
  const m=s.actor.device?.pass
  return m&&{from:m.from,progress:clamp((s.tick-m.at)/passTicks)}
}
