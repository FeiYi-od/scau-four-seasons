// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp,delta,dot,forward,mul,norm,plane,right,vadd,wave,xyz,zero} from '../kernel/math'
import {DT,G,HZ,type TravelState} from '../kernel/protocol'
import type {World} from '../kernel/world'
import {face} from './facing'
import {crouchDepth} from './stance'
import {feet} from './community/bound'
import {heightRatio,stature} from './community/stature'
import {canReact,drop,impactVelocity,react,response} from './community/impact'
import {toVehicle} from './riding'
import {bikeAim,strikeCast} from './strikeProps'
import {COMBO_WINDOW,FLOP_TICKS,meleeDuration,peakTick,stepProgress,strikePose,strikeRadius,toWorld,windTicks,
  type Aim,type StrikeKind} from './strike'
export {COMBO_WINDOW,FLOP_TICKS,PUNCH_HIT,KICK_HIT,PUNCH_TICKS,KICK_TICKS,meleeCooldown,meleeDuration} from './strike'

export type MeleeOp='attack'|'punch'|'kick'|'flop'
export type MeleeState={
  kind:StrikeKind;side:-1|1;start:number;hit:boolean;combo:number;cause?:number
  // Optional for saves made mid-swing before targeted strikes.
  aim?:Aim;stop?:number;running?:boolean
}
export type RagdollState={start:number;until:number;impulse:Vec;cause?:number;origin?:Vec}

type Emit=(type:string,subject?:string,target?:string,data?:Record<string,unknown>,cause?:number)=>{id:number}
type Focus={id:string;along:number;across:number;y:number;low:boolean;score:number}

// Aim is an adjustment at wind-up, never a promise of a hit. Occlusion,
// displacement, sidestepping and a new obstacle are resolved at contact.
function focus(w:World,op:MeleeOp){
  const s=w.state,a=s.actor,p=w.physics,f=forward(a.yaw),r=right(a.yaw)
  let best:Focus|undefined
  const consider=(id:string,at:Vec,low:boolean,broad=false)=>{
    const diff=delta(at,a.p),along=dot(f,diff),across=dot(r,diff),y=diff[1]
    if(along<.22||along>(broad?1.72:1.42)||Math.abs(across)>.078+along*.29||
      y<-.08||y>1.68||op==='punch'&&y<.39)return
    const score=along+Math.abs(across)*1.45
    if(best&&score>=best.score)return
    const start=vadd(a.p,[0,low?.6:1.19,0])
    const obstruction=p.cast(start,at,.04,['player'])
    if(obstruction&&obstruction.id!==id)return
    best={id,along,across,y,low,score}
  }
  if(s.social)for(const e of w.society.rows){
    const m=s.social.people[e.id]
    if(!m||!w.society.active(e.id,s.social)||plane(a.p,m.p)>2.9||!canReact(w,e.id,m))continue
    const h=(1.29-.34*(m.crouch??0))*heightRatio(stature(w,e.id,m))
    consider(e.id,vadd(feet(m,s.tick),[0,h,0]),false)
  }
  for(const id of p.dynamic){
    if(p.stored.has(id)||id===a.held)continue
    const at=p.p(id)
    if(plane(at,a.p)>1.62)continue
    consider(id,at,at[1]-a.p[1]<.73)
  }
  for(const id of p.wheelieBins){
    const at=p.p(id)
    if(plane(at,a.p)<1.85)consider(id,vadd(at,[0,p.looseBins.has(id)?0:.23,0]),at[1]-a.p[1]<.4,true)
  }
  for(const e of w.rides){
    if(!e.ride||e.ride.cabin||e.ride.cart)continue
    const at=p.p(e.id)
    if(plane(at,a.p)<1.85)consider(e.id,bikeAim(w,e.id,e.ride,at),at[1]-a.p[1]<.47,true)
  }
  return best as Focus|undefined
}

