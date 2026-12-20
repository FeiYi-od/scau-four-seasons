// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp,delta,dist,forward,mul,norm,right,vadd,yawQ} from '../kernel/math'
import {DT,HZ,type Actor} from '../kernel/protocol'
import type {BadmintonShot,BadmintonStroke} from './badminton'
import {corkRadius,fly,type Shuttle} from './badmintonFlight'
import {gripAt,rotateBy,type HandPose} from './handPose'
import {racketBed} from './racket'
import {crouchDepth} from './stance'

export type PortableRacket={
  id:string
  stroke?:BadmintonStroke
  cause?:number
  shuttle?:Shuttle
  launched?:number
  landed?:number
}
type Sweep=(from:Vec,to:Vec,r:number)=>{id:string;distance:number}|null
type Event={type:'racket.hit'|'racket.missed'|'racket.landed';p:Vec;speed?:number;obstacle?:string}
const local=(a:Actor,p:Vec,delay:number)=>rotateBy(delta(p,vadd(a.p,a.v,delay*DT)),yawQ(-(a.facing?.yaw??a.yaw)))
function fromHand(a:Actor){
  const p:Vec=[.022,1.017-.569*crouchDepth(a),-.521]
  return vadd(a.p,rotateBy(p,yawQ(a.facing?.yaw??a.yaw)))
}

/** A clear from rest feeds the first shuttle at the player's off hand.
 * Drop and smash without a shuttle are practice swings. For a moving
 * shuttle, commit to a reachable interception, never home in on a miss. */
export function freeSwing(a:Actor,tick:number,shot:BadmintonShot,aim=0){
  const bat=a.racket!
  if(bat.stroke&&tick-bat.stroke.at<14)return false
  const serve=shot==='clear'&&(!bat.shuttle||bat.landed!==undefined)
  let delay=serve?16:15,contact:Vec|undefined
  if(serve){
    contact=fromHand(a)
    bat.shuttle={p:[...contact],v:[0,0,0]}
    delete bat.landed;delete bat.launched
  }else if(bat.shuttle&&bat.landed===undefined){
    const q:Shuttle={p:[...bat.shuttle.p],v:[...bat.shuttle.v]}
    let best=Infinity
    for(let i=1;i<=26;i++){
      fly(q)
      const p=local(a,q.p,i),low=.569*crouchDepth(a)
      if(p[2]>.2||p[1]<.32||dist(p,[.195,1.35-low,-.01])>1.088)continue
      const cost=(p[1]+low-(shot==='smash'?2.05:1.48))**2+.003*(i-16)**2
      if(cost<best){best=cost;contact=[...q.p];delay=i}
    }
  }
  bat.stroke={start:tick,at:tick+delay,shot,aim,serve,done:false,
    ...(contact?{contact,local:local(a,contact,serve?0:delay)}:{})}
  return true
}

function relative(pose:HandPose,p:Vec){
  const [x,y,z,w]=pose.q
  return rotateBy(delta(p,pose.p),[-x,-y,-z,w])
}

// Check the current strings, not the intended wrist. An obstacle which
// arrested the real body can prevent the hit, even on a timed input.
function strikes(q:Shuttle,pose:HandPose,size:Vec){
  const [x,y,z]=delta(relative(pose,q.p),racketBed(size[1]))
  const inset=corkRadius+.006
  return (x/(size[0]*.465+inset))**2+(y/(size[1]*.184+inset))**2<=1&&Math.abs(z)<inset+size[2]*.5
}

export function practiceStep(a:Actor,tick:number,pose:HandPose,size:Vec,sweep:Sweep):Event[]{
  const bat=a.racket!,s=bat.stroke,q=bat.shuttle,events:Event[]=[]
  if(q&&bat.landed!==undefined){
    if(tick-bat.landed>=HZ){delete bat.shuttle;delete bat.landed;delete bat.launched}
  }else if(q&&bat.launched===undefined){
    q.p=fromHand(a)
  }else if(q){
    const prev:Vec=[...q.p]
    fly(q)
    let hit=sweep(prev,q.p,corkRadius)
    if(hit&&hit.distance<.06){
      // Short sweeps against large slabs can stop several millimetres
      // early. Refit the same surface from farther back. Never substitute
      // another object encountered along that extra segment.
      const step=delta(q.p,prev)
      const back=.084
      const refit=sweep(vadd(prev,step,-back/(norm(step)||1)),q.p,corkRadius)
      if(refit?.id===hit.id&&refit.distance>=back)hit={id:hit.id,distance:refit.distance-back}
    }
    if(hit||tick-bat.launched!>HZ*5){
      if(hit)q.p=vadd(prev,delta(q.p,prev),clamp(hit.distance/(dist(prev,q.p)||1)))
      events.push({type:'racket.landed',p:[...q.p],speed:norm(q.v),obstacle:hit?.id})
      q.v=[0,0,0];bat.landed=tick
    }
  }
  if(s&&!s.done&&tick>=s.at){
    s.done=true
    if(q&&bat.landed===undefined&&strikes(q,pose,size)){
      const clear=s.shot==='clear',smash=s.shot==='smash'
      const yaw=a.facing?.yaw??a.yaw
      const speed=clear?.18:smash?17:5.2
      q.v=mul(vadd(forward(yaw),right(yaw),s.aim*.46),speed)
      q.v[1]=clear?5.71:smash?-4:2.4
      if(clear){q.v[0]+=a.v[0]*.76;q.v[2]+=a.v[2]*.76}
      bat.launched=tick
      events.push({type:'racket.hit',p:[...q.p],speed:norm(q.v)})
    }else{
      if(q&&bat.launched===undefined)bat.launched=tick
      events.push({type:'racket.missed',p:gripAt(pose,racketBed(size[1]))})
    }
  }
  if(s&&tick-s.at>=36)delete bat.stroke
  if(!bat.stroke&&!bat.shuttle)delete bat.cause
  return events
}

export function validRacket(b:PortableRacket,tick:number,seq:number,playing:boolean):boolean{
  if(!b||typeof b!=='object')return false
  const s=b.stroke,q=b.shuttle
  const vec=(p:unknown):p is Vec=>Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<1e5)
  const past=(n:number)=>Number.isInteger(n)&&n>=0&&n<=tick
  if(b.cause!==undefined&&(!Number.isInteger(b.cause)||b.cause<1||b.cause>seq))return false
  if((!!s||!!q)!==(b.cause!==undefined)||playing&&b.cause!==undefined)return false
  if(s!==undefined&&(!s||!past(s.start)||!Number.isInteger(s.at)||s.at<=s.start||s.at>s.start+26||
    s.done!==(tick>=s.at)||tick-s.at>=36||!Number.isFinite(s.aim)||Math.abs(s.aim)>1||
    typeof s.serve!=='boolean'||!['clear','drop','smash'].includes(s.shot)||
    s.serve&&(!q||s.shot!=='clear')||s.local!==undefined&&!vec(s.local)||s.contact!==undefined&&!vec(s.contact)))return false
  if(q===undefined)return b.launched===undefined&&b.landed===undefined
  if(!q||!vec(q.p)||!vec(q.v)||norm(q.v)>50)return false
  if(b.launched===undefined)return !!s?.serve&&!s.done&&b.landed===undefined&&norm(q.v)===0
  if(!past(b.launched)||tick-b.launched>6*HZ+1)return false
  return b.landed===undefined||past(b.landed)&&b.landed>=b.launched&&tick-b.landed<HZ&&norm(q.v)===0
}
