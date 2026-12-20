// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import {DT,HZ,G,type Actor} from '../kernel/protocol'
import {clamp,delta,dist,dot,forward,look,mul,norm,right,vadd,wave} from '../kernel/math'
import {crouchDepth} from './stance'

// Older checkpoints have no launch sample. They can finish the arc, but
// cannot certify a distance that was never observed.
export type Flight={start:number;peak:number;fall?:number;launch?:{at:Vec;relays:number;paired:boolean}}
export type Wrist='left'|'right'
export type Cable={
  hand?:Wrist
  host:string;point:Vec;from:Vec;start:number;travel:number;cause:number
  length:number;tension:number;rate:number
}
// next = catch-and-release relay. other = independent, sustained load.
// Historical, unlabelled cables belong to the right wrist.
export type Tether=Cable&{next?:Cable;other?:Cable}
export const wrist=(t:Cable):Wrist=>t.hand??'right'
export const spare=(t:Cable):Wrist=>wrist(t)==='left'?'right':'left'
export type Strike={host:string;point:Vec;distance:number}
export const lineReach=72
const range=lineReach,ferrule=.036
const skip=['player']
export const socket=(a:Actor):Vec=>vadd(a.p,[0,1.344-.492*crouchDepth(a),0])
export const flightTicks=(metres:number)=>Math.ceil(HZ*(.078+metres/133))
export const connected=(t:Cable,tick:number)=>tick-t.start>=t.travel

/** Static load-bearing geometry only. Page in a narrow strip for each
 * actual shot, including any pages still waiting for a broad-phase update.
 * Thin authored roof/glass triangles also count. A ray never attaches to
 * the horizon, a tree card from the renderer or a map landmark. */
function prepare(p:Physics,from:Vec,to:Vec){
  if(!p.stream)return
  const d=delta(to,from),n=Math.max(1,Math.ceil(Math.hypot(d[0],d[2])/17))
  for(let i=0;i<n;i++)p.stream.ensure(vadd(from,d,(i+.5)/n),8.61)
}
function contact(p:Physics,from:Vec,to:Vec,radius=ferrule){
  const hit=p.cast(from,to,radius,skip,true,undefined,true)
  const panel=p.stream?.data.cover?.cast(from,to)
  return panel&&(!hit||panel.distance<hit.distance)?panel:hit
}
export function pickLine(p:Physics,a:Actor,aim?:Vec,preview=false,hand?:Wrist):Strike|undefined{
  const from=socket(a),chain=!!a.tether||!!a.flight
  // A preview can read already loaded triangles and the cover index. Only a
  // committed cast may wake a tile. Recheck the actual first impact on fire.
  const previous=a.tether?.point
  const offsetHand=hand==='left'?1:hand==='right'?-1:0
  function scan(direction:Vec,d:number,manual:boolean){
    const to=vadd(from,direction,d)
    if(!preview)prepare(p,from,to)
    const hit=contact(p,from,to)
    if(!hit||hit.distance<2.25)return
    const point=vadd(from,direction,hit.distance)
    const diving=a.pitch<-.09&&(!a.grounded||point[1]<a.p[1]-.85)&&Math.hypot(point[0]-from[0],point[2]-from[2])>5.4
    // A player on a high roof can intentionally reach down to the far
    // facade. A level camera keeps the road out of the automatic fan.
    if(p.outside(point)||!manual&&!diving&&point[1]-from[1]<(chain?-.82:2.9))return
    if(previous&&dist(point,previous)<(manual?.45:3.1))return
    if(aim&&dist(point,aim)>.26)return
    return {host:hit.id,point,distance:hit.distance}
  }
  if(aim){
    const d=dist(from,aim)
    if(d>range||d<2.25)return
    return scan(mul(delta(aim,from),1/d),d+.1,true)
  }
  // Looking up at a particular ledge wins. For a level chase camera,
  // sample a fan above the forward bearing and score actual intersections.
  if(chain||a.pitch>.115||a.pitch<-.09){
    const ray=forward(a.yaw,a.pitch)
    const exact=scan(ray,55,false)??scan(ray,range,false)
    if(exact&&(!chain||exact.distance>4.6&&(a.pitch>.052||a.pitch<-.09)))return exact
  }
  // Extending reach must not let a distant wall win an ordinary ground
  // launch over a nearby ledge. Long reaches are for direct or aerial casts.
  const search=chain?range:55
  const pitch=clamp(a.pitch,chain?.21:.48,.98)
  const pitchFan=chain?[pitch,.426,.083,.647,.018,.862,1.11]:[pitch,.74,.345,.954,.223,1.146]
  const sideFan=chain?[0,-.11,.11,-.244,.244,-.415,.415,-.65,.65]:[0,-.145,.145,-.32,.32,-.574,.574,-.84,.84]
  let result:Strike|undefined,best=Infinity
  for(const ray of sideFan){
    const side=offsetHand?-offsetHand*ray:ray
    if(Math.abs(side)>best)break
    for(const angle of pitchFan){
      const offset=Math.abs(side)+.6*Math.abs(angle-pitch)
        +(side*offsetHand<0?.17:0)
      if(offset>=best)continue
      const hit=scan(forward(a.yaw+side,angle),search,false)
      if(!hit)continue
      const rise=hit.point[1]-from[1]
      const cost=offset+.007*Math.abs(hit.distance-23)+.052*Math.max(0,7-rise)
        +(chain?.083*Math.max(0,9-hit.distance):0)
      if(cost<best){best=cost;result=hit}
    }
  }
  if(!result){
    const guide:{to:Vec;distance:number;rank:number}[]=[]
    p.elevated(from,search,chain?-.76:2.96,to=>{
      const side=Math.abs(wave(look(from,to)-a.yaw))
      if(side>(chain?.773:.868))return
      const distance=dist(to,from)
      if(distance<3||distance>search)return
      const rise=to[1]-from[1],angle=Math.asin(rise/distance)
      if(angle<(chain?-.05:.193))return
      const rank=side+.65*Math.abs(pitch-angle)+.009*Math.abs(distance-20)+.08*Math.max(0,7-rise)
      guide.push({to,distance,rank})
    })
    guide.sort((p,q)=>p.rank-q.rank||p.to[0]-q.to[0]||p.to[2]-q.to[2])
    for(const {to,distance} of guide.slice(0,8)){
      const hit=scan(mul(delta(to,from),1/distance),distance,false)
      if(hit)return hit
    }
  }
  return result
}
export function lineSight(p:Physics,a:Actor,t:Tether){
  const from=socket(a),d=dist(from,t.point)
  if(d>range+7)return 'range'
  if(d<.38)return 'arrived'
  prepare(p,from,t.point)
  const hit=contact(p,from,t.point,.021)
  if(hit&&hit.distance<d-.185)return 'obstructed'
}