function aimStrike(w:World,op:Exclude<MeleeOp,'flop'>,side:-1|1,combo:number){
  const a=w.actor,t=focus(w,op),low=a.pitch<-.52||t?.low
  const kind:StrikeKind=op==='attack'?(low||combo%3===0?'kick':'punch'):op
  const kick=kind==='kick'
  const crouch=crouchDepth(a)
  // Wind-up commits to a reachable line. A lowered hip cannot extend
  // a standing front kick to belt height. Aim for the nearer shin and
  // let the shared arc shorten, even when the target is just out of range.
  const y=kick?(low?clamp(t?.low?t.y:.167,.155,.56):clamp(t?.y??.86,.55,.94-.41*crouch)):
    clamp(t?.y??1.31+a.pitch*.27,.679,1.48-.46*crouch)
  const turn=t?clamp(Math.atan2(t.across,t.along),-.24,.24):0
  const yaw=wave(a.yaw-turn)
  const m=t&&w.state.social?.people[t.id],now=w.state.tick
  const shin=m&&kick?.085*side*Math.abs(Math.cos(m.yaw-yaw))*clamp((.74-y)/.16):0
  const x=t?clamp(t.across*Math.cos(turn)-t.along*Math.sin(turn)+shin,-.125,.125):side*(kick?.055:.045)
  // Account for the remaining balance step at wind-up. Never retarget,
  // change heading or lengthen the leg if the receiver moves away.
  const retreat=m?.impact?clamp(dot(forward(yaw),delta(feet(m,now+peakTick(kind)),feet(m,now))),0,kick?.235:.06):0
  const stopAt=m?(kick?1.125-.127*crouch:.951):kick?(low?.8:.98):.8
  const step=clamp((t?.along??(kick?1.13:.94))-stopAt+retreat,.018,kick?.238:.215)
  return {kind,aim:{x,y,yaw,step}}
}

export function startMelee(w:World,op:MeleeOp,emit:Emit,cause?:number):string|undefined{
  const s=w.state,a=s.actor
  if(op==='flop'){
    const fwd=forward(a.yaw)
    const runSpeed=Math.max(0,dot(a.v,fwd))
    const launch=3.6+Math.min(4.2,runSpeed*.82)
    const impulse:Vec=[
      fwd[0]*launch+a.v[0]*.28,
      Math.max(1.85,2.25+a.v[1]*.35),
      fwd[2]*launch+a.v[2]*.28
    ]
    delete s.melee
    if(a.stance?.low)a.stance={phase:a.stance.phase,low:false}
    s.ragdoll={start:s.tick,until:s.tick+FLOP_TICKS,impulse,cause,origin:[...a.p]}
    a.v=[impulse[0]*.65,Math.max(1.2,impulse[1]*.6),impulse[2]*.65]
    a.grounded=false
    emit('ragdoll.started','player','flop',{
      speed:Number(norm(impulse).toFixed(2)),
      impulse:Number((norm(impulse)*56).toFixed(1)),
      at:[...a.p],
      vel:[...impulse]
    },cause)
    return
  }

  const prev=s.melee
  const chained=!!prev&&s.tick-prev.start<COMBO_WINDOW
  const combo=chained?prev.combo+1:1,side=chained&&prev.side===1?-1:1
  const {kind,aim}=aimStrike(w,op,side,combo)
  a.facing=face(aim.yaw)
  s.melee={kind,side,start:s.tick,hit:false,combo,cause,aim,running:dot(a.v,forward(aim.yaw))>3.65}
  emit('melee.swing','player',undefined,{kind,side},cause)
}

const interrupted=(s:TravelState)=>{
  const a=s.actor
  return a.riding||a.seated||a.held||a.tether||a.transition||a.righting||a.water?.swimming||s.badminton||s.football||s.collection?.lifting
}

// Add to the existing swept walking request. Do not warp, push through
// walls, drive a slide after impact or inject momentum into normal gait.
export function strikeStep(s:TravelState,d:Vec){
  const m=s.melee
  if(!m?.aim||m.hit||!s.actor.grounded||interrupted(s))return
  const age=s.tick-m.start
  if(age<=0||age>peakTick(m.kind))return
  const stride=(stepProgress(m.kind,age)-stepProgress(m.kind,age-1))*m.aim.step
  const dir=forward(m.aim.yaw),extra=Math.max(0,stride-Math.max(0,dot(d,dir)))
  d[0]+=dir[0]*extra;d[2]+=dir[2]*extra
}

