// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import {clamp,delta,dist,dot,forward,plane,right,vadd,xyz} from '../kernel/math'
import type {Physics} from '../kernel/physics'
import {DT,G,HZ,type Actor} from '../kernel/protocol'
import {crouchDepth} from './stance'

type Side=-1|1
export type DribbleMode='auto'|'once'|'hold'
export type DribblePose={side:Side;phase:number}
type Cycle=DribblePose&{
  start:number
  release?:number
  bounce?:number
  catch?:number
  receive?:number
  pace?:number
  descent?:number
  ascent?:number
}
type Pending={charge:number;assist:boolean;tick:number;cause?:number}
export type Dribble={
  mode:DribbleMode
  side:Side
  next:number
  idle:number
  cause?:number
  cycle?:Cycle
  pending?:Pending
}
type Step={
  free?:boolean
  target?:Vec
  lost?:'blocked'|'out-of-reach'|'no-return'|'unsupported'
  shot?:Pending
  event?:'dribble.released'|'dribble.bounced'|'dribble.caught'
}

/** A ball can opt in without any court, active game or known asset.
 * A pack may also explicitly opt a tagged basketball out. */
export function canDribble(e?:Entity){
  return !!(e?.grip&&e.body?.mode==='dynamic'&&e.body.shape==='ball'&&
    (e.grip.dribble??e.tags?.includes('basketball')))
}
export function createDribble(tick:number):Dribble{
  return {mode:'auto',side:1,next:tick+14,idle:tick+HZ*2}
}
export function dribblePose(a:Actor):DribblePose|undefined{
  const c=a.dribble?.cycle
  return c?{side:c.side,phase:c.phase}:undefined
}
export function isLoose(d?:Dribble){
  return d?.cycle?.release!==undefined&&d.cycle.catch===undefined
}
export function chooseDribble(d:Dribble,mode:DribbleMode,side:Side|undefined,tick:number){
  d.mode=mode
  if(side)d.side=side
  if(mode!=='hold')d.next=d.idle=tick
}
export function deferThrow(a:Actor,charge:number,assist:boolean,tick:number,cause?:number){
  const d=a.dribble
  if(!d||!d.cycle&&!d.pending)return false
  if(!d.pending){
    d.pending={charge,assist,tick,cause}
    a.charge=charge
  }
  return true
}

function palm(a:Actor,yaw:number,speed:number,side:Side):Vec{
  const low=crouchDepth(a),run=clamp(speed/4.7)*(1-low)
  const h=.91-.39*low-.07*run
  // In a squat the flexed knee sweeps forward of the hip. Place the
  // rebound outside that arc, including the first stride of acceleration.
  const reach=.36+.065*run+.054*low
  return vadd(vadd(vadd(a.p,[0,h,0]),right(yaw),side*(.36+.034*run+.071*low)),forward(yaw),reach)
}
function safeFloor(p:Physics,foot:Vec,hand:Vec,id:string,step:Vec){
  const ignore=['player',id]
  let previous=foot[1]
  // Check the landing lane before a push. Carry the ball over a new stair
  // riser. A moving obstacle after release still belongs to the solver.
  for(const duration of [0,.19,.38]){
    const x=hand[0]+step[0]*HZ*duration,z=hand[2]+step[2]*HZ*duration
    const support=p.support([x,foot[1],z],.35,.41,ignore)
    if(!support||Math.abs(support.y-previous)>.115)return
    previous=support.y
    if(!duration&&Math.hypot(step[0],step[2])<.0007)return previous
  }
  return previous
}
function settle(d:Dribble,tick:number){
  delete d.cycle
  d.next=tick+1
  d.idle=tick+Math.round(2.32*HZ)+tick%49
  if(d.mode==='once')d.mode='hold'
}

/** The outgoing impulse is the only vertical input until the real sphere
 * returns to the palm. The controller never sets positions or fabricates a
 * floor bounce. A rebound is identified by an upward velocity in Rapier. */
