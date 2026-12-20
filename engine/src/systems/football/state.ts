// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import type {Field,Player} from '../../content/pitch'
import {clamp,dot,plane,right} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'

export type Side=0|1
export type Kind='touch'|'pass'|'through'|'loft'|'shot'|'poke'|'stop'|'save'|'clear'
export type Level='training'|'friendly'|'challenge'
export type Op='practice'|'play'|'invite'|'start'|'leave'|'reset'|'shoot'|'pass'|'through'|'loft'|'challenge'|'call'|'penalty'|'free-kick'
export type Kick={at:number;kind:Kind;right:boolean;force:number;yaw:number;offset?:Vec}
export type TeamRole=Player['footballer']['role']
export type Phase='invite'|'gather'|'huddle'|'lineup'|'ready'|'play'|'out'|'goal'|'result'|'leave'
export type Drill='penalty'|'free-kick'
export type Restart='kickoff'|'corner'|'sideline'|'goal-kick'|Drill
// Prefer the natural instep directly alongside the ball. The centre
// corridor consistently uses the right foot, regardless of frame time.
export const swingLeg=(offset:Vec,yaw:number)=>dot(offset,right(yaw))>=-.036
export type RunUp={right:boolean;at:number;ticks:number;from:Vec;target:Vec;hit:import('./strikes').Strike}
export type SetPiece={since:number;run?:RunUp}
export type Task='wait'|'run'|'receive'|'cover'|'mark'|'press'|'carry'|'keep'|'dive'|'celebrate'|'retrieve'
export type Runner={
  id:string;team:Side;role:TeamRole;p:Vec;v:Vec;yaw:number;stride:number
  aim:Vec;task:Task;mark?:string;avoid?:number;kick?:Kick;blockAt?:number;dive?:{at:number;side:1|-1}
}
/** The capsule and the rendered boots share the same take-off/landing.
 * Leave the reference point on the grass for steering and save checks. */
export function wallMotion(r:Runner,tick:number){
  const age=r.blockAt===undefined?1:(tick-r.blockAt)/HZ
  const flight=clamp((age-.111)/.51)
  const height=1.276*flight*(1-flight)
  const bend=age<.11?Math.sin(Math.PI*age/.11):clamp(1-Math.abs(age-.63)/.105)
  return {height,bend,brace:clamp((.735-age)*9)}
}
export function footPoint(r:Runner,tick:number):Vec{
  if(r.blockAt===undefined)return r.p
  return [r.p[0],r.p[1]+wallMotion(r,tick).height,r.p[2]]
}
export type Roster={field:Field;host?:Player;players:Player[];ignore:string[];radius:number}
export type Last={id:string;team:Side;at:number;kind:Kind;to?:string}
export type Match={
  field:string;cause:number;phase:Phase;since:number;score:[number,number];elapsed:number
  level:Level;arrivalHour:number;extra:boolean;players:Runner[];last?:Last;owner?:string;controlAt:number
  serve:Side;restart:Restart;spot:Vec;server?:string;nextThink:number
  called?:number;outsideSince?:number;challenge?:number
  set?:SetPiece;drill?:Drill;attempt?:number;firstTouch?:string
  passes:[number,number];shots:[number,number];saves:[number,number];scorer?:string;end?:string
}
export type Footballer=Pick<Runner,'id'|'p'|'v'|'team'|'role'|'yaw'>
export type Ball={p:Vec;v:Vec}
export const other=(t:Side):Side=>t?0:1
export const speed=(v:Vec)=>Math.hypot(v[0],v[2])
export const direction=(a:Vec,b:Vec):Vec=>{
  const d=plane(a,b)
  return d<1e-5?[0,0,0]:[(b[0]-a[0])/d,0,(b[2]-a[2])/d]
}
export function within(f:Field,p:Vec,pad:number){
  return Math.abs(p[0])<=f.pitch.width/2+pad&&Math.abs(p[2])<=f.pitch.length/2+pad&&Math.abs(p[1])<4
}
export const matchTime=(field:Field,m:Match)=>Math.max(0,Math.ceil((m.extra?45:field.pitch.seconds)-m.elapsed/HZ))
export const duration=(m:Match,tick:number)=>(tick-m.since)/HZ
// Only the keeper and the two defenders actually forming a wall take
// the field for solo drills. Preserve roster order for deterministic saves.
export function drillRoster(g:Roster,drill:Drill){
  let wall=0
  return g.players.filter(({footballer:r})=>r.team===1&&
    (r.role==='keeper'||drill==='free-kick'&&wall++<2))
}
export function matchOverlay(m:Match,tick:number){
  const t=duration(m,tick)
  if(m.drill){
    if(m.phase==='lineup')return clamp(t/.14)
    if(m.phase==='ready')return clamp(1-t/.14)
    return 0
  }
  if(m.phase==='gather')return Math.min(clamp(t/.42),clamp((2.75-t)/.56))
  if(m.phase==='lineup')return clamp(t/.33)
  if(m.phase==='leave')return Math.min(clamp(t/.32),clamp((1.04-t)/.4))
  if(m.phase==='goal')return clamp((t-1.66)/.33)
  if(m.phase==='ready')return clamp(1-t/.33)
  if(m.phase==='out')return clamp((t-.67)/.26)
  return 0
}
export function advance(m:Match,phase:Phase,tick:number){
  m.phase=phase;m.since=tick;m.nextThink=tick
}
export const controller=(m:Match,id:string)=>m.players.find(r=>r.id===id)