export function flopStep(w:World){
  const a=w.actor
  a.v[1]=clamp(a.v[1]-G*DT,-16,12)
  const drag=a.grounded?.972:.985
  a.v[0]*=drag;a.v[2]*=drag
  const step=w.physics.move('player',mul(a.v,DT))
  a.grounded=step.grounded
  if(a.grounded&&a.v[1]<0)a.v[1]=0
}

export function stepMelee(w:World,emit:Emit,previous:Vec,objects:Map<string,Vec>){
  const s=w.state,a=s.actor
  if(s.ragdoll){
    const r=s.ragdoll
    if(s.tick>=r.until){
      delete s.ragdoll
      a.v=zero()
      emit('ragdoll.recovered','player',undefined,{duration:(s.tick-r.start)/HZ},r.cause)
    }
    return
  }
  const m=s.melee
  if(!m)return
  const age=s.tick-m.start
  if(age>=COMBO_WINDOW||interrupted(s)||plane(a.p,previous)>.45){delete s.melee;return}
  if(m.hit)return
  if(age>peakTick(m.kind)){m.hit=true;return}
  if(m.aim){
    // Retain the basis identity while locked. Replacing it on every
    // substep looks like a teleport to the presentation interpolator.
    const f=a.facing??=face(m.aim.yaw)
    delete f.course;delete f.pivot
    Object.assign(f,face(m.aim.yaw))
  }
  if(age<=windTicks(m.kind))return
  const yaw=m.aim?.yaw??a.yaw
  const point=(t:number,p:Vec)=>toWorld(p,yaw,strikePose({...m,phase:t/meleeDuration(m.kind)}).point)
  const from=point(age-1,previous),to=point(age,a.p),radius=strikeRadius(m.kind)
  const hit=firstContact(w,from,to,radius,objects)
  if(hit){
    const frac=clamp(hit.fraction)
    m.hit=true
    m.stop=age-1+frac
    const centre=vadd(from,delta(to,from),frac)
    const at=vadd(centre,forward(yaw),radius)
    const strength=.63+.37*clamp((m.stop-windTicks(m.kind))/(peakTick(m.kind)-windTicks(m.kind)))
    if(!resolveStrike(w,m,emit,hit.id,at,yaw,strength))
      emit('melee.blocked','player',hit.id,{kind:m.kind,at},m.cause)
  }else if(age===peakTick(m.kind)){
    m.hit=true
    emit('melee.missed','player',undefined,{kind:m.kind},m.cause)
  }
}

// Earliest root of |from + u*d|² = radius² in the moving object's frame.
function sphereEntry(from:Vec,d:Vec,radius:number){
  const c=dot(from,from)-radius*radius
  if(c<=0)return 0
  const a=dot(d,d),b=dot(from,d),disc=b*b-a*c
  if(a<1e-12||b>=0||disc<0)return Infinity
  return (-b-Math.sqrt(disc))/a
}

/** Sweep through a local body profile. Horizontal sections are ellipses
 * aligned to the resident, with a separate gap between the shins. The
 * travelling capsule used for walking is much wider than the shirt. */
function residentEntry(start:Vec,velocity:Vec,yaw:number,size:number,lower:number,r:number){
  const lateral=right(yaw),ahead=forward(yaw)
  const x=dot(start,lateral),z=dot(start,ahead),dx=dot(velocity,lateral),dz=dot(velocity,ahead)
  let first=Infinity
  const region=(cx:number,cz:number,width:number,depth:number,bottom:number,top:number)=>{
    const a=width*size+r,b=depth*size+r
    const from:Vec=[(x-cx*size)/a,0,(z-cz*size)/b],sweep:Vec=[dx/a,0,dz/b]
    let u=sphereEntry(from,sweep,1)
    if(u>1||u>=first)return
    const y=start[1]+velocity[1]*u,min=bottom*size-r,max=top*size+r
    if(y<min||y>max){
      if(Math.abs(velocity[1])<1e-7)return
      u=((y<min?min:max)-start[1])/velocity[1]
      if(u<0||u>1||u>=first||(from[0]+sweep[0]*u)**2+(from[2]+sweep[2]*u)**2>1)return
    }
    first=u
  }
  region(0,.011,.089,.097,1.48-lower,1.74-lower)
  region(0,-.005,.166,.112,1.112-lower,1.445-lower)
  region(0,-.017,.137,.089,.738-lower,1.073-lower)
  for(const side of [-1,1])region(.091*side,.004,.063,.074,.043,Math.max(.16,.731-lower))
  return first
}

