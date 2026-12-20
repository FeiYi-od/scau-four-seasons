// SPDX-License-Identifier: MIT
import {heightRatio,residentPoint,stature} from './stature'
import type {Vec} from '../../content/schema'
import type {Lesson} from '../courtMentor/lesson'
import type {World} from '../../kernel/world'
import {DT,HZ,G} from '../../kernel/protocol'
import {approach,clamp,delta,dist,dot,forward,look,mul,norm,plane,right,vadd,wave,yawQ,zero} from '../../kernel/math'
import {pickupAt,releaseAt,returnBallPoint} from '../returnBallPath'
import {advance,atHeight,decide,face,notices,visible} from './motion'
import type {Person,Emit} from './state'

type Catch=(item:string)=>string|undefined
export const passTicks=Math.round(1.65*HZ)
const release=Math.ceil(releaseAt*passTicks),bend=Math.ceil(pickupAt*passTicks)
export const passEndTicks=release+Math.round(.95*HZ)
type Handling=NonNullable<Person['handling']>
type Request=NonNullable<Person['approach']>

function hands(w:World,id:string,m:Person,t:number){
  const [x,y,z]=returnBallPoint(t,heightRatio(stature(w,id,m)))
  return vadd(vadd(atHeight(m.p,y),forward(m.yaw),-z),right(m.yaw),x)
}

export function letGo(w:World,id:string,m:Person,emit:Emit,reason:string){
  const h=m.handling
  if(h?.held){
    if(w.actor.held!==h.item)w.physics.hold(h.item,false)
    emit('resident.released',id,h.item,{reason},h.cause)
  }
  delete m.handling;delete m.approach
}

function loose(w:World,item:string){
  const custody=w.cargo(item)
  return custody?.kind==='item'&&custody.state==='loose'&&!w.physics.looseBounds(item).held
}
function reaching(w:World,at:Vec){
  const a=w.actor
  return plane(at,a.p)<1.19||dot(forward(look(a.p,at)),a.v)>.65
}

// A real release is the time origin, including for older six-second requests.
// History.trace also visits children, so look up this immutable fact only once.
const delays=new WeakMap<Request,number>()
function start(w:World,r:Request){
  const cached=delays.get(r)
  if(cached!==undefined)return cached
  const event=w.events.trace(r.cause,1).path[0]
  const after=event?event.tick+Math.ceil(HZ*(event.type==='grip.thrown'?2.86:.55)):Infinity
  delays.set(r,after)
  return after
}

// Estimate a landing from the current free body. A forecast may point the
// feet, never the ball. A rim, a wall or a new bounce can change it next tick.
function intercept(at:Vec,v:Vec,floor:number,damping:number){
  const height=Math.max(0,at[1]-floor),t=bend*DT
  const flight=(v[1]+Math.sqrt(v[1]*v[1]+2*G*height))/G
  const roll=height<.03&&Math.abs(v[1])<.14
  const lead=roll?t*.95:clamp(flight,t,.93)
  const horizontal=lead*(1-.5*damping*lead)
  const point=vadd(at,v,horizontal)
  point[1]=floor
  const slow=Math.hypot(v[0],v[1]-G*t,v[2])<5.36
  const ready=roll||slow&&Math.abs(flight-t)<.008||height<.038&&Math.abs(v[1])<.54
  return {point,ready}
}

function retrieve(w:World,id:string,m:Person,emit:Emit,coach?:Lesson){
  const r=m.approach!,{item}=r,p=w.physics,t=w.state.tick
  if(t>r.until||w.challenge?.returnAfter||!loose(w,item)){
    delete m.approach
    return false
  }
  if(m.retreat||coach?.host===id&&coach.obscured!==undefined)return false
  const review=coach?.host===id?coach.assessment:undefined
  // The reaction starts 160 ms after the result and lasts 1.6 seconds.
  if(t<start(w,r)||review?.flight||review?.last&&t-review.last.tick<1.76*HZ)return false
  const home=w.defs.get(id)!.p,at=p.p(item),v=p.velocity(item)
  const radius=p.looseBounds(item).radius
  if(plane(at,home)>5.6||Math.abs(at[1]-m.p[1])>2.58||Math.hypot(v[0],v[2])>2.65||
    !(review?visible(w,residentPoint(w,id,m.p,1.53),at,[id,item]):notices(w,id,m,item,at,0)))return false
  const {point,ready}=intercept(at,v,m.p[1]+radius,p.object(item).linearDamping())
  // Do not chase long rebounds behind a waiting shooter.
  if(review&&dot(delta(home,w.actor.p),delta(point,w.actor.p))<=0)return false
  if(plane(home,point)>5.6)return false
  if(plane(point,w.actor.p)<1.23||reaching(w,at)){
    if(m.reason!=='loose-ball')return false
    decide(m,id,t,'watch','player-reaching',emit,item,r.cause)
    m.v=zero();face(m,at)
    return true
  }
  // Approach across the line of the bounce. Standing in the path risks
  // kicking the free ball away with the resident's capsule.
  let axis=forward(look(point,m.p))
  if(Math.hypot(v[0],v[2])>.3){
    axis=right(Math.atan2(-v[0],-v[2]))
    if(dot(axis,delta(m.p,point))<0)axis=mul(axis,-1)
  }
  const dest=vadd(point,axis,.46),d=plane(m.p,dest)
  decide(m,id,t,'help','loose-ball',emit,item,r.cause)
  face(m,d>.85?dest:point,5.7)
  if(review)m.pitch=approach(m.pitch,-.23,DT*1.4)
  if(ready&&plane(point,hands(w,id,m,0))<.041&&norm(v)<5.45){
    m.v=zero()
    m.handling={item,at:t,held:false,sent:false,cause:r.cause}
    delete m.approach
  }else{
    const alignment=Math.cos(look(m.p,dest)-m.yaw)
    const pace=Math.min(2.67,Math.sqrt(17*d))
    advance(w,id,m,dest,pace*(d>.85?clamp(alignment+.32,.23,1):1),{face:false,item,slide:true})
  }
  return true
}

