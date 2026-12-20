// SPDX-License-Identifier: MIT
import {roundLine} from './roundLines'
import {heightRatio,residentPoint,stature} from './stature'
import type {Quat} from '../../content/schema'
import {clamp,delta,dist,euler,forward,look,plane,vadd,wave,yawQ,zero} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {composeQ,placeHandPose,type HandPose} from '../handPose'
import {heldBy} from '../hands'
import {devicePose,toolBearing} from '../handheld'
import {crouchDepth} from '../stance'
import {advance,atHeight,decide,face,project,visible} from './motion'
import type {Emit,Handoff,Intro,MatchDefinition,Person} from './state'

/** World ticks. The receiver overlaps the donor during the last 12 ticks
 * of the offer. The donor's empty hands relax only after ownership moves. */
export const handoffTicks=54,offerTicks=42,recoverTicks=30,settleTicks=27
const passingDistance=1.26
const ease=(x:number)=>{const u=clamp(x);return u*u*(3-2*u)}
function blend(a:HandPose,b:HandPose,t:number):HandPose{
  const u=ease(t),p=vadd(a.p,delta(b.p,a.p),u)
  p[1]+=.028*Math.sin(u*Math.PI)
  const sign=a.q.reduce((d,x,i)=>d+x*b.q[i],0)<0?-1:1
  const v=a.q.map((x,i)=>x*(1-u)+b.q[i]*u*sign),length=Math.hypot(...v)
  return {p,q:v.map(x=>x/length) as Quat}
}
function rest(w:World,id:string,m:Person){
  // Keep the grip facing the recipient. The donor supports the fore-end.
  return placeHandPose({p:[.012,1.167*heightRatio(stature(w,id,m)),-.394],q:composeQ(yawQ(-2.005),euler([-.14,0,.06]))},m.p,m.yaw)
}
function current(w:World,item:string){return {p:w.physics.p(item),q:w.physics.q(item)}}
function remember(w:World,h:Handoff){
  if(h.at!==undefined&&h.back===undefined){
    h.source=current(w,h.item)
    h.back=w.state.tick
  }
}
function carry(w:World,h:Handoff,m:Person){
  let pose=rest(w,h.host,m)
  if(h.back!==undefined){
    const t=w.state.tick-h.back
    if(t<recoverTicks)pose=blend(h.source!,pose,t/recoverTicks)
    else {delete h.at;delete h.back;delete h.source}
  }
  w.physics.warp(h.item,pose.p,pose.q)
}

export function offer(w:World,game:MatchDefinition,q:Intro,emit:Emit){
  const item=game.item!,s=w.state.social!,host=q.host,m=s.people[host],t=w.state.tick
  if(heldBy(w.actor,item))return
  const prior=s.loan
  const cause=emit('resident.offered',host,item,{at:[...m.p],activity:game.id},q.cause).id
  q.handoff=prior?.host===host&&prior.item===item?{...prior,cause}:{item,host,tick:t,cause}
  delete s.loan
  delete m.wave
  w.physics.hold(item,true)
  carry(w,q.handoff,m)
}

/** A refusal half way through a reach returns the item to the donor. No
 * copy appears on the floor and the player can walk up and reconsider. */
export function interrupt(w:World,q:Intro){
  const h=q.handoff
  if(!h||h.taken!==undefined||heldBy(w.actor,h.item))return
  remember(w,h)
  w.state.social!.loan=h
}
export function keepLoan(w:World,h:Handoff){
  const s=w.state.social!
  if(heldBy(w.actor,h.item)||w.physics.stored.has(h.item)){delete s.loan;return}
  carry(w,h,s.people[h.host])
}
function bearing(w:World,m:Person){return wave(look(w.actor.p,m.p)-w.actor.yaw)}
export function receiveLine(w:World,h:Handoff,m:Person,g?:MatchDefinition['scrimmage']){
  const give=g?roundLine(w,g,'offer','来，这把给你。'):'来，这把给你。'
  const t=w.state.tick,a=w.actor
  if(h.taken!==undefined)return g?roundLine(w,g,'lead','跟我来，进门找根柱子。'):'跟我来，进门找根柱子。'
  if(h.back!==undefined)return '我等你。'
  if(h.at!==undefined)return give
  const d=plane(m.p,a.p)
  if(d>5.9)return '我在这边，过来拿一下。'
  if(d<.96)return '等一下，我往后退点。'
  if(Math.abs(bearing(w,m))>.76||Math.abs(a.pitch)>.55)return '看我这边，接一下。'
  if(crouchDepth(a)>.35)return '先起来，接一下。'
  if(t-h.tick>HZ*4&&Math.hypot(m.v[0],m.v[2])<.1)
    return d>1.56?'我在这边，过来拿一下。':'这儿有点挤，往旁边挪挪。'
  return give
}