/** A unilateral cable. Tension acts on the torso, along the cable only.
 * Shorten during the initial pull, pump with forward, pay out with back.
 * Slack cannot push and a detached body keeps its tangential velocity.
 * The fixed-step character sweep still owns wall, floor and ceiling hits.
 * Units are metres, seconds and force per kilogram. */
function loadCable(a:Actor,t:Cable,tick:number){
  const time=(tick-t.start-t.travel)*DT
  const d=delta(t.point,socket(a)),length=Math.max(.05,norm(d)),n=mul(d,1/length)
  const intent=a.motion.forward,rapid=a.motion.sprint
  const lift=clamp(1-time/1.63)
  const inSpeed=Math.max((rapid?16:12.8)*Math.max(0,intent),(rapid?16:13)*Math.sqrt(lift))
  // Restrict payout near the attachment and ease off the winch before
  // hitting its stop. The motor slips under excess load.
  const target=intent<-.18?6.8*intent:inSpeed*clamp((t.length-2.3)/4)
  const prior=t.length
  const next=clamp(prior-DT*(t.rate+clamp(target-t.rate,-33*DT,37*DT)),2.24,range)
  t.rate=(prior-next)/DT
  // A take-up spring can wind unloaded turns faster than the motor.
  // It only removes real slack. It cannot add tension or accelerate a
  // free-falling player. Paying out deliberately leaves those coils free.
  t.length=intent>.18&&length+.047<next?Math.max(2.24,length+.047,next-9*DT):next
  const v=a.v
  const radial=dot(v,n)
  const lateral=vadd(v,n,-radial)
  const stretch=length-t.length
  const speed2=dot(lateral,lateral)
  const demand=stretch*272+(t.rate-radial)*29+speed2/Math.max(1.15,length)
  t.tension=clamp(demand*clamp((stretch+.096)/.083),0,4.35*G)
  // Back-drive the clutch when a physical wall or an impact resists
  // the motor. Do not store an unlimited elastic impulse on release.
  if(stretch>.58)t.length=Math.min(range,length-.58)
  const wish=vadd(mul(forward(a.yaw),Math.max(0,intent)),right(a.yaw),a.motion.right)
  const pump=vadd(wish,n,-dot(n,wish))
  if(pump[1]<0)pump[1]*=.14
  const drag=.014+.0021*Math.max(0,speed2-273)
  // A sideways input loads the tangent more strongly than pushing
  // straight along the winch. It cannot push against a slack cable.
  const steer=clamp(Math.abs(a.motion.right)+Math.max(0,intent)*Math.abs(Math.sin(a.yaw-Math.atan2(-v[0],-v[2]))))
  const scale=((rapid?11.2:7.3)+(rapid?10:8.7)*steer)/Math.max(1,norm(pump))
  return {n,guide:vadd(mul(pump,scale),lateral,-drag)}
}

/** Evaluate both unilateral constraints against the same incoming velocity.
 * Nearly parallel strands share a load. Opposing pulls cancel along their
 * common axis. Air steering is a single body input, even with two reels.
 * No positional projection, so the capsule keeps its real swept contact. */
