// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Actor} from '../kernel/protocol'
import {approach,clamp,norm} from '../kernel/math'
import {DT,HZ} from '../kernel/protocol'
import {advance,fly,launch,predict} from './badmintonFlight'

export type BadmintonSide='player'|'opponent'
export type BadmintonShot='clear'|'drop'|'smash'
export type BadmintonFact={type:'badminton.hit'|'badminton.missed'|'badminton.net'|'badminton.landed'|'badminton.point'|'badminton.finished'
  side:BadmintonSide;p:Vec;shot?:BadmintonShot;reason?:string;speed?:number}
export type BadmintonStroke={start:number;at:number;shot:BadmintonShot;aim:number;serve:boolean;done:boolean;contact?:Vec;local?:Vec}
export type Badminton={
  center:Vec;phase:'serve'|'flight'|'point'|'finished';server:BadmintonSide
  score:[number,number];rally:number;best:number;shuttle:{p:Vec;v:Vec}
  landing?:Vec;ready:boolean;message:string;since:number
  player?:BadmintonStroke;opponent:{p:Vec;v:Vec;stroke?:BadmintonStroke}
  last?:BadmintonSide;crossed:boolean;meet?:Vec;meetAt?:number;landingAt?:number
  shot?:BadmintonShot;serveLane?:number;winner?:BadmintonSide
}
export const badmintonCourt={length:13.4,width:5.18,net:1.524,post:1.55,service:1.98,win:5}
function serveFrom(p:Vec,yaw:number):Vec{
  const s=Math.sin(yaw),c=Math.cos(yaw)
  // The non-racket hand pinches the skirt edge. Leave the cork hanging
  // below it, clear of the palm when inspected in first person.
  return [p[0]+.022*c-.521*s,p[1]+1.017,p[2]-.022*s-.521*c]
}
export function badmintonStart([x,y,z]:Vec):{p:Vec;yaw:number;pitch:number}{
  return {p:[x-4.35,y,z+1.05],yaw:-Math.PI/2,pitch:-.16}
}
export function createBadminton(center:Vec,tick:number):Badminton{
  const [x,y,z]=center
  return {center:[...center],phase:'serve',server:'player',score:[0,0],rally:0,best:0,
    shuttle:{p:serveFrom([x-4.35,y,z+1.05],-Math.PI/2),v:[0,0,0]},ready:true,message:'发球 · 高远或轻吊',since:tick,
    opponent:{p:[x+4.1,y,z-1.05],v:[0,0,0]},crossed:false}
}
type Player=Pick<Actor,'p'|'v'|'yaw'|'facing'>
const opposite=(side:BadmintonSide)=>side==='player'?'opponent':'player'
const names:Record<BadmintonShot,string>={clear:'高远球',drop:'网前吊球',smash:'扣杀'}
const dir=(s:BadmintonSide)=>s==='player'?1:-1
const ground=(b:Badminton)=>b.center[1]
function handTarget(q:Vec|undefined,p:Vec,yaw:number):Vec|undefined{
  if(!q)return
  const dx=q[0]-p[0],dz=q[2]-p[2],s=Math.sin(yaw),c=Math.cos(yaw)
  return [c*dx-s*dz,q[1]-p[1],s*dx+c*dz]
}
const reach=(p:Vec,feet:Vec,f:number)=>{
  const x=(p[0]-feet[0])*f,y=p[1]-feet[1],z=(p[2]-feet[2])*f
  // Centre the contact shell on the racket shoulder. The wrist can
  // extend about .55 m and the centre of the strings adds another .55 m.
  // Allow two centimetres of string-bed tolerance, never a remote hit.
  return x>=-.38&&y>.33&&x*x+(y-1.35)**2+(z-.195)**2<=1.12**2
}
function contactWindow(b:Badminton,p:Vec,v:Vec,side:BadmintonSide,shot:BadmintonShot,duration:number){
  const q={p:[...b.shuttle.p] as Vec,v:[...b.shuttle.v] as Vec}
  const f=dir(side),feet:Vec=[...p]
  let best=Infinity,delay=0,target:Vec|undefined
  for(let i=1;i<=duration;i++){
    fly(q)
    if(q.p[1]<=ground(b))break
    if((q.p[0]-b.center[0])*f>=0)continue
    feet[0]=p[0]+v[0]*DT*i;feet[2]=p[2]+v[2]*DT*i
    feet[1]=p[1]+v[1]*DT*i
    if(!reach(q.p,feet,f))continue
    const error=(q.p[1]-feet[1]-(shot==='smash'?2.2:1.46))**2+
      ((q.p[0]-feet[0])*f-.56)**2+.0025*(i-9)**2
    if(error<best){
      best=error;delay=i;target=[...q.p]
    }
  }
  return {delay,target}
}
export function swingBadminton(b:Badminton,a:Player,tick:number,shot:BadmintonShot,aim=0):boolean{
  if(!Number.isFinite(aim)||!['clear','drop','smash'].includes(shot))return false
  if((b.phase==='serve'&&b.server!=='player')||(b.phase==='flight'&&b.last==='player')||
    b.phase==='point'||b.phase==='finished'||(b.player&&tick-b.player.at<14))return false
  const serve=b.phase==='serve'
  const strike=serve?{delay:16,target:b.shuttle.p}:contactWindow(b,a.p,a.v,'player',shot,25)
  b.player={start:tick,at:tick+(strike.delay||9),serve,shot,aim:clamp(aim,-1,1),done:false,contact:strike.target}
  b.player.local=handTarget(strike.target,a.p,a.facing?.yaw??a.yaw)
  b.ready=false
  return true
}