/** Close the last metres on foot. Never move the player, steal their view
 * or advance an ownership timer while they are out of reach. */
export function exchange(w:World,game:MatchDefinition,q:Intro,supply:(id:string)=>string|undefined,emit:Emit){
  const h=q.handoff!,{host,item}=h,m=w.state.social!.people[host],a=w.actor,p=w.physics,t=w.state.tick
  const handover=h.taken!==undefined
  const d=plane(m.p,a.p),angle=bearing(w,m),ignore=['player',host,item]
  m.headYaw=0
  if(handover){
    face(m,a.p);m.v=zero()
    if(t-h.taken!>=settleTicks){delete q.handoff;m.wave=t}
    project(w,host,m)
    return
  }
  if(dist(a.p,game.scrimmage.walk.at(-1)!)>28&&dist(a.p,q.from)>18)return 'left-court'
  const inView=visible(w,residentPoint(w,host,m.p,1.48),atHeight(a.p,1.3),ignore,.05)
  const room=d<6.8&&inView&&Math.abs(angle)<.95&&d>.2
  const move=room&&h.at===undefined&&t-h.tick>8&&
    (Math.abs(d-passingDistance)>.044||Math.abs(angle)>.19)
  // A donor can also take a short step back if the player walks too close.
  const to=vadd(a.p,forward(a.yaw),passingDistance)
  const home=w.defs.get(host)!,reach=Math.max(3.5,home.resident!.inviteRange??0)
  const within=[home.p,...game.scrimmage.guide].some(x=>plane(x,to)<reach-.09||plane(x,m.p)<reach-.09)
  if(move&&within){
    decide(m,host,t,'stroll','approaching',emit,'player',h.cause)
    face(m,a.p,5.4)
    advance(w,host,m,to,Math.min(1.83,.32+plane(to,m.p)*3),{face:false,slide:true,item})
  }else{
    decide(m,host,t,'watch','offering',emit,'player',h.cause)
    face(m,a.p);m.v=zero()
  }
  project(w,host,m)
  if(h.back!==undefined){carry(w,h,m);return}
  const toward=h.at===undefined?.27:.43
  const ready=room&&t-h.tick>=36&&a.grounded&&!a.facing?.pivot&&crouchDepth(a)<.24&&Math.abs(a.pitch)<.5&&!a.held&&
    Math.hypot(a.v[0],a.v[2])<.63&&Math.abs(angle)<toward&&
    Math.abs(wave(look(a.p,m.p)-toolBearing(a)))<toward&&Math.abs(wave(look(m.p,a.p)-m.yaw))<toward&&
    Math.abs(m.p[1]-a.p[1])<.27&&Math.abs(d-passingDistance)<(h.at===undefined?.061:.155)&&
    Math.hypot(m.v[0],m.v[2])<.22
  if(!ready){remember(w,h);carry(w,h,m);return}
  const target=devicePose(w.defs.get(item)!,w.state)
  const start=rest(w,h.host,m),next=blend(start,target,(t-(h.at??t))/offerTicks)
  const shape=p.object(item).collider(0).shape
  if(p.blocked(next.p,shape,ignore,next.q)||p.blocked(target.p,shape,ignore,target.q)||
    !visible(w,start.p,target.p,ignore,.075)){
    remember(w,h);carry(w,h,m);return
  }
  h.at??=t
  p.warp(item,next.p,next.q)
  if(t-h.at<handoffTicks)return
  const error=supply(item)
  if(error){remember(w,h);return}
  h.taken=t;h.source=current(w,item)
  h.receipt=emit('resident.handed',host,item,{at:[...h.source.p],activity:q.id,receiver:'player'},h.cause).id
}
