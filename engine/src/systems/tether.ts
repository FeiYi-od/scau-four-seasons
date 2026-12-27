// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {HZ,G,type Actor} from '../kernel/protocol'
import {dist,vadd} from '../kernel/math'
import {crouchDepth} from './stance'

// Older checkpoints have no launch sample. They can finish the arc, but
// cannot certify a distance that was never observed.
export type Flight={start:number;peak:number;fall?:number;launch?:{at:Vec;relays:number;paired:boolean}}
export type Wrist='left'|'right'
export type Cable={
  hand?:Wrist
  host:string;point:Vec;from:Vec;start:number;travel:number;cause:number
  length:number;tension:number;rate:number
}
// next = catch-and-release relay. other = independent, sustained load.
// Historical, unlabelled cables belong to the right wrist.
export type Tether=Cable&{next?:Cable;other?:Cable}
export const wrist=(t:Cable):Wrist=>t.hand??'right'
export const spare=(t:Cable):Wrist=>wrist(t)==='left'?'right':'left'
export type Strike={host:string;point:Vec;distance:number}
export const lineReach=72
const range=lineReach
export const socket=(a:Actor):Vec=>vadd(a.p,[0,1.344-.492*crouchDepth(a),0])
export const flightTicks=(metres:number)=>Math.ceil(HZ*(.078+metres/133))
export const connected=(t:Cable,tick:number)=>tick-t.start>=t.travel
export const cableState=(t:Cable,tick:number)=>!connected(t,tick)?'fired':t.tension>2?'taut':'caught'

export function validCable(x:Cable,a:Actor,tick:number,seq:number,pending=false){
  const point=(v:Vec)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e5)
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>
    !['host','point','from','start','travel','cause','length','tension','rate','hand'].includes(k)&&
    (pending||k!=='next'&&k!=='other'))||('hand' in x&&x.hand!=='left'&&x.hand!=='right')||
    typeof x.host!=='string'||!x.host||x.host.length>200||
    !point(x.point)||!point(x.from)||!Number.isSafeInteger(x.start)||x.start<0||x.start>tick||
    !Number.isSafeInteger(x.cause)||x.cause<=0||x.cause>seq)return false
  const d=dist(x.from,x.point)
  return d>=2.25-1e-5&&d<=range+.1&&x.travel===flightTicks(d)&&dist(socket(a),x.point)<=range+8&&
    Number.isFinite(x.length)&&x.length>=2.24&&x.length<=range+.1&&
    Number.isFinite(x.tension)&&x.tension>=0&&x.tension<=4.35*G&&Number.isFinite(x.rate)&&Math.abs(x.rate)<=16.01&&
    (connected(x,tick)||x.rate===0&&x.tension===0&&Math.abs(x.length-d)<1e-5)
}

export function validLine(t:Tether,a:Actor,tick:number,seq:number){
  if(!validCable(t,a,tick,seq))return false
  if(Object.hasOwn(t,'other')){
    const b=t.other
    return !Object.hasOwn(t,'next')&&!!b&&validCable(b,a,tick,seq,true)&&b.hand===spare(t)&&
      b.start>=t.start&&b.cause!==t.cause&&dist(t.point,b.point)>=.45
  }
  if(!Object.hasOwn(t,'next'))return true
  const q=t.next
  return !!q&&validCable(q,a,tick,seq,true)&&q.start>=t.start&&q.cause!==t.cause&&
    (q.hand===undefined||q.hand===spare(t))&&!connected(q,tick)&&dist(t.point,q.point)>=.45
}

export function validFlight(f:Flight,a:Actor,tick:number){
  if(!f||typeof f!=='object')return false
  if(Object.hasOwn(f,'launch')){
    const l=f.launch
    if(!l||typeof l!=='object'||Object.keys(l).some(k=>!['at','relays','paired'].includes(k))||
       !Array.isArray(l.at)||l.at.length!==3||![...l.at].every(v=>Number.isFinite(v)&&Math.abs(v)<1e5)||
       l.at[1]>f.peak+.03||typeof l.paired!=='boolean'||!Number.isSafeInteger(l.relays)||
       l.relays<0||l.relays>Math.floor((tick-f.start)/flightTicks(2.25)))return false
  }
  return Object.keys(f).every(k=>['start','peak','fall','launch'].includes(k))&&
    !a.grounded&&!a.riding&&!a.seated&&!a.transition&&!a.water?.swimming&&
    Number.isSafeInteger(f.start)&&f.start>=0&&f.start<=tick&&Number.isFinite(f.peak)&&
    f.peak>=a.p[1]-.03&&f.peak<1e5&&
    (f.fall===undefined||Number.isSafeInteger(f.fall)&&f.fall>=f.start&&f.fall<=tick)
}
