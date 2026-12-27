// SPDX-License-Identifier: MIT
import type {AvatarFrame} from '../view/avatar'
import {clamp} from '../kernel/math'
import {catchZone,nearDisc,windup} from './disc'
import type {Party} from './party'
import {RATE} from './types'
import type {Vec} from '../content/schema'

const ease=(t:number)=>{t=clamp(t);return t*t*(3-2*t)}
/** Shoulder-relative wrist goals. Both avatars use the regular arm solver,
 * including during a lateral sprint. No pose or joint data goes over the wire. */
export function discMotion(s:Party,id:string,p:Vec,tick:number):AvatarFrame['reach']{
  if(!s.relay||s.phase!=='live'||s.paused!==undefined)return
  const seat=s.players.indexOf(id),r=s.relay,f=r.shot
  if(seat===s.carrier){
    if(!f){
      const gather=1-ease(1-(r.readyAt-tick)/(.53*RATE))
      const weight=r.miss?ease(1-(r.readyAt-tick)/(.35*RATE)):ease((tick-s.at)/12)
      return {R:{x:.025,y:-.31+.18*gather,z:-.396-.112*gather,weight,curl:.86}}
    }
    const age=Math.max(0,(tick-f.start)/windup)
    if(age>3.5)return
    const fold=Math.sin(Math.PI*clamp(age)),cast=ease((age-.46)/.65)
    return {R:{x:.025-.267*fold+.164*cast,y:-.31+.148*fold+.21*cast,
      z:-.396+.075*fold-.112*cast,weight:1-ease((age-1.18)/2.32),curl:.88*(1-cast)}}
  }
  if(seat===r.receiver&&f&&tick>f.end-.53*RATE&&nearDisc(p,catchZone(s,tick))){
    const weight=ease(1-(f.end-tick)/(.45*RATE))
    return {R:{x:.024,y:-.13,z:-.508,weight,curl:.14},L:{x:.046,y:-.17,z:-.48,weight,curl:.14}}
  }
}
