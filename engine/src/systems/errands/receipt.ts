// SPDX-License-Identifier: MIT
import {heightRatio,residentPoint,stature} from '../community/stature'
import type {Vec} from '../../content/schema'
import {forward,look,plane,vadd,wave,yawQ,zero} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import type {Person,Emit} from '../community/state'
import {advance,atHeight,decide,face,visible} from '../community/motion'
import {ease,pickupAt,releaseAt,returnBallPoint} from '../returnBallPath'
import type {Exchange} from './state'

const stretch=Math.round(.45*HZ),hold=Math.round(1.14*HZ),place=Math.round(2.04*HZ)
const withdraw=Math.round(.43*HZ)
export const restTicks=place+withdraw
export const holds=(x?:Exchange)=>x?.taken!==undefined&&x.placed===undefined

// Both rigs meet the same live object. Read the catch pose backwards to
// put the bag down. No actor root or camera is attached to the other.
export function gripTime(x:Exchange,t:number){
  if(x.placed!==undefined)return pickupAt*(1-ease((t-x.placed)/withdraw))
  if(x.taken===undefined)return x.reach===undefined?undefined:1-(1-releaseAt)*ease((t-x.reach)/stretch)
  const age=t-x.taken
  return releaseAt-(releaseAt-.614)*ease(age/(.44*HZ))-(.614-pickupAt)*ease((age-hold)/(place-hold))
}
export function guestGrip(m:Person,k:number,height?:number){
  const [,h,z]=returnBallPoint(k,heightRatio(height))
  return vadd(atHeight(m.p,h),forward(m.yaw),-z)
}
function reachClear(w:World,x:Exchange,m:Person){
  const a=w.actor
  if(a.held!==x.item||a.riding||a.seated||a.transition||a.water?.swimming||
    Math.abs(a.p[1]-m.p[1])>.51||plane(m.p,a.p)>2.83||Math.abs(wave(a.yaw-look(a.p,m.p)))>1.11)return false
  return visible(w,w.eye,residentPoint(w,x.person,m.p,1.31),['player',x.person,x.item],.045)
}

/** A request grants a chance to receive the object. Only a clear, close
 * palm-to-palm contact changes custody. Moving away cancels this attempt,
 * leaving the request and physical object in their original states. */
export function receive(w:World,x:Exchange,m:Person,emit:Emit,release:()=>void){
  const p=w.physics,t=w.state.tick,a=w.actor,id=x.person
  if(x.placed!==undefined){
    m.v=zero()
    return t-x.placed>=withdraw?'rest':'waiting'
  }
  if(x.taken===undefined){
    if(!reachClear(w,x,m)||m.retreat||t-x.start>3*HZ)return 'aborted'
    decide(m,id,t,'help','meet-carrier',emit,'player',x.cause)
    delete m.wave
    face(m,a.p,4.43)
    const d=plane(m.p,a.p)
    if(d>1.116){
      delete x.reach
      advance(w,id,m,a.p,Math.min(1.48,(d-1.023)*5.6),{item:x.item,face:false,slide:true})
      return 'waiting'
    }
    m.v=zero()
    if(Math.abs(wave(m.yaw-look(m.p,a.p)))>.22)return 'waiting'
    x.reach??=t
    if(t-x.reach<stretch)return 'waiting'
    const at=w.position(x.item),palm=guestGrip(m,releaseAt,stature(w,id,m))
    if(plane(at,palm)>.41||at[1]-m.p[1]<.48||at[1]-m.p[1]>1.6||
      !visible(w,at,palm,['player',id,x.item],.108))return 'aborted'
    x.source=[...at]
    const q=p.q(x.item)
    x.yaw=2*Math.atan2(q[1],q[3]);x.taken=t
    release()
    p.hold(x.item,true)
    p.warp(x.item,at,q)
    return 'received'
  }
  m.v=zero()
  const elapsed=t-x.taken,k=gripTime(x,t)!,palm=guestGrip(m,k,stature(w,id,m))
  const easeIn=ease(elapsed/(.24*HZ)),yaw=x.yaw!+wave(m.yaw+Math.PI-x.yaw!)*easeIn
  const target=palm.map((v,i)=>x.source![i]+(v-x.source![i])*easeIn) as Vec
  const at=p.p(x.item),blocked=!visible(w,at,target,[id,x.item,'player'],.087)
  if(!blocked)p.warp(x.item,target,yawQ(yaw))
  if(blocked||elapsed>=place){
    p.hold(x.item,false);x.placed=t
    emit('resident.released',id,x.item,{reason:blocked?'blocked':'placed'},x.cause)
  }
  return 'waiting'
}