function opponentMove(b:Badminton,tick:number){
  const o=b.opponent,[x,,z]=b.center
  const incoming=b.phase==='flight'&&b.last==='player'
  const serving=b.phase==='serve'&&b.server==='opponent'
  const receiving=b.phase==='serve'&&b.server==='player'
  const reacting=incoming&&tick-b.since>=(b.rally===1?10:14)
  const move=reacting&&b.meet
  const n=(b.score[0]*3+b.score[1]*7+b.rally)%10
  const attack=b.rally>=3&&(n===9||n===5)&&b.shot==='clear'
  const tx=move?clamp(move[0]-(attack?.42:0),x+.46,x+6.78):x+(serving?4.35:receiving?4.1:3.62)
  const tz=move?clamp(move[2],z-2.76,z+2.76):z+(serving||receiving?(b.score[1]%2?1:-1)*1.05:0)
  const dx=tx-o.p[0],dz=tz-o.p[2],d=Math.hypot(dx,dz)
  const cap=reacting?Math.max(2.55,3.78-.087*b.rally):2.9
  const speed=Math.min(cap,d*8,Math.sqrt(2*14*d))/(d||1)
  o.v[0]=approach(o.v[0],dx*speed,16*DT);o.v[2]=approach(o.v[2],dz*speed,16*DT)
  o.p[0]+=o.v[0]*DT;o.p[2]+=o.v[2]*DT
  if(o.stroke&&tick-o.stroke.at<22)return
  if(serving&&tick-b.since>=68){
    o.stroke={start:tick,at:tick+17,serve:true,shot:'clear',aim:0,done:false,contact:b.shuttle.p}
  }else if(reacting&&b.crossed&&b.meetAt){
    // Take a high clear early enough for an overhead stroke. A weak
    // reply below the tape needs lifting rather than a scripted smash.
    if(tick<b.meetAt-(attack?31:14))return
    let shot:BadmintonShot=b.rally<3?'clear':n===3||n===7?'drop':attack?'smash':'clear'
    const window=contactWindow(b,o.p,o.v,'opponent',shot,14)
    if(!window.delay)return
    if(shot==='smash'&&window.target![1]-o.p[1]<2.16)shot='clear'
    // Give the learner a predictable first exchange, then vary the
    // return lane. Camped cross-court smashes now give away some points.
    const aim=b.rally===1?[-.57,-.37,.56,-.28,.71,-.61,.25,-.45,.14][b.score[0]+b.score[1]]:
      [-.72,.62,-.35,.86,.3,-.85,.9,.59,-.53,.1][n]
    o.stroke={start:tick,at:tick+window.delay,serve:false,shot,aim,done:false,contact:window.target}
    o.stroke.local=handTarget(window.target,o.p,Math.PI/2)
  }
}