function firstContact(w:World,from:Vec,to:Vec,r:number,objects:Map<string,Vec>){
  const p=w.physics,s=w.state,d=delta(to,from),length=norm(d)
  let id:string|undefined,fraction=Infinity
  const ignore=['player']
  // The locomotion capsule reserves personal space. Narrow it to the
  // fitted chest / pelvis profile for combat, including moving people.
  if(s.social)for(const e of w.society.rows){
    const m=s.social.people[e.id]
    if(!m||!w.society.active(e.id,s.social)||plane(m.p,from)>2.7)continue
    ignore.push(e.id)
    const at=feet(m,s.tick),size=heightRatio(stature(w,e.id,m))
    const lower=Math.max(.35*(m.crouch??0),drop(m.impact,s.tick))
    const before=m.impact?feet(m,s.tick-1):delta(at,mul(m.v,DT))
    const u=residentEntry(delta(from,before),delta(d,delta(at,before)),m.yaw,size,lower,r)
    if(u>1||u>=fraction)continue
    fraction=u;id=e.id
  }
  for(const [key,before] of objects){
    if(p.stored.has(key)||plane(from,before)>2)continue
    const b=w.defs.get(key)?.body
    if(b?.shape!=='ball')continue
    const after=p.p(key)
    ignore.push(key)
    const u=sphereEntry(delta(from,before),delta(d,delta(after,before)),r+b.radius)
    if(u<fraction){fraction=u;id=key}
  }
  const solid=strikeCast(w,from,to,r,ignore)
  if(solid&&solid.distance<=fraction*length+1e-6){
    id=solid.id;fraction=solid.distance/length
  }
  if(fraction>1)id=undefined
  // Include the space between the body and a chambered hand/foot.
  // This catches a thin wall even if the sweep starts beyond it.
  const start:Vec=[s.actor.p[0],from[1],s.actor.p[2]]
  const shield=strikeCast(w,start,from,r*.88,ignore)
  if(shield&&(!id||shield.id!==id))return {id:shield.id,fraction:0}
  return id?{id,fraction}:undefined
}