export function stepDribble(p:Physics,e:Entity,a:Actor,tick:number,step:Vec,yaw:number,
  carry:Vec,turn:number,store=false):Step|undefined{
  const d=a.dribble
  if(!d||e.body?.shape!=='ball')return
  const id=e.id,body=p.object(id),point=p.p(id),r=e.body.radius
  let c=d.cycle
  const speed=HZ*Math.hypot(step[0],step[2])
  const moving=speed>.48
  // A pivot carries the hand through an arc comparable to the available
  // reach before the bounce returns. Keep possession during the plant,
  // then push off as the torso settles. An intentional tap still goes out.
  const pivoting=d.mode==='auto'&&Math.abs(turn)*.265>.56
  const hold=d.mode==='hold'||!!d.pending||a.charge>0||store||!a.grounded||(a.water?.depth??0)>.075
  if(!c){
    if(d.pending){
      if(dist(point,carry)<.11)return {shot:d.pending}
      if(tick-d.pending.tick>HZ)return {lost:'blocked'}
      return
    }
    if(hold||pivoting||tick<d.next||d.mode!=='once'&&!moving&&tick<d.idle)return
    // Pickups start at the prop, not in the hand. Wait until the original
    // collision-resolved spring has finished bringing it within reach.
    if(dist(point,carry)>.22)return
    const target=palm(a,yaw,speed,d.side)
    if(d.mode!=='once'&&safeFloor(p,a.p,target,id,step)===undefined){d.next=tick+10;return}
    c=d.cycle={side:d.side,phase:0,start:tick}
  }
  const hand=palm(a,yaw,speed,c.side)
  const low=crouchDepth(a)
  if(c.release===undefined){
    if(hold){settle(d,tick);return}
    const age=tick-c.start
    const lateral=dot(delta(point,a.p),right(yaw))*c.side
    const passing=clamp((.32-lateral)/.24)
    if(passing>0){
      const ahead=forward(yaw)
      hand[1]+=(.09+.11*low)*passing
      const lead=(.105+.07*low)*passing
      hand[0]+=ahead[0]*lead;hand[2]+=ahead[2]*lead
    }
    c.phase=.057*clamp(age/8)
    // During the first strides the player can still gain several m/s.
    // Keep the palm on the ball until the actual step matches the run.
    const accelerating=Math.abs(speed-(c.pace??speed))>.168
    c.pace=speed
    if(accelerating||pivoting){
      if(age>24){settle(d,tick);d.next=tick+9;return}
      return {target:hand}
    }
    if(age<8||dist(point,hand)>.17||lateral<.315){
      if(age>22)return {lost:'blocked'}
      return {target:hand}
    }
    const floor=safeFloor(p,a.p,hand,id,step)
    if(floor===undefined&&d.mode!=='once'){settle(d,tick);d.next=tick+10;return}
    const height=point[1]-(floor??a.p[1])-r
    if(height<.16){settle(d,tick);return}
    const elasticity=clamp(e.body.restitution??.72,.5,.96)
    const apex=Math.max(.3,hand[1]-(floor??a.p[1])-r+.055)
    const drive=clamp(speed/4.7)
    const down=Math.sqrt(Math.max(1.6,2*G*(apex/(elasticity*elasticity)-height)))+
      1.72+drive*drive*1.83-.62*low
    const incoming=Math.sqrt(down*down+2*G*height)
    const outgoing=incoming*elasticity
    const fall=(incoming-down)/G
    const rise=(outgoing-Math.sqrt(Math.max(0,outgoing*outgoing-2*G*(apex-.18))))/G
    c.descent=Math.max(2,Math.round(fall*HZ))
    c.ascent=Math.max(2,Math.round(rise*HZ))
    c.release=tick
    const duration=Math.max(.22,fall+rise)
    // Send a bounce slightly short of a full stride so that a walker
    // can stop without the ball always running on beyond the wrist.
    const lead=.71+.101*clamp((speed-2.45)/2.34)
    const vx=step[0]*HZ*lead+(hand[0]-point[0])/duration
    const vz=step[2]*HZ*lead+(hand[2]-point[2])/duration
    // A rolling contact preserves a runner's lead instead of braking
    // against a stationary ball. Once airborne the course is unassisted.
    body.setGravityScale(1,true)
    body.setLinvel(xyz([vx,-down,vz]),true)
    body.setAngvel(xyz([vz/r,0,-vx/r]),true)
    return {free:true,event:'dribble.released'}
  }
  if(c.catch===undefined){
    const age=tick-c.release,v=p.velocity(id)
    if(point[1]<a.p[1]-.25||age>HZ*.83)return {lost:'unsupported'}
    if(plane(point,a.p)>1.11||plane(point,hand)>.77&&plane(point,a.p)>.74)return {lost:'out-of-reach'}
    if(c.bounce===undefined){
      c.phase=.06+.36*clamp(age/c.descent!)
      if(v[1]>.1){
        c.phase=.43;c.bounce=tick
        // Read the actual rebound. A softer patch can still be collected
        // with a low hand; a dead ball must be picked up again normally.
        c.receive=clamp(point[1]-a.p[1]+v[1]*v[1]/(2*G)-.062,.454-.121*low,hand[1]-a.p[1]-.141)
        const gain=Math.max(0,c.receive+a.p[1]-point[1])
        c.ascent=Math.max(2,Math.round(HZ*(v[1]-Math.sqrt(Math.max(0,v[1]*v[1]-2*G*gain)))/G))
        return {free:true,event:'dribble.bounced'}
      }
      if(age>c.descent!+8&&Math.abs(v[1])<.24)return {lost:'no-return'}
      return {free:true}
    }
    const rise=tick-c.bounce
    c.phase=.43+.378*clamp(rise/c.ascent!)
    if(point[1]<Math.min(a.p[1]+c.receive!,hand[1]-.085)){
      if(v[1]<=0)return {lost:'no-return'}
      return {free:true}
    }
    const side=dot(delta(point,a.p),right(yaw))*c.side
    if(side<.04||plane(point,hand)>.41&&plane(point,a.p)>.73||plane(point,a.p)>.902)
      return {lost:'out-of-reach'}
    if(p.cast(vadd(a.p,[0,1.19-.435*low,0]),point,.063,['player',id]))return {lost:'blocked'}
    body.setGravityScale(0,true)
    c.catch=tick;c.phase=.81
    return {target:hand,event:'dribble.caught'}
  }
  const recovery=(tick-c.catch)*DT
  c.phase=.81+.19*clamp(recovery/.087)
  if(recovery<.087)return {target:hand}
  if(!hold&&moving&&d.mode==='auto'){
    d.cycle={side:d.side,phase:0,start:tick}
    return {target:hand}
  }
  settle(d,tick)
}

