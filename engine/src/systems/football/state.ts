// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import type {Field,Player} from '../../content/pitch'
import {clamp,plane} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'

export type Side=0|1
export type Kind='touch'|'pass'|'through'|'loft'|'shot'|'poke'|'stop'|'save'|'clear'
export type Level='training'|'friendly'|'challenge'
export type Op='practice'|'play'|'invite'|'start'|'leave'|'reset'|'shoot'|'pass'|'through'|'loft'|'challenge'|'call'
export type Kick={at:number;kind:Kind;right:boolean;force:number;yaw:number}
export type TeamRole=Player['footballer']['role']
export type Phase='invite'|'gather'|'huddle'|'lineup'|'ready'|'play'|'out'|'goal'|'result'|'leave'
export type Restart='kickoff'|'corner'|'sideline'|'goal-kick'
export type Task='wait'|'run'|'receive'|'cover'|'mark'|'press'|'carry'|'keep'|'dive'|'celebrate'|'retrieve'
export type Runner={
  id:string;team:Side;role:TeamRole;p:Vec;v:Vec;yaw:number;stride:number
  aim:Vec;task:Task;mark?:string;avoid?:number;kick?:Kick;dive?:{at:number;side:1|-1}
}
export type Roster={field:Field;host?:Player;players:Player[];ignore:string[];radius:number}
export type Last={id:string;team:Side;at:number;kind:Kind;to?:string}
export type Match={
  field:string;cause:number;phase:Phase;since:number;score:[number,number];elapsed:number
  level:Level;arrivalHour:number;extra:boolean;players:Runner[];last?:Last;owner?:string;controlAt:number
  serve:Side;restart:Restart;spot:Vec;server?:string;nextThink:number
  called?:number;outsideSince?:number;challenge?:number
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
export function matchOverlay(m:Match,tick:number){
  const t=duration(m,tick)
  if(m.phase==='gather')return Math.min(clamp(t/.42),clamp((2.75-t)/.56))
  if(m.phase==='lineup')return clamp(t/.33)
  if(m.phase==='leave')return Math.min(clamp(t/.32),clamp((1.04-t)/.4))
  if(m.phase==='goal')return clamp((t-1.66)/.33)
  if(m.phase==='ready')return clamp(1-t/.33)
  return 0
}
export function advance(m:Match,phase:Phase,tick:number){
  m.phase=phase;m.since=tick;m.nextThink=tick
}
export const controller=(m:Match,id:string)=>m.players.find(r=>r.id===id)