function impact(b:Badminton,a:Player,side:BadmintonSide,s:BadmintonStroke,tick:number):BadmintonFact{
  const {p}=b.shuttle,f=dir(side),[x,y,z]=b.center
  const feet=side==='player'?a.p:b.opponent.p
  const miss=():BadmintonFact=>({type:'badminton.missed',side,p:[...p],shot:s.shot})
  s.done=true
  if((p[0]-x)*f>-.04||(!s.serve&&(!b.crossed||!reach(p,feet,f))))return miss()
  const shot=s.shot
  // Aiming is lateral in the hitter's frame. A centred stick uses a
  // comfortable straight lane. The opponent must still run to the return.
  const look=side==='player'?clamp(-Math.cos(a.yaw)*2.2,-1,1):0
  const aim=Math.abs(s.aim)>.05?s.aim:look
  const lane=feet[2]>=z?1:-1
  const depth=s.serve?(shot==='drop'?2.55:5.24):
    shot==='clear'?(side==='opponent'&&b.rally===1?4.52:5.78):shot==='drop'?1.25:4.05
  const lateral=s.serve?-lane*(1.04+.88*Math.abs(aim)):
    Math.abs(aim)>.045?f*2.16*aim:clamp((feet[2]-z)*.75,-1.95,1.95)
  const target:Vec=[x+depth*f,y,z+lateral]
  b.shuttle.v=launch(p,target,b.center,shot,s.serve)
  s.contact=[...p];s.local=handTarget(p,feet,side==='player'?a.facing?.yaw??a.yaw:Math.PI/2)
  b.phase='flight';b.last=side;b.since=tick;b.crossed=false
  b.shot=shot;b.serveLane=s.serve?lane:undefined
  b.rally++;b.best=Math.max(b.rally,b.best)
  const outcome=predict(b.shuttle,b.center)
  b.landing=[outcome.landing[0],y,outcome.landing[2]]
  b.meet=outcome.meet;b.meetAt=outcome.at?tick+outcome.at:undefined
  b.landingAt=tick+outcome.ticks;b.ready=false
  b.message=(side==='player'?'':'对手 · ')+names[shot]
  return {type:'badminton.hit',side,shot,p:[...p],speed:norm(b.shuttle.v)}
}
function point(b:Badminton,tick:number,side:BadmintonSide,reason:string,events:BadmintonFact[]){
  b.server=side;b.phase='point';b.ready=false;b.since=tick
  b.score[side==='player'?0:1]++
  b.message=(side==='player'?'你得分':'对手得分')+' · '+reason
  const p:Vec=[...b.shuttle.p]
  events.push({type:'badminton.point',side,p,reason})
  if(Math.max(...b.score)>=badmintonCourt.win){
    b.phase='finished';b.winner=side
    b.message=side==='player'?'本局获胜':'本局结束'
    events.push({type:'badminton.finished',side,p})
  }
  const v=b.shuttle.v
  b.shuttle.v=reason==='下网'?[-.07*v[0],Math.min(0,.15*v[1]),.09*v[2]]:[0,0,0]
}
function nextServe(b:Badminton,tick:number){
  b.phase='serve';b.rally=0;b.since=tick;b.last=undefined;b.crossed=false
  b.player=undefined;b.opponent.stroke=undefined;b.landing=undefined;b.meet=undefined
  b.landingAt=undefined;b.meetAt=undefined;b.serveLane=undefined;b.shot=undefined
  b.message=b.server==='player'?'发球 · 高远或轻吊':'准备接发'
}
export function stepBadminton(b:Badminton,a:Player,tick:number):BadmintonFact[]{
  const events:BadmintonFact[]=[]
  if((b.phase==='point'||b.phase==='finished')&&norm(b.shuttle.v)>0){
    if(advance(b.shuttle,b.center,true)==='landed')b.shuttle.v=[0,0,0]
  }
  if(b.phase==='finished')return events
  if(b.phase==='point'&&tick-b.since>=Math.round(HZ*1.42))nextServe(b,tick)
  opponentMove(b,tick)
  if(b.phase==='point')return events
  if(b.phase==='serve'){
    b.shuttle.p=b.server==='player'?serveFrom(a.p,a.facing?.yaw??a.yaw):serveFrom(b.opponent.p,Math.PI/2)
    const valid=b.shuttle.p[0]<b.center[0]-.04
    b.ready=b.server==='player'&&!b.player&&valid
    if(b.server==='player')b.message=!valid?'退回己方场地发球':b.player?'发球':'发球 · 高远或轻吊'
  }else if(b.last){
    const contact=advance(b.shuttle,b.center,b.crossed)
    const p=b.shuttle.p
    if(contact==='crossed')b.crossed=true
    if(contact==='net'||contact==='landed'){
      const x=Math.abs(p[0]-b.center[0]),z=p[2]-b.center[2]
      const out=x>badmintonCourt.length*.5||Math.abs(z)>badmintonCourt.width*.5
      const fault=b.serveLane!==undefined&&(x<badmintonCourt.service||z*b.serveLane>0)
      const reason=contact==='net'?'下网':!b.crossed?'未过网':out?'出界':fault?'发球区错误':'落地'
      events.push({type:contact==='net'?'badminton.net':'badminton.landed',side:b.last,p:[...p],
        speed:norm(b.shuttle.v),reason})
      point(b,tick,reason==='落地'?b.last:opposite(b.last),reason,events)
      return events
    }
    b.ready=b.last==='opponent'&&b.crossed&&(!b.player||tick-b.player.at>=14)&&
      !!contactWindow(b,a.p,a.v,'player','clear',25).delay
    if(b.last==='opponent')b.message=b.ready?'挥拍':'对手 · '+names[b.shot??'clear']
  }
  const side=b.phase==='serve'?b.server:opposite(b.last!)
  const stroke=side==='player'?b.player:b.opponent.stroke
  if(stroke&&!stroke.done&&tick>=stroke.at){
    const fact=impact(b,a,side,stroke,tick)
    events.push(fact)
    if(fact.type==='badminton.missed'&&b.phase==='serve'){
      if(side==='player')b.player=undefined
      else b.opponent.stroke=undefined
    }
  }
  return events
}

