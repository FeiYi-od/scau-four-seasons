// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {RoomActor} from './types'
import {discStart,discGoal,validRelay,type Relay} from './disc'

/** One opt-in game in the existing campus. The arrival lanes, flower beds and
 * finish line are local definitions. A server cannot supply a visit position. */
export const outings={
  disc:{title:'湖畔飞盘',place:'鄱阳湖',time:75,style:'合作',id:'district.poyang.court',
    point:[-324.9,-11.03,401.55] as Vec,rule:'隔湖传盘，合力接住六次。金圈对准同伴时会变绿，抛盘定点，跑进圈里自动接住。'},
  bloom:{title:'湖畔寻花',place:'鄱阳湖',time:100,style:'合作',id:'district.poyang.south',
    point:[-323.01,-11.14,432.27] as Vec,rule:'轮流传花讯。认花人和至少一位同伴站进同一个花圈，沿湖集齐四枚花印。'},
  fruit:{title:'烫手荔枝',place:'六一运动场',time:36,style:'追逐',id:'liuyi.kickoff',
    point:[-280.37655,-2.858,-587.55477] as Vec,rule:'追上同伴就能传出荔枝。铃响时还拿着，或出圈 2 秒，都会被烫一次。三轮比谁烫得少。'},
  still:{title:'一二三木头人',place:'东区运动场',time:60,style:'竞速',id:'district.weststand.field',
    point:[584.61,.4074,358.01] as Vec,rule:'绿灯跑，黄灯收脚，红灯停。动了就退回脚印，先过线的人赢。'}
}
export type Outing=keyof typeof outings
export const isOuting=(v:unknown):v is Outing=>typeof v==='string'&&Object.hasOwn(outings,v)
export const flowerNames=['木棉','紫荆','白兰'] as const
export const beds:Vec[][]=[
  [[-302,-6.72,420.9],[-302,-6.72,425.4]],
  [[-309,-8.67,420.9],[-309,-8.78,425.4]],
  [[-316,-10.28,420.9],[-316,-10.32,425.4]],
  [[-323,-11.05,420.9],[-323,-11.24,425.4]]
]
export const bloomRadius=1.85
export const grove:Vec=[-284,-2.87,-595]
export const radius=13
export const lengthM=46
export const finishX=outings.still.point[0]+lengthM
export const tagRange=2.25
export const pulses=[14,12,10]
export const horizontal=(a:Vec,b:Vec)=>Math.hypot(a[0]-b[0],a[2]-b[2])
export function startingSpot(kind:Outing,i:number,n:number){
  if(kind==='disc')return discStart(i)
  const seat=i-(n-1)/2
  if(kind==='still'){
    const [x,y,z]=outings.still.point
    return {p:[x,y,z+seat*1.48] as Vec,yaw:-Math.PI/2,pitch:.1}
  }
  if(kind==='fruit'){
    const yaw=i*2*Math.PI/n
    return {p:[grove[0]+Math.sin(yaw)*4,grove[1],grove[2]+Math.cos(yaw)*4] as Vec,yaw,pitch:.16}
  }
  // All six lanes descend the same open lawn towards the lake. Crossing
  // lanes avoids both the terrace benches and the retaining edge.
  return {p:[-295,-6.06,[421.8,424,420.8,425.1,419.7,426.2][i]] as Vec,yaw:Math.PI/2,pitch:-.185}
}
export function atStart(a:RoomActor,s:Party){
  const p=startingSpot(s.kind,s.players.indexOf(a.id),s.players.length).p
  return a.mode==='foot'&&Math.abs(a.p[1]-p[1])<.72&&horizontal(a.p,p)<1.25
}
export type PartyInput={op:'party';act:'ask';kind:Outing}|
  {op:'party';act:'join'|'drop'|'here'|'again';key:number}|
  {op:'party';act:'toss';key:number;turn:number}|
  {op:'party';act:'signal';key:number;stage:number}
