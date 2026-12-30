// SPDX-License-Identifier: MIT
import type {Object3D} from 'three'
import type {AvatarFrame} from '../view/avatar'
import {clamp,wave} from '../kernel/math'
import {chairs,restTicks,stoolHeight} from './festival'
import type {Party} from './party'
import {RATE} from './types'

const smooth=(x:number)=>{const u=clamp(x);return u*u*(3-2*u)}

/** Both avatars do a short turn, perch and rise on the same beat. The
 * winner is already fixed by the server. Only the displayed skeleton moves,
 * with no campus seat, save entry, motion command or input lock. */
export function perch(s:Party,id:string,tick:number){
  const r=s.seating
  if(!r||r.mode!=='rest'||s.phase!=='live'||s.paused!==undefined)return
  const seat=s.players.indexOf(id)
  if(seat<0)return
  const index=r.owners.indexOf(seat)
  if(index<0)return
  const t=Math.min(tick-s.next!+restTicks,s.next!-tick)/RATE
  if(t<=0)return
  return {point:chairs[r.lit[index]],turn:smooth(t/.39),bend:smooth((t-.18)/.33)}
}
export function sitDown(slot:ReturnType<typeof perch>,frame:AvatarFrame,root:Object3D,turnOffset=0,size=root.scale.y){
  if(!slot||frame.action!=='free'||!frame.grounded||frame.transfer||frame.held)return false
  const p=root.position,[x,y,z]=slot.point
  const d=Math.hypot(p.x-x,p.z-z)
  // A runner who keeps going can turn straight back for the next heat.
  if(d>=1.63||Math.abs(p.y-y)>.42)return false
  const close=smooth((1.63-d)/.56),turn=slot.turn*close,contact=slot.bend*close
  p.x+=(x-p.x)*turn;p.z+=(z-p.z)*turn;p.y+=(y-p.y)*turn
  root.rotation.y+=wave(Math.PI/2-.18-turnOffset-root.rotation.y)*turn
  frame.yaw=root.rotation.y+turnOffset
  if(contact<=0)return false
  frame.action='sit';frame.contact=contact
  frame.sitting={height:stoolHeight/size,depth:.5,yaw:0}
  frame.transfer={stage:contact,dock:[0,0,0],via:[0,0,0]}
  return true
}