export function pullLine(a:Actor,t:Tether,tick:number){
  const q=t.other
  if(q&&!connected(t,tick)){
    if(connected(q,tick))pullLine(a,q,tick)
    return
  }
  const l=loadCable(a,t,tick)
  let pull=mul(l.n,t.tension),guide=l.guide
  if(q&&connected(q,tick)){
    const r=loadCable(a,q,tick)
    const high=Math.max(t.tension,q.tension),low=Math.min(t.tension,q.tension)
    const overlap=clamp(dot(l.n,r.n))*low/Math.max(high,.001)
    const raw=vadd(pull,r.n,q.tension)
    const share=1/Math.max(1+overlap,norm(raw)/(4.35*G))
    t.tension*=share;q.tension*=share
    pull=mul(raw,share)
    const weight=(q.tension+.001)/(t.tension+q.tension+.002)
    guide=vadd(l.guide,delta(r.guide,l.guide),weight)
  }
  for(let j=0;j<3;j++)a.v[j]+=DT*(pull[j]+guide[j])
}
export function validCable(x:Cable,a:Actor,tick:number,seq:number,pending=false){
  const point=(v:Vec)=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e5)
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>
    !['host','point','from','start','travel','cause','length','tension','rate','hand'].includes(k)&&
    (pending||k!=='next'&&k!=='other'))||('hand' in x&&x.hand!=='left'&&x.hand!=='right')||
    typeof x.host!=='string'||!x.host||x.host.length>200||
    !point(x.point)||!point(x.from)||!Number.isSafeInteger(x.start)||x.start<0||x.start>tick||
    !Number.isSafeInteger(x.cause)||x.cause<=0||x.cause>seq)return false
  const d=dist(x.from,x.point)
  return d>=2.25-1e-5&&d<=range+.1&&x.travel===flightTicks(d)&&dist(socket(a),x.point)<=range+8&&
    Number.isFinite(x.length)&&x.length>=2.24&&x.length<=range+.1&&
    Number.isFinite(x.tension)&&x.tension>=0&&x.tension<=4.35*G&&Number.isFinite(x.rate)&&Math.abs(x.rate)<=16.01&&
    (connected(x,tick)||x.rate===0&&x.tension===0&&Math.abs(x.length-d)<1e-5)
}

export function validLine(t:Tether,a:Actor,tick:number,seq:number){
  if(!validCable(t,a,tick,seq))return false
  if(Object.hasOwn(t,'other')){
    const b=t.other
    return !Object.hasOwn(t,'next')&&!!b&&validCable(b,a,tick,seq,true)&&b.hand===spare(t)&&
      b.start>=t.start&&b.cause!==t.cause&&dist(t.point,b.point)>=.45
  }
  if(!Object.hasOwn(t,'next'))return true
  const q=t.next
  return !!q&&validCable(q,a,tick,seq,true)&&q.start>=t.start&&q.cause!==t.cause&&
    (q.hand===undefined||q.hand===spare(t))&&!connected(q,tick)&&dist(t.point,q.point)>=.45
}

/** Turn the released velocity towards the requested course on the XZ
 * plane. Gaze alone has no thrust. Banking redirects existing speed, never
 * vertical speed, and cannot stack propulsive impulses by wiggling. */
export function steerFlight(a:Actor){
  const {forward:y,right:x,sprint}=a.motion,v=a.v
  const reach=clamp(Math.hypot(x,y)),speed=Math.hypot(v[0],v[2])
  const heading=Math.atan2(-v[0],-v[2]),goal=a.yaw-Math.atan2(x,y)
  const diff=wave(goal-heading)
  // Low-speed corrections remain possible near the top of a vertical pull.
  // High-speed reversals describe an arc instead of an instant about-face.
  const rate=Math.min(3.85,(sprint?28:22)/Math.max(4,speed))*reach
  const turn=clamp(diff,-rate*DT,rate*DT)
  const yaw=speed<.1?goal:heading+turn
  const kick=reach*clamp(1-speed/(sprint?7:5.2))*(sprint?10:7.8)
  const next=Math.max(0,speed*(1-.064*DT)+kick*DT)
  v[0]=-Math.sin(yaw)*next;v[2]=-Math.cos(yaw)*next
}

export function validFlight(f:Flight,a:Actor,tick:number){
  if(!f||typeof f!=='object')return false
  if(Object.hasOwn(f,'launch')){
    const l=f.launch
    if(!l||typeof l!=='object'||Object.keys(l).some(k=>!['at','relays','paired'].includes(k))||
       !Array.isArray(l.at)||l.at.length!==3||![...l.at].every(v=>Number.isFinite(v)&&Math.abs(v)<1e5)||
       l.at[1]>f.peak+.03||typeof l.paired!=='boolean'||!Number.isSafeInteger(l.relays)||
       l.relays<0||l.relays>Math.floor((tick-f.start)/flightTicks(2.25)))return false
  }
  return Object.keys(f).every(k=>['start','peak','fall','launch'].includes(k))&&
    !a.grounded&&!a.riding&&!a.seated&&!a.transition&&!a.water?.swimming&&
    Number.isSafeInteger(f.start)&&f.start>=0&&f.start<=tick&&Number.isFinite(f.peak)&&
    f.peak>=a.p[1]-.03&&f.peak<1e5&&
    (f.fall===undefined||Number.isSafeInteger(f.fall)&&f.fall>=f.start&&f.fall<=tick)
}
