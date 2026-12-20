// SPDX-License-Identifier: MIT
import type {Vector3} from 'three'
import type {Kick} from '../systems/football/state'
import {clamp,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'

const ease=(t:number)=>{const a=clamp(t);return a*a*(3-2*a)}
export type FootMotion=NonNullable<ReturnType<typeof strikePose>>

/** Shared player and runner overlay. Drive the ankle targets before leg
 * IK, so limb length and the support foot come from the fitted rig. */
export function strikePose(k:Kick|undefined,tick:number,yaw:number,wind=0){
  if(!k&&!wind)return
  const drive=k?.kind==='shot'||k?.kind==='clear'||wind>0
  const tap=k?.kind==='touch'||k?.kind==='stop'
  const age=wind?0:(tick-k!.at)/HZ
  const span=drive?.53:tap?.195:.36
  if(age<0||age>span||k?.kind==='save'&&!wind)return
  const right=wind?1:k!.right?1:-1
  const power=wind||k!.force
  const t=age/span
  const swing=wind?-wind:ease(t/.36)*(.63+.37*power)
  const weight=wind?ease(wind*2.2):1-ease((t-.34)/.66)
  const angle=clamp(wave((wind?yaw:k!.yaw)-yaw),-1.06,1.06)
  const energy=(tap?.24:drive?.98:.67)*weight
  return {right,tap,weight,swing,drive,energy,angle,
    twist:-right*energy*(.08+.21*swing),lean:-.09*energy,roll:right*.115*energy}
}
export function stepBall(b:FootMotion,side:number,p:Vector3,sole:number,pitch:number,heading:number){
  if(side!==b.right){
    p.x+=side*.038*b.energy
    return {pitch,heading:heading+.12*b.angle*b.weight}
  }
  const high=b.swing<0?-b.swing:b.swing
  const reach=b.tap?.265:.30+(b.drive?.34:.21)*b.swing
  const z=b.swing<0?-.32*high:reach
  const x=side*(b.tap?.09:.117)-Math.sin(b.angle)*z
  const y=sole+(b.tap?.053:.074+(b.drive?.338:.167)*high)
  const w=b.tap?b.weight*.52:b.weight
  p.x+=(x-p.x)*w
  p.z+=(-z*Math.cos(b.angle)-p.z)*w
  p.y+=(y-p.y)*w
  return {pitch:pitch+((b.swing<0?-.59:b.drive?-.12+.58*b.swing:.06)-pitch)*w,
    heading:heading+(b.angle+(b.drive?.06:.37)*side-heading)*w}
}
export function counterArm(b:FootMotion,side:number,hand:Vector3){
  const back=side===b.right?.21:-.24
  hand.x+=side*.197*b.energy
  hand.z+=back*b.energy*(.43+.57*b.swing)
  hand.y+=(side===b.right?.08:.16)*b.energy
}