function waiting(w:World,id:string,m:Person,h:Handling,coach?:Lesson){
  const a=w.actor
  if(coach?.host!==id||coach.obscured!==undefined||coach.why!=='practice'&&coach.why!=='asked'||!a.grounded||a.held||
    a.riding||a.transition||a.seated||a.righting||a.reach||a.tether||a.flight||a.device||a.water?.swimming||
    a.preferred&&a.preferred!==h.item||norm(a.v)>.65||a.motion.forward||a.motion.right)return false
  const chest=residentPoint(w,id,m.p,1.32),gaze=delta(chest,w.eye)
  if(dot(forward(a.yaw,a.pitch),gaze)<.55*norm(gaze))return false
  const cause=w.events.trace(h.cause,2).path[0]
  return cause?.type==='grip.thrown'&&cause.subject===h.item&&cause.tick===a.lastThrow&&cause.tick>=coach.start
}

// Solve a single, unsteered free flight. Account for the ball's linear
// damping in the launch velocity. Sweep the arc, including the apex.
function launch(w:World,id:string,item:string,from:Vec,end:Vec){
  const gap=plane(from,end)
  if(gap<.54||gap>8)return
  const seconds=Math.round(HZ*clamp(.18+gap*.094,.34,.9))*DT
  const damping=w.physics.object(item).linearDamping()
  const k=(s:number)=>damping?-Math.expm1(-s*damping)/damping:s
  const sag=(s:number)=>damping?G*(s-k(s))/damping:.5*G*s*s
  const v=delta(end,from)
  v[1]+=sag(seconds)
  const velocity=mul(v,1/k(seconds))
  const radius=w.physics.looseBounds(item).radius
  // Increase the clearance by the maximum sag between two samples.
  const sections=Math.ceil(seconds/.1),clearance=radius+.008+G*(seconds/sections)**2/8
  let a=from
  for(let i=1;i<=sections;i++){
    const t=i*seconds/sections,b=vadd(from,velocity,k(t))
    b[1]-=sag(t)
    if(!visible(w,a,b,[id,item],clearance))return
    a=b
  }
  return velocity
}

function returned(w:World,id:string,m:Person,h:Handling,receive?:Catch,coach?:Lesson){
  const t=w.state.tick-h.at,item=h.item
  if(t>=passEndTicks||m.approach||w.actor.held||!loose(w,item)){
    delete m.handling
    return false
  }
  const p=w.physics,at=p.p(item),v=p.velocity(item)
  if(receive&&dist(at,w.carryPoint(w.defs.get(item)!))<.036&&dot(v,delta(w.actor.p,at))>0&&
    waiting(w,id,m,h,coach)&&!receive(item))delete m.handling
  return t<passTicks
}

/** Until both hands close the original ball remains free. Player commands
 * run first. Nobody takes a ball from a moving player or through a wall. */
export function ball(w:World,id:string,m:Person,emit:Emit,receive?:Catch,coach?:Lesson){
  const a=w.actor,tick=w.state.tick,p=w.physics,h=m.handling
  if(h?.sent)return returned(w,id,m,h,receive,coach)
  if(a.held||a.riding||a.seated||a.transition||plane(a.p,m.p)>10){
    letGo(w,id,m,emit,'custody');return false
  }
  if(!h)return retrieve(w,id,m,emit,coach)
  m.v=zero()
  const item=h.item,at=p.p(item),t=(tick-h.at)/passTicks
  if(!h.held){
    if(!loose(w,item)||reaching(w,at)){letGo(w,id,m,emit,'custody');return false}
    if(t<pickupAt)return true
    if(dist(hands(w,id,m,t),at)>.065||norm(p.velocity(item))>5.45||
      !visible(w,residentPoint(w,id,m.p,.64),at,[id,item],.06)){
      letGo(w,id,m,emit,'moved');return false
    }
    p.hold(item,true);h.held=true
    h.cause=emit('resident.received',id,item,{at},h.cause).id
  }
  if(t>.34)face(m,a.p,4.15)
  m.pitch=approach(m.pitch,0,DT*1.2)
  const q=hands(w,id,m,t)
  if(p.cast(at,q,p.looseBounds(item).radius-.008,[item,id])){letGo(w,id,m,emit,'obstructed');return false}
  if(t<releaseAt){p.warp(item,q,yawQ(m.yaw));return true}
  const chest=receive&&waiting(w,id,m,h,coach)
  const end=chest?w.carryPoint(w.defs.get(item)!):vadd(atHeight(a.p,.44),forward(look(a.p,q)),.56)
  const v=launch(w,id,item,q,end)
  if(!v||Math.abs(wave(look(q,end)-m.yaw))>.75){
    letGo(w,id,m,emit,'blocked');return false
  }
  p.hold(item,false);p.warp(item,q,yawQ(m.yaw),v,mul(right(m.yaw),-6))
  emit('resident.returned',id,item,{at:q,velocity:v},h.cause)
  h.held=false;h.sent=true
  return true
}
