// SPDX-License-Identifier: MIT
// All poses and sweep paths are adaptations of ACCAD's Male 2 BVHs.
// The same fractional source index drives the game and the visible IK.
import {clamp} from '../kernel/math'
import {readClip} from './clips'
import jab from './clips/performance/jab.json'
import bodyJab from './clips/performance/jab-body.json'
import cross from './clips/performance/cross.json'
import bodyCross from './clips/performance/cross-body.json'
import front from './clips/performance/front.json'
import push from './clips/performance/push.json'
import type {StrikeKind} from './strike'

const take=(data:typeof jab,wind:number,fold:number)=>{
  const clip=readClip(data),{apex,path}=data.sweep
  if(path.length!==clip.frames.length||!(wind<apex&&apex<fold&&fold<path.length)
      ||path.some(row=>row.length!==7||!row.every(Number.isFinite)))throw Error('Invalid strike path '+clip.source.name)
  return {clip,path,wind,apex,fold,seconds:clip.duration/(path.length-1)}
}
const lead=take(jab,13,37),rear=take(cross,16.5,63)
const lowLead=take(bodyJab,14,41),lowRear=take(bodyCross,13,54)
const toe=take(front,19.5,46),sole=take(push,17,71)
export const strikeTakes=[lead,rear,lowLead,lowRear,toe,sole]
export function strikeTake(kind:StrikeKind,side:number,height:number,chained:boolean){
  if(kind==='kick')return chained&&height>.58?sole:toe
  if(height<1.088)return side<0?lowLead:lowRear
  return side<0?lead:rear
}
type Take=ReturnType<typeof take>
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
function channel(c:Take,t:number,k:number){
  const i=Math.floor(t)
  const row=c.path[Math.min(c.path.length-1,i+1)]
  return mix(c.path[i][k],row[k],t-i)
}

/** A shortened hit follows the recorded withdrawal from the actual
 * contact point. The striking surface must not move through the target
 * before coming back. Preserve the off-axis arc between the landmarks. */
export function stroke(c:Take,side:number,prep:number,u:number,back:number,settle:number){
  const kick=c===toe||c===sole
  const sign=kick?side:1
  const a=c.wind,b=c.apex
  const frame=prep<1?a*prep:mix(a,b,u)
  const release=mix(b,c.fold,back)
  const at=mix(mix(frame,release,back>0?clamp(back*3):0),c.path.length-1,settle)
  const p=c.path[b],w=c.path[Math.floor(a)]
  const span=channel(c,a,2)-p[2]
  const ahead=clamp((channel(c,a,2)-channel(c,frame,2))/span)
  const progress=clamp((channel(c,release,2)-p[2])/Math.max(.12,c.path[c.fold][2]-p[2]))
  const tuck=clamp(progress*.73+back*.27)
  const extent=ahead*(1-tuck)
  const residual=(k:number)=>{
    const arcing=channel(c,frame,k)-mix(w[k],p[k],ahead)
    const folding=channel(c,release,k)-mix(p[k],c.path[c.fold][k],progress)
    return ((arcing-(frame<=a?arcing*(1-prep):0))*(1-back)+folding*back)*(1-settle)
  }
  const yaw=sign*clamp(residual(0),-.092,.092)
  const height=clamp(residual(1),kick?-.158:-.075,kick?.18:.070)
  const knee=clamp((channel(c,at,4)+.35)/.53)
  const pitch=clamp(channel(c,at,6),-.84,.48)
  const force=kick?Math.max(ahead*.33,knee):clamp((channel(c,at,5)+.02)/-.48)
  return {time:at*c.seconds,extent,recoil:tuck,dx:yaw,dy:height,knee,pitch,force}
}