const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const vec=(p:unknown):p is Vec=>Array.isArray(p)&&p.length===3&&p.every(finite)
const side=(s:unknown):s is BadmintonSide=>s==='player'||s==='opponent'
const shot=(s:unknown):s is BadmintonShot=>s==='clear'||s==='drop'||s==='smash'
const integer=(n:unknown):n is number=>finite(n)&&Number.isSafeInteger(n)&&n>=0
function stroke(s?:BadmintonStroke){
  return s===undefined||!!s&&integer(s.start)&&integer(s.at)&&s.at>=s.start&&s.at-s.start<=25&&shot(s.shot)&&
    finite(s.aim)&&Math.abs(s.aim)<=1&&typeof s.serve==='boolean'&&typeof s.done==='boolean'&&
    (s.contact===undefined||vec(s.contact))&&(s.local===undefined||vec(s.local))
}
export function validBadminton(x:unknown):x is Badminton{
  if(!x||typeof x!=='object')return false
  const b=x as Badminton
  return vec(b.center)&&vec(b.shuttle?.p)&&vec(b.shuttle?.v)&&norm(b.shuttle.v)<=60&&
    vec(b.opponent?.p)&&vec(b.opponent?.v)&&norm(b.opponent.v)<=7&&
    ['serve','flight','point','finished'].includes(b.phase)&&side(b.server)&&stroke(b.player)&&stroke(b.opponent.stroke)&&
    Array.isArray(b.score)&&b.score.length===2&&b.score.every(v=>integer(v)&&v<=badmintonCourt.win)&&
    integer(b.rally)&&integer(b.best)&&b.best>=b.rally&&integer(b.since)&&typeof b.message==='string'&&b.message.length<96&&
    typeof b.ready==='boolean'&&typeof b.crossed==='boolean'&&(b.last===undefined||side(b.last))&&
    (b.winner===undefined||side(b.winner))&&(b.shot===undefined||shot(b.shot))&&
    (b.meet===undefined||vec(b.meet))&&(b.landing===undefined||vec(b.landing))&&
    (b.meetAt===undefined||integer(b.meetAt))&&(b.landingAt===undefined||integer(b.landingAt))&&
    (b.serveLane===undefined||b.serveLane===1||b.serveLane===-1)&&
    (b.phase!=='flight'||!!(b.last&&b.shot&&b.landing&&b.landingAt&&b.rally))&&
    (b.phase==='finished'?(side(b.winner)&&b.score[b.winner==='player'?0:1]===badmintonCourt.win):
      Math.max(...b.score)<badmintonCourt.win)
}