function resolveStrike(w:World,m:MeleeState,emit:Emit,id:string,at:Vec,yaw:number,strength:number){
  const s=w.state,p=w.physics,kick=m.kind==='kick',dir=forward(yaw)
  const speed=(kick?7.9:5.85)*strength
  const event=(mass:number,velocity:number,effect:string)=>emit('melee.hit','player',id,{
    kind:m.kind,speed:Number(velocity.toFixed(2)),impulse:Number((mass*velocity).toFixed(2)),
    at,dir,response:effect
  },m.cause)
  const person=s.social?.people[id]
  if(person){
    if(!canReact(w,id,person))return false
    const effect=response(person,m.kind,s.tick,!!m.running)
    const hit=event(5.6,speed,effect)
    const reaction=react(w,id,person,effect,dir,m.side,hit.id)
    if(effect==='fall'){
      const vel=impactVelocity(reaction)
      emit('ragdoll.started',id,'player',{speed:norm(vel),impulse:56*norm(vel),at,vel},hit.id)
    }
    return true
  }
  const c=s.collection,bin=c?.bins[id]
  if(bin&&c){
    if(c.duty.includes(id)||c.train.includes(id)||p.remoteBins.has(id)||p.occupiedBin===id||w.binRide?.shared?.occupied(id))return false
    bin.free=true
    if(!p.looseBins.has(id))p.freeBin(id,true)
    const o=p.object(id)
    const push=(kick?3.65:2.28)*strength
    o.applyImpulse(xyz([dir[0]*push*11,(kick?10.5:5.8)*strength,dir[2]*push*11]),true)
    const off=dot(delta(at,p.p(id)),right(yaw))
    const spin=(kick?5.1:3.7)*strength
    o.setAngvel(xyz([dir[2]*spin,clamp(off*7,-2.7,2.7),-dir[0]*spin]),true)
    event(11,push,'topple')
    return true
  }
  const e=w.defs.get(id),v=s.vehicles[id]
  if(e?.ride&&v&&!e.ride.cabin&&!e.ride.cart&&e.body?.shape==='box'){
    if(v.fall&&v.fall.phase!=='down'&&v.fall.phase!=='loose')return false
    const push=(kick?2.65:1.78)*strength
    const hit=event(e.body.mass??46,push,'topple')
    const lateral=dot(dir,right(v.yaw))
    const tipSign=Math.abs(lateral)>.15?-Math.sign(lateral):m.side
    const cause=v.fall?hit.id:emit('vehicle.tipping',id,'player',{
      lateral:lateral*push,available:push*push,barrier:1
    },hit.id).id
    if(v.fall?.phase!=='loose')p.balance(e,'loose',v.steer)
    const o=p.object(id)
    const ang=toVehicle([0,0,tipSign*(kick?4.4:3.3)*strength],v.yaw,v.pitch)
    ang[1]+=m.side*(kick?1.24:.86)
    o.setLinvel(xyz([dir[0]*push,.39,dir[2]*push]),true)
    o.setAngvel(xyz(ang),true)
    v.fall={phase:'loose',cause,since:s.tick,quiet:0}
    v.speed=v.steerRate=0
    delete v.axles;delete v.coast;delete v.engine
    return true
  }
  if(!p.dynamic.includes(id)||p.stored.has(id)||s.actor.held===id)return false
  const body=p.object(id)
  if(!body.isDynamic())return false
  const mass=body.mass(),push=speed*clamp(1.66/Math.sqrt(mass),.24,1.52)
  // Resolve the lever arm at the contact, with bounded eccentricity for
  // tiny loose props. Keep existing momentum and let Rapier transfer it.
  const centre=p.p(id),lever=delta(at,centre)
  const point=vadd(centre,lever,Math.min(.58,.075/Math.max(.001,norm(lever))))
  const impulse=mul([dir[0],kick?.29:.21,dir[2]],mass*push)
  body.applyImpulseAtPoint(xyz(impulse),xyz(point),true)
  const spin=body.angvel(),angular=Math.hypot(spin.x,spin.y,spin.z)
  if(angular>24)body.setAngvel(xyz(mul([spin.x,spin.y,spin.z],24/angular)),true)
  event(mass,norm(impulse)/mass,'push')
  return true
}

export function validMelee(s:TravelState,seq:number){
  const m=s.melee
  if(m!==undefined){
    if(s.ragdoll||!m||(m.kind!=='punch'&&m.kind!=='kick')||(m.side!==-1&&m.side!==1)||
      !Number.isSafeInteger(m.start)||m.start<0||m.start>s.tick||typeof m.hit!=='boolean'||
      !Number.isSafeInteger(m.combo)||m.combo<1||
      (m.cause!==undefined&&(!Number.isSafeInteger(m.cause)||m.cause<=0||m.cause>seq)))return false
    const a=m.aim
    if(a!==undefined&&(!a||!Number.isFinite(a.x)||Math.abs(a.x)>.126||!Number.isFinite(a.y)||a.y<.15||a.y>1.49||
      !Number.isFinite(a.step)||a.step<0||a.step>.24||!Number.isFinite(a.yaw)||Math.abs(a.yaw)>Math.PI))return false
    if(m.running!==undefined&&typeof m.running!=='boolean')return false
    if(m.stop!==undefined&&(!m.hit||!Number.isFinite(m.stop)||m.stop<windTicks(m.kind)||m.stop>Math.min(peakTick(m.kind),s.tick-m.start)))return false
  }
  const r=s.ragdoll
  if(r!==undefined){
    if(!r||!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.until)||r.start<0||r.start>s.tick||r.until<=s.tick||r.until-r.start>FLOP_TICKS||
      !Array.isArray(r.impulse)||r.impulse.length!==3||!r.impulse.every(Number.isFinite)||norm(r.impulse)>45||
      (r.origin!==undefined&&(!Array.isArray(r.origin)||r.origin.length!==3||!r.origin.every(Number.isFinite)||
        norm(delta(r.origin,s.actor.p))>92))||
      (r.cause!==undefined&&(!Number.isSafeInteger(r.cause)||r.cause<=0||r.cause>seq)))return false
  }
  return true
}