const time=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0
const validSide=(v:unknown)=>v===1||v===-1
export function validDribble(d:Dribble,tick:number,seq:number){
  if(!d||!validSide(d.side)||!['hold','once','auto'].includes(d.mode)||
    !time(d.next)||d.next>tick+HZ||!time(d.idle)||d.idle>tick+HZ*4)return false
  const c=d.cycle,q=d.pending
  if(d.cause!==undefined&&(!time(d.cause)||d.cause<1||d.cause>seq))return false
  if(d.pending!==undefined&&(!q||!time(q.tick)||q.tick>tick||tick-q.tick>HZ+1||typeof q.assist!=='boolean'||
    !Number.isFinite(q.charge)||q.charge<0||q.charge>1||
    q.cause!==undefined&&(!time(q.cause)||q.cause<1||q.cause>seq)))return false
  if(c===undefined)return true
  if(!c||!validSide(c.side)||!time(c.start)||c.start>tick||tick-c.start>HZ*2||
    !Number.isFinite(c.phase)||c.phase<0||c.phase>1||
    c.pace!==undefined&&(!Number.isFinite(c.pace)||c.pace<0))return false
  if(c.release===undefined)return c.bounce===undefined&&c.catch===undefined&&c.phase<.06
  if(!time(c.release)||c.release<c.start||c.release>tick||!time(c.descent)||!time(c.ascent)||
    c.descent<2||c.descent>HZ||c.ascent<2||c.ascent>HZ)return false
  if(c.bounce===undefined)return c.catch===undefined&&c.phase<=.42
  if(!time(c.bounce)||c.bounce<c.release||c.bounce>tick||
    !Number.isFinite(c.receive)||c.receive!<.2||c.receive!>1.15)return false
  return c.catch===undefined?c.phase>=.43&&c.phase<.81:
    time(c.catch)&&c.catch>=c.bounce&&c.catch<=tick&&c.phase>=.81
}
