// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Actor} from '../kernel/protocol'
import {receivingSpot,type CourtEntry} from './benchReturn'
import {approach,clamp,norm} from '../kernel/math'
import {DT,HZ} from '../kernel/protocol'
import {advance,fly,launch,predict,corkRadius} from './badmintonFlight'

export type SinglesLevel='training'|'friendly'|'challenge'
const tactics={
  training:{pace:3.08,react:21,recover:2.34,read:0,commit:0,reach:0},
  friendly:{pace:3.78,react:13,recover:2.9,read:1,commit:.16,reach:3.75},
  challenge:{pace:4.63,react:9,recover:3.56,read:1.36,commit:.25,reach:4.54}
} as const
const policy=(b:Badminton)=>tactics[b.level??'friendly']
export type BadmintonSide='player'|'opponent'
export type BadmintonShot='clear'|'drop'|'smash'
export type BadmintonFact={type:'badminton.hit'|'badminton.missed'|'badminton.net'|'badminton.landed'|'badminton.point'|'badminton.finished'
  side:BadmintonSide;p:Vec;shot?:BadmintonShot;reason?:string;speed?:number}
export type BadmintonStroke={start:number;at:number;shot:BadmintonShot;aim:number;serve:boolean;done:boolean;contact?:Vec;local?:Vec}
export type Badminton={
  center:Vec;level?:SinglesLevel;entry?:CourtEntry;phase:'invite'|'entering'|'serve'|'flight'|'point'|'finished';server:BadmintonSide
  score:[number,number];rally:number;best:number;shuttle:{p:Vec;v:Vec}
  landing?:Vec;ready:boolean;message:string;since:number
  player?:BadmintonStroke;opponent:{p:Vec;v:Vec;stroke?:BadmintonStroke;stride?:number}
  last?:BadmintonSide;crossed:boolean;meet?:Vec;meetAt?:number;landingAt?:number
  lastReason?:string;shot?:BadmintonShot;serveLane?:number;winner?:BadmintonSide;readLane?:number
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
export function createBadminton(center:Vec,tick:number,level:SinglesLevel='friendly'):Badminton{
  const [x,y,z]=center
  return {center:[...center],level,phase:'serve',server:'player',score:[0,0],rally:0,best:0,
    shuttle:{p:serveFrom([x-4.35,y,z+1.05],-Math.PI/2),v:[0,0,0]},ready:true,message:'发球 · 高远或轻吊',since:tick,
    opponent:{p:receivingSpot(center),v:[0,0,0]},crossed:false}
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
// Both players change diagonals with the score of the player who serves.
// The player looks along +X, so right is +Z and the other end is mirrored.
export function serviceSide(b:Badminton){
  return b.score[b.server==='player'?0:1]%2===0?1:-1
}
function inBox(b:Badminton,p:Vec){
  const [x,,z]=b.center, side=(p[2]-z)*serviceSide(b)
  return x-p[0]>=badmintonCourt.service+.08&&x-p[0]<=badmintonCourt.length/2-.08&&
    side>=.08&&side<=badmintonCourt.width/2-.08
}
/** Follow the ordinary walking motor between points. Directional input
 * always wins, including when a player deliberately leaves the court. */
export function returnToServe(b:Badminton,p:Vec,tick:number,v:Vec){
  if(b.entry){
    // Keep the authored net solid. Walk around its post on the open
    // aisle, then cut diagonally into the near service box. All motion
    // goes through the ordinary ground motor, including a player's input.
    const [x,,z]=b.center,dx=p[0]-x,dz=p[2]-z
    if(!b.entry.rematch&&tick-b.since<HZ*.53)return
    if(Math.abs(dx)>9||Math.abs(dz)>5.7)return
    if(dx>1.3&&Math.abs(dz)>2.8)b.entry.lane=dz<0?-1:1
    const lane=b.entry.lane
    // Cross the extension of the net about 80 cm beyond the post.
    const around=dx>-.98
    const tx=dx>1.45?1.06:around?-1.35:-4.35,tz=around?3.96*lane:1.05
    const range=Math.hypot(tx-dx,tz-dz)
    const speed=Math.min(b.entry.rematch?2.9:3.88,range*(around?8:5.5))
    v[0]=(tx-dx)*speed/(range||1);v[2]=(tz-dz)*speed/(range||1)
    return
  }
  if(b.phase==='point'?tick-b.since<15:b.phase!=='serve'||!!b.player||inBox(b,p))return
  const [x,,z]=b.center
  if(Math.abs(x-p[0])>8||Math.abs(p[2]-z)>3.55)return
  const dx=x-4.35-p[0],dz=z+serviceSide(b)*1.05-p[2],speed=Math.min(6,4.2/(Math.hypot(dx,dz)||1))
  v[0]=dx*speed;v[2]=dz*speed
}
export function swingBadminton(b:Badminton,a:Player,tick:number,shot:BadmintonShot,aim=0):boolean{
  if(!Number.isFinite(aim)||!['clear','drop','smash'].includes(shot))return false
  if(b.entry||b.phase==='invite'||(b.phase==='serve'&&b.server!=='player')||(b.phase==='flight'&&b.last==='player')||
    b.phase==='point'||b.phase==='finished'||(b.player&&tick-b.player.at<14))return false
  const serve=b.phase==='serve'
  if(serve){
    if(!inBox(b,a.p))return false
    if(shot==='smash')shot='clear'
  }
  const strike=serve?{delay:16,target:b.shuttle.p}:contactWindow(b,a.p,a.v,'player',shot,25)
  b.player={start:tick,at:tick+(strike.delay||9),serve,shot,aim:clamp(aim,-1,1),done:false,contact:strike.target}
  b.player.local=handTarget(strike.target,a.p,a.facing?.yaw??a.yaw)
  b.ready=false
  return true
}

// Read the receiver's balance at commitment. A short ball draws a
// deep defender in. A player stranded at the tape leaves the baseline open.
function returnPlan(b:Badminton,a:Player){
  const [x,,z]=b.center
  const strategy=policy(b)
  const depth=x-a.p[0]-a.v[0]*strategy.commit, drift=a.p[2]-z+a.v[2]*strategy.commit
  if(b.level==='training'){
    // Feed towards the learner, then ask for a step into the front court.
    const short=depth>3.9&&b.rally>=5&&b.shot!=='smash'
    return {shot:short?'drop' as const:'clear' as const,aim:clamp(-drift*.44,-.64,.64)}
  }
  const opening=b.serveLane!==undefined
  const pressing=b.level==='challenge'
  const defending=pressing&&opening&&Math.abs(b.readLane??0)>.32
  const attack=(!opening||pressing&&depth<3.52)&&b.shot==='clear'&&depth<strategy.reach&&
    !!b.meet&&b.meet[0]-x<6.12
  // A short serve cannot be smashed from below the tape. Return it
  // tight if the receiver is still deep; lift if they crowd the net.
  const push=defending&&depth>=3.52||pressing&&b.shot==='drop'&&depth>3.25
  const shot:BadmintonShot=attack?'smash':push?'drop':opening?'clear':depth>3.84?'drop':'clear'
  const wide=clamp(drift/1.3,-1,1)
  // A repeated winner teaches the receiver which sideline to shade.
  // A centred receiver gives the hitter two open sidelines. Hit down
  // the line from a wide contact rather than feeding the same body shot.
  const line=Math.abs(wide)<.56&&shot==='smash'?Math.sign(z-b.opponent.p[2])*.86:wide
  const aim=pressing?clamp(line*.99+(b.readLane??0)*.25,-.96,.96):
    opening&&Math.abs(b.readLane??0)>.35?(b.readLane??0)*.8:opening?-.54*serviceSide(b):shot==='drop'?wide*.54:
    shot==='smash'?clamp(wide*.78-.32,-.88,.88):wide*.85
  return {shot,aim}
}
function opponentMove(b:Badminton,a:Player,tick:number){
  const o=b.opponent,[x,,z]=b.center
  const incoming=b.phase==='flight'&&b.last==='player'
  const serving=b.phase==='serve'&&b.server==='opponent'
  const receiving=b.phase==='serve'&&b.server==='player'
  const strategy=policy(b)
  const reacting=incoming&&tick-b.since>=strategy.react+(b.serveLane!==undefined?-3:b.shot==='smash'?4:0)
  const move=reacting&&b.meet
  const plan=reacting?returnPlan(b,a):undefined
  const attack=plan?.shot==='smash'
  const reset=receiving||serving||b.phase==='point'
  const tx=move?clamp(move[0]-(attack?.42:0),x+.46,x+6.78):x+(reset?4.1:3.62)
  const tz=move?clamp(move[2],z-2.76,z+2.76):
    z+(reset?-serviceSide(b)*1.05:clamp(((b.landing?.[2]??z)-z)*.2+(b.readLane??0)*1.36*strategy.read,-1.35,1.35))
  const dx=tx-o.p[0],dz=tz-o.p[2],d=Math.hypot(dx,dz)
  const cap=reacting?Math.max(2.55,strategy.pace-.087*b.rally):strategy.recover
  const speed=Math.min(cap,d*8,Math.sqrt(2*14*d))/(d||1)
  o.v[0]=approach(o.v[0],dx*speed,16*DT);o.v[2]=approach(o.v[2],dz*speed,16*DT)
  o.p[0]+=o.v[0]*DT;o.p[2]+=o.v[2]*DT
  if(o.stroke&&tick-o.stroke.at<22)return
  if(serving&&tick-b.since>=68&&d<.16){
    const short=b.level==='challenge'&&x-a.p[0]>3.8
    o.stroke={start:tick,at:tick+17,serve:true,shot:short?'drop':'clear',aim:short?.54:0,done:false,contact:b.shuttle.p}
  }else if(reacting&&b.crossed&&b.meetAt){
    // Take a high clear early enough for an overhead stroke. A weak
    // reply below the tape needs lifting rather than a scripted smash.
    if(tick<b.meetAt-(attack?31:14))return
    let {shot,aim}=plan!
    const window=contactWindow(b,o.p,o.v,'opponent',shot,14)
    if(!window.delay)return
    const height=window.target![1]-o.p[1]
    // A defensive block absorbs a fast smash, even below the tape.
    if((shot==='smash'&&height<2.16)||(height<1.08&&b.shot!=='smash'))shot='clear'
    if(height<1.08)aim*=.55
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
  const height=p[1]-feet[1]
  if(s.serve&&side==='player'&&(!inBox(b,feet)||height>=1.15))return miss()
  const rescue=!s.serve&&s.shot==='smash'&&height<1.98
  const shot=rescue?'clear':s.shot
  s.shot=shot
  // Aiming is lateral in the hitter's frame. A centred stick uses a
  // comfortable straight lane. The opponent must still run to the return.
  const look=side==='player'?clamp(-Math.cos(a.yaw)*2.2,-1,1):0
  const aim=Math.abs(s.aim)>.05?s.aim:look
  const lane=f*serviceSide(b)
  const late=clamp((1.31-height)*1.1,0,1)
  const depth=s.serve?(shot==='drop'?2.55:5.24):
    shot==='clear'?(side==='opponent'&&(b.level==='training'||b.rally===1&&b.level!=='challenge')?4.52:5.78-late*1.45-(rescue?.8:0)):shot==='drop'?1.25+late*1.3:4.05
  const lateral=s.serve?-lane*(1.04+.88*Math.abs(aim)):
    Math.abs(aim)>.045?f*2.16*aim:clamp((feet[2]-z)*.75,-1.95,1.95)
  // Reaching late on a full-width shot carries the cork into the alley.
  // A controlled angle or braking before contact removes that risk. No dice.
  const velocity=side==='player'?a.v:b.opponent.v
  const outward=clamp((velocity[2]*Math.sign(lateral)-2.2)/2.8)
  const stretch=clamp((Math.abs(p[2]-feet[2])-.48)/.54)
  const pressure=s.serve?0:clamp((Math.abs(aim)-.78)/.22)*(.64*late+.56*outward+.19*stretch)
  const target:Vec=[x+depth*f,y,z+lateral+Math.sign(lateral)*pressure]
  b.shuttle.v=launch(p,target,b.center,shot,s.serve)
  s.contact=[...p];s.local=handTarget(p,feet,side==='player'?a.facing?.yaw??a.yaw:Math.PI/2)
  b.phase='flight';b.last=side;b.since=tick;b.crossed=false
  b.shot=shot;b.serveLane=s.serve?lane:undefined
  b.rally++;b.best=Math.max(b.rally,b.best)
  const outcome=predict(b.shuttle,b.center)
  b.landing=[outcome.landing[0],y,outcome.landing[2]]
  b.meet=outcome.meet;b.meetAt=outcome.at?tick+outcome.at:undefined
  b.landingAt=tick+outcome.ticks;b.ready=false
  b.message=(side==='player'?'':'对手 · ')+(rescue?'低手挑球':names[shot])
  return {type:'badminton.hit',side,shot,p:[...p],speed:norm(b.shuttle.v)}
}
function point(b:Badminton,tick:number,side:BadmintonSide,reason:string,events:BadmintonFact[]){
  if(policy(b).read&&side==='player'&&b.last==='player'&&b.shot==='smash'&&reason==='落地'){
    const wing=clamp((b.shuttle.p[2]-b.center[2])/2,-1,1)
    b.readLane=.38*(b.readLane??0)+.62*wing
  }else if(b.readLane!==undefined)b.readLane*=.46
  b.lastReason=reason
  b.server=side;b.phase='point';b.ready=false;b.since=tick
  b.score[side==='player'?0:1]++
  b.message=(side==='player'?'你得分':'对手得分')+' · '+reason
  const p:Vec=[...b.shuttle.p]
  events.push({type:'badminton.point',side,p,reason})
  if(Math.max(...b.score)>=badmintonCourt.win){
    b.phase='finished';b.winner=side
    b.opponent.v=[0,0,0]
    b.message=side==='player'?'本局获胜':'本局结束'
    events.push({type:'badminton.finished',side,p})
  }
  const v=b.shuttle.v
  b.shuttle.v=reason==='下网'?[-.07*v[0],Math.min(0,.15*v[1]),.09*v[2]]:[0,0,0]
}
function nextServe(b:Badminton,tick:number){
  b.lastReason=undefined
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
  if(b.entry||b.phase==='invite'||b.phase==='finished')return events
  if(b.phase==='point'&&tick-b.since>=Math.round(HZ*1.42))nextServe(b,tick)
  opponentMove(b,a,tick)
  if(b.phase==='point')return events
  if(b.phase==='serve'){
    b.shuttle.p=b.server==='player'?serveFrom(a.p,a.facing?.yaw??a.yaw):serveFrom(b.opponent.p,Math.PI/2)
    const valid=inBox(b,a.p)&&b.shuttle.p[1]-ground(b)<1.15
    b.ready=b.server==='player'&&!b.player&&valid
    if(b.server==='player')b.message=!valid?(serviceSide(b)>0?'回右区发球':'回左区发球'):b.player?'发球':'发球 · 高远或轻吊'
  }else if(b.last){
    const contact=advance(b.shuttle,b.center,b.crossed)
    const p=b.shuttle.p
    if(contact==='crossed')b.crossed=true
    if(contact==='net'||contact==='landed'){
      const x=Math.abs(p[0]-b.center[0]),z=p[2]-b.center[2]
      // A landing anywhere on the painted line is in. The doubles
      // alley is outside in singles. Score only a swept floor contact.
      const out=x>badmintonCourt.length*.5+corkRadius||Math.abs(z)>badmintonCourt.width*.5+corkRadius
      const fault=b.serveLane!==undefined&&(x<badmintonCourt.service-corkRadius||z*b.serveLane>corkRadius)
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
    (b.opponent.stride===undefined||finite(b.opponent.stride)&&b.opponent.stride>=0&&b.opponent.stride<1)&&
    (b.level===undefined||b.level==='training'||b.level==='friendly'||b.level==='challenge')&&
    (b.phase==='entering'?!!b.entry&&[1,-1].includes(b.entry.lane)&&
      (b.entry.manualLook===undefined||b.entry.manualLook===true)&&
      (b.entry.rematch===undefined||vec(b.entry.rematch)):b.entry===undefined)&&
    (b.phase!=='invite'&&b.phase!=='entering'||Array.isArray(b.score)&&!b.ready&&!b.rally&&!b.player&&!b.opponent.stroke&&!b.score[0]&&!b.score[1])&&
    ['invite','entering','serve','flight','point','finished'].includes(b.phase)&&side(b.server)&&stroke(b.player)&&stroke(b.opponent.stroke)&&
    Array.isArray(b.score)&&b.score.length===2&&b.score.every(v=>integer(v)&&v<=badmintonCourt.win)&&
    integer(b.rally)&&integer(b.best)&&b.best>=b.rally&&integer(b.since)&&typeof b.message==='string'&&b.message.length<96&&
    typeof b.ready==='boolean'&&typeof b.crossed==='boolean'&&(b.last===undefined||side(b.last))&&
    (b.winner===undefined||side(b.winner))&&(b.shot===undefined||shot(b.shot))&&
    (b.meet===undefined||vec(b.meet))&&(b.landing===undefined||vec(b.landing))&&
    (b.meetAt===undefined||integer(b.meetAt))&&(b.landingAt===undefined||integer(b.landingAt))&&
    (b.lastReason===undefined||['出界','发球区错误','下网','未过网','落地'].includes(b.lastReason))&&
    (b.readLane===undefined||finite(b.readLane)&&Math.abs(b.readLane)<=1)&&
    (b.serveLane===undefined||b.serveLane===1||b.serveLane===-1)&&
    (b.phase!=='flight'||!!(b.last&&b.shot&&b.landing&&b.landingAt&&b.rally))&&
    (b.phase==='finished'?(side(b.winner)&&b.score[b.winner==='player'?0:1]===badmintonCourt.win):
      Math.max(...b.score)<badmintonCourt.win)
}