export type Phase='offer'|'gather'|'count'|'live'|'over'
export type Party={
  key:number;kind:Outing;players:string[];phase:Phase;at:number;until:number;paused?:number
  ready:string[];stage:number;score:number[]
  // All time values are absolute room ticks. No clock or changing positions
  // are repeated in the room metadata while someone is running.
  next?:number;carrier?:number;safe?:number;outside?:number[]
  relay?:Relay
  seed:number;called?:boolean;back?:(number|null)[]
}
const integer=(n:unknown,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max
export function partyInput(v:Record<string,unknown>):v is Record<string,unknown>&PartyInput{
  if(v.op!=='party')return false
  const n=Object.keys(v).length
  if(v.act==='ask')return n===3&&isOuting(v.kind)
  if(!integer(v.key,1))return false
  if(v.act==='toss')return n===4&&integer(v.turn,0,128)
  return v.act==='signal'?n===4&&integer(v.stage,0,beds.length-1):
    n===3&&['join','drop','again','here'].includes(v.act as string)
}
export function validParty(s:any):s is Party{
  if(!s||!isOuting(s.kind)||!['offer','gather','count','live','over'].includes(s.phase)||
    !integer(s.key,1)||!integer(s.seed,0,65535)||!integer(s.stage,0,256)||
    !integer(s.at)||!integer(s.until,s.at)||!['paused','next','safe'].every(k=>s[k]===undefined||integer(s[k]))||
    !Array.isArray(s.players)||s.players.length<(s.phase==='offer'?1:2)||s.players.length>6||
    !Array.isArray(s.ready)||s.ready.length>s.players.length||!Array.isArray(s.score)||s.score.length!==s.players.length)return false
  const n=s.players.length
  if(new Set(s.players).size!==n||new Set(s.ready).size!==s.ready.length||
    !Array.from(s.players).every(x=>typeof x==='string'&&/^[\w.-]{1,32}$/.test(x))||
    !Array.from(s.ready).every(x=>s.players.includes(x))||
    !Array.from(s.score).every(x=>integer(x,0,64)))return false
  if(s.called!==undefined&&typeof s.called!=='boolean')return false
  if(s.carrier!==undefined&&!integer(s.carrier,0,n-1))return false
  if(s.outside!==undefined&&(!Array.isArray(s.outside)||s.outside.length!==n||!Array.from(s.outside).every(x=>integer(x))))return false
  if(s.back!==undefined&&(!Array.isArray(s.back)||s.back.length!==n||!Array.from(s.back).every(x=>x===null||integer(x,0,lengthM*10))))return false
  if(!validRelay(s))return false
  if(s.kind==='disc')return true
  if(s.kind==='bloom')return s.stage<=beds.length&&(s.phase!=='live'||s.stage<beds.length)
  if(s.kind==='fruit'&&s.stage>pulses.length)return false
  if(s.phase!=='live')return true
  return s.next!==undefined&&(s.kind==='still'?!!s.back:s.carrier!==undefined&&!!s.outside&&s.stage<pulses.length)
}
export const leader=(s:Party)=>s.stage%s.players.length
export const target=(s:Party,stage=s.stage)=>(s.seed>>(stage*2))%beds[stage].length
export const blossom=(s:Party,i:number,stage=s.stage)=>(Math.floor(s.seed/256)+stage+i)%flowerNames.length
export const desired=(s:Party,stage=s.stage)=>blossom(s,target(s,stage),stage)
export const trafficLight=(s:Party)=>(['go','slow','stop'] as const)[s.stage%3]
export const progress=(p:Vec)=>p[0]-outings.still.point[0]
export const validLane=(p:Vec)=>Math.abs(p[2]-outings.still.point[2])<=8&&Math.abs(p[1]-outings.still.point[1])<1.65
export function winners(s:Party){
  if(s.kind==='disc')return s.stage===discGoal?s.players:[]
  if(s.kind==='bloom')return s.stage===beds.length?s.players:[]
  const best=s.kind==='fruit'?Math.min(...s.score):1
  return s.players.filter((_,i)=>s.score[i]===best)
}
