// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Party} from './party'
import {RATE} from './types'

export const festivalGames={
  milk:{title:'送华农酸奶',place:'酸奶文化馆',time:90,style:'接力',id:'campus.yogurt',
    point:[-601.53,-.34,347.4] as Vec,rule:'沿馆接力。和下一棒在金圈碰头，接棒人点「接酸奶」。最后一棒把酸奶送进冷柜。'},
  cook:{title:'西园开饭',place:'西园正门',time:100,style:'合作',id:'campus.xy.street',
    point:[-1105.95,2.15,-437.94] as Vec,rule:'分头取食材，带回锅边。两样下锅，火候进绿区就点「翻锅」。搭档轮换，合做三道菜。'},
  chairs:{title:'抢板凳',place:'北篮球场',time:75,style:'抢位',id:'district.northfield.court',
    point:[606,.38,259] as Vec,rule:'回到起跑线，灯亮再跑。每轮少一把凳子，先到亮着的凳子旁得一分。五轮不淘汰。'}
}
export type FestivalKind=keyof typeof festivalGames
export const festivalKind=(v:unknown):v is FestivalKind=>typeof v==='string'&&Object.hasOwn(festivalGames,v)
export const needsFestival=(s?:{kind?:unknown;course?:unknown})=>!!s&&(festivalKind(s.kind)||s.course!==undefined)
export const milkStops:Vec[]=[
  [-615,-.33,353],[-630,-.34,351],[-630,-.43,338],[-616,-.39,337],[-602,-.38,337],[-602,-.34,346]
]
export const handRadius=2.15
export const wok:Vec=[-1106,2.15,-430.2]
export const supplies:Vec[]=[[-1110.6,2.15,-433],[-1106,2.15,-436],[-1101.4,2.12,-433]]
export const food=['番茄','鸡蛋','米饭']
export const menu=[
  {title:'番茄炒蛋',items:[0,1]},
  {title:'蛋炒饭',items:[1,2]},
  {title:'番茄焖饭',items:[2,0]}
]
export const flipTicks=Math.round(1.12*RATE)
export const stockRadius=1.64
export const panRadius=2.1
export const line:Vec=[615,.38,243]
export const chairs:Vec[]=Array.from({length:6},(_,i)=>[626,.38,243+(i-2.5)*2.3])
export const rounds=5
export const seatRadius=1.08
export const restTicks=Math.round(1.84*RATE)
export const stoolHeight=.48
export const inside=(p:Vec,q:Vec,r:number)=>Math.abs(p[1]-q[1])<.9&&Math.hypot(p[0]-q[0],p[2]-q[2])<=r
export const onLine=(p:Vec)=>Math.abs(p[0]-line[0])<=1.85&&Math.abs(p[2]-line[2])<=7.7&&Math.abs(p[1]-line[1])<.85
export function festivalSpot(kind:FestivalKind,seat:number){
  if(kind==='milk')return {p:[-602,-.31,353+seat*1.04] as Vec,yaw:Math.PI/2,pitch:-.12}
  if(kind==='cook')return {p:[-1106+seat*1.48,2.15,-428] as Vec,yaw:0,pitch:-.31}
  return {p:[line[0],line[1],line[2]+seat*1.48] as Vec,yaw:-Math.PI/2,pitch:-.16}
}
export type RaceSeats={mode:'line'|'dash'|'rest';lit:number[];owners:number[];armed:boolean[]}
export const nextRunner=(s:Party)=>(s.carrier!+1)%s.players.length
export const taskSlot=(s:Party,i:number)=>{
  const a=s.stage*2%s.players.length
  return i===a?0:i===(a+1)%s.players.length?1:-1
}
export const stoveReady=(s:Party)=>s.stock?.[0]===2&&s.stock[1]===2
// A complete sweep takes 2.6 seconds. Leave room for a network round trip.
export const heat=(s:Party,tick:number)=>Math.max(0,tick-s.next!)%(RATE*2.6)/(RATE*2.6)
export const hot=(level:number)=>level>=.43&&level<=.8
export function canServe(s:Party,seat:number,p:Vec,tick:number){
  if(s.phase!=='live'||s.paused!==undefined||seat<0||seat>=s.players.length||tick>=s.until)return false
  if(s.kind==='milk')return !s.called&&s.stage<milkStops.length-1&&seat===nextRunner(s)&&inside(p,milkStops[s.stage],handRadius)
  return s.kind==='cook'&&s.flipped===undefined&&stoveReady(s)&&tick>=(s.safe??0)&&inside(p,wok,panRadius)
}
