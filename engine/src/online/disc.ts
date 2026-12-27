// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {RATE,type RoomActor} from './types'
import type {Party} from './party'

/** Two banks of Poyang Lake. Height samples every two metres account
 * for both the crossfall and the curve towards the wooden landing. */
const banks=[-385,-318,-382,-321,-388,-315]
const starts=[0,0,4,4,-4,-4]
const centres=[371.5,385]
const grades=[
  [-10.86,-10.90,-10.93,-10.96,-11.06,-11.24,-11.40],
  [-10.60,-10.63,-10.59,-10.55,-10.52,-10.5,-10.72],
  [-11.14,-11.16,-11.19,-11.21,-11.26,-11.36,-11.43],
  [-11.0,-11.03,-11.0,-10.96,-10.92,-10.89,-10.97],
  [-10.62,-10.69,-10.74,-10.78,-10.91,-11.14,-11.38],
  [-10.01,-10.03,-10,-9.98,-9.97,-9.99,-10.18]
]
export const discGoal=6,catchRadius=1.68,drift=4.72
export const windup=Math.round(.21*RATE),recover=Math.round(1.35*RATE)
export const discLane=(no:number,offset=starts[no]):Vec=>{
  const u=Math.max(0,Math.min(6,(offset+6)/2)),a=Math.min(5,Math.floor(u)),h=grades[no]
  return [banks[no],h[a]+(h[a+1]-h[a])*(u-a),centres[no%2]+offset]
}
export function incline(no:number,z:number){
  const along=z-centres[no%2]
  return {dx:[-.074,.158,-.086,.106,-.064,.19][no],
    dz:(discLane(no,along+.8)[1]-discLane(no,along-.8)[1])/1.6}
}
export const discStart=(no:number)=>({p:discLane(no),yaw:(no%2?Math.PI/2:-Math.PI/2)-.164,pitch:-.12})
export type Throw={p:Vec;offset:number;start:number;end:number}
export type Relay={
  lanes:number[];receiver:number;turn:number;streak:number;best:number;readyAt:number;shot?:Throw;miss?:true;loose?:number
}
type Match=Party&{relay:Relay;carrier:number}
const onLawn=(p:Vec,lane:number)=>Math.abs(p[0]-banks[lane])<=3&&Math.abs(p[2]-centres[lane%2])<=7.2&&
  Math.abs(p[1]-discLane(lane,p[2]-centres[lane%2])[1])<1.35
export const canToss=(s:Party,index:number,p:Vec,tick:number)=>!!s.relay&&s.carrier===index&&s.phase==='live'&&
  s.paused===undefined&&!s.relay.shot&&tick>=s.relay.readyAt&&tick<s.until&&onLawn(p,s.relay.lanes[index])
function aim(s:Party,tick:number){
  const r=s.relay!
  // Wind moves a projected spot on the far bank. The server commits
  // just one offset on release. Neither peer submits a position or score.
  const a=(tick-r.readyAt)/RATE*(1.22+.11*r.streak)+(s.seed%43+r.turn)*1.77
  return r.shot?.offset??drift*Math.sin(a)
}
export function catchZone(s:Party,tick:number){
  return discLane(s.relay!.lanes[s.relay!.receiver],aim(s,tick))
}
export const nearDisc=(p:Vec,q:Vec)=>Math.hypot(p[0]-q[0],p[2]-q[2])<=catchRadius&&Math.abs(p[1]-q[1])<=1.1
function next(s:Match){
  const {carrier:i,relay:r}=s,side=r.lanes[i]%2
  const other=r.lanes.flatMap((l,j)=>l%2!==side?[j]:[])
  // With an odd team the smaller side has one extra return. Losing the
  // last player across the lawn still leaves the remaining two a short pass.
  if(!other.length)return (i+1)%r.lanes.length
  return other[Math.floor((r.turn+side)/2)%other.length]
}
export function startRelay(s:Party,tick:number){
  s.carrier=0
  s.relay={lanes:s.players.map((_,i)=>i),receiver:1,turn:0,streak:0,best:0,readyAt:tick}
}
export function leaveRelay(s:Party,seat:number,tick:number){
  const m=s as Match,r=m.relay,from=m.carrier,to=r.receiver
  r.lanes.splice(seat,1)
  m.carrier=from===seat?(to>seat?to-1:to):from-(from>seat?1:0)
  if(from===seat||to===seat){
    delete r.shot;delete r.miss;delete r.loose
    r.turn++;r.readyAt=tick;r.receiver=next(m)
  }else r.receiver=to-(to>seat?1:0)
}
export function toss(s:Party,a:RoomActor,turn:number,tick:number){
  const seat=s.players.indexOf(a.id),r=s.relay
  if(!r||seat<0||r.turn!==turn||!canToss(s,seat,a.p,tick))return
  const offset=+aim(s,tick).toFixed(3)
  r.shot={p:[...a.p],offset,start:tick,end:tick+windup+Math.round(RATE*(2.78-Math.min(4,r.streak)*.14))}
  delete r.miss;delete r.loose
}
export function playRelay(s:Party,crew:RoomActor[],tick:number){
  const m=s as Match,r=m.relay,shot=r.shot
  if(!shot||tick<shot.end)return
  // Give a late pose a small grace window, without making a second catch.
  const caught=nearDisc(crew[r.receiver].p,catchZone(s,tick))
  if(!caught&&tick<shot.end+Math.round(RATE*.22))return
  if(caught){
    s.score[r.receiver]++
    r.best=Math.max(r.best,++r.streak)
    if(++s.stage===discGoal)s.until=tick
  }else{r.streak=0;r.miss=true;r.loose=shot.offset}
  m.carrier=r.receiver;r.turn++
  r.receiver=next(m)
  r.readyAt=tick+(caught?Math.round(RATE*.58):recover)
  delete r.shot
}
export function validRelay(s:Party){
  const r=s.relay,n=s.players.length
  if(s.kind!=='disc')return r===undefined
  if(s.score.reduce((sum,score)=>sum+score,0)>s.stage)return false
  if(s.stage>discGoal||s.stage===discGoal&&s.phase==='live')return false
  if(s.phase!=='live'&&s.phase!=='over')return r===undefined
  const int=(z:unknown,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(z)&&Number(z)>=lo&&Number(z)<=hi
  if(!r||!int(s.carrier,0,n-1)||!int(r.receiver,0,n-1)||s.carrier===r.receiver||
    !Array.isArray(r.lanes)||r.lanes.length!==n||new Set(r.lanes).size!==n||!Array.from(r.lanes).every(k=>int(k,0,5))||
    !int(r.turn,s.stage,128)||!int(r.streak,0,r.best)||!int(r.best,0,s.stage)||!int(r.readyAt,s.phase==='live'?s.at:0)||
    (r.miss===undefined?r.loose!==undefined:r.miss!==true||r.shot!==undefined||
      !Number.isFinite(r.loose)||Math.abs(r.loose!)>drift))return false
  const f=r.shot
  return f===undefined||!!f&&Array.isArray(f.p)&&f.p.length===3&&[0,1,2].every(i=>Number.isFinite(f.p[i]))&&
    onLawn(f.p,r.lanes[s.carrier!])&&Number.isFinite(f.offset)&&Math.abs(f.offset)<=drift&&
    int(f.start,r.readyAt)&&int(f.end,f.start+2*RATE,f.start+3*RATE)
}
