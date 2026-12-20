// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../../content/schema'
import type {Fact} from '../../kernel/events'
import {delta,dot,forward,look,norm,plane,right,vadd} from '../../kernel/math'
import {DT,G,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {trajectory} from '../ballistics'

export type AssessmentOptions={rings?:readonly string[];balls?:readonly string[]}
type Contact='none'|'rim'|'board'|'obstacle'
type Sample={kind:'plane'|'approach'|'peak';p:Vec}
type Release={
  throwId:number;releaseTick:number;ball:string;ring:string;at:Vec;velocity:Vec
  assisted:boolean;charge:number;sweet?:number;distance:number
}
type Flight=Release&{previous:Vec;incoming:Vec;peak:Vec;contact:Contact;sample?:Sample}
/** Metres in the shooter's frame. Positive side is right, positive depth is
 * long. Rise is the observed peak above the hoop before the first impact. */
export type ShotReport=Release&{
  tick:number;made:boolean;side:number;depth:number;rise:number;contact:Contact
  sample:Sample['kind'];verdict:'made'|'left'|'right'|'short'|'long'|'low'|'high'|'blocked'|'close'
  trend:'first'|'closer'|'farther'|'steady'|'streak';tip:string
}
export type AssessmentState={flight?:Flight;last?:ShotReport}
export const createAssessment=():AssessmentState=>({})

const allowed=(ids:readonly string[]|undefined,id:string)=>!ids||ids.includes(id)
const finite=(n:unknown,max=1e5):n is number=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=max
const vec=(p:unknown):p is Vec=>Array.isArray(p)&&p.length===3&&finite(p[0])&&finite(p[1])&&finite(p[2])
const accepts=(ball:Entity,r:Entity)=>r.ring&&ball.tags?.includes(r.ring.accept)
const clearance=(ball:Entity,r:Entity)=>r.ring!.radius-r.ring!.tube-(ball.body?.shape==='ball'?ball.body.radius:0)
const sweet=(ball:Entity,r:Entity,at:Vec)=>trajectory(ball,[r],at,look(at,r.p),0,0,true).sweet

// Without an actual assist lock, require both a rising arc near rim height
// and a plausible bearing. A chest pass down court is not a missed shot.
function aimed(at:Vec,v:Vec,r:Entity){
  const yaw=look(at,r.p),d=plane(at,r.p),along=dot(v,forward(yaw))
  return d<=14&&along>0&&Math.abs(dot(v,right(yaw)))<along*Math.min(.46,1.9/d)&&
    v[1]>3&&v[1]>along*.38&&at[1]+v[1]**2/(2*G)>=r.p[1]-.65
}
function release(w:World,e:Fact,o:AssessmentOptions):Flight|undefined{
  const ball=w.defs.get(e.subject),charge=e.data?.charge,v=e.data?.velocity
  if(!ball?.grip||ball.body?.shape!=='ball'||ball.body.mode!=='dynamic'||!allowed(o.balls,ball.id)||
    !finite(charge,1)||charge<0||!vec(v)||v[1]<=0)return
  // Older grip.thrown facts predate the release position. Only one physics
  // step separates the event from observation.
  const at:Vec=vec(e.data?.at)?[...e.data.at]:vadd(w.position(ball.id),v,-DT)
  const ring=w.rings.filter(r=>allowed(o.rings,r.id)&&accepts(ball,r)&&
    (e.target?r.id===e.target:aimed(at,v,r))).sort((a,b)=>plane(at,a.p)-plane(at,b.p))[0]
  if(!ring)return
  const distance=plane(at,ring.p)
  if(distance>14||Math.abs(at[1]-ring.p[1])>4)return
  return {throwId:e.id,releaseTick:e.tick,ball:ball.id,ring:ring.id,at,velocity:[...v],charge,distance,
    assisted:!!e.target,...e.target&&{sweet:sweet(ball,ring,at)},
    previous:at,incoming:[...v],peak:at,contact:'none'}
}

// In the existing packs a board is a fixed vertical box behind its ring.
// Use the court's orientation and geometry, not map-specific entity IDs.
function contact(w:World,r:Entity,target?:string):Contact{
  if(target===r.id)return 'rim'
  const e=target&&w.defs.get(target)
  if(e&&e.body?.mode==='fixed'&&e.body.shape==='box'){
    const {size}=e.body,d=delta(e.p,r.p),back=-dot(d,r.ring!.toward)
    if(back>0&&back<1&&plane(e.p,r.p)<1&&Math.abs(d[1])<=size[1]/2&&
      size[1]>.6&&Math.min(size[0],size[2])<.2&&Math.max(size[0],size[2])>.8)return 'board'
  }
  return 'obstacle'
}

function crossing(a:Vec,b:Vec,y:number):Sample|undefined{
  if(a[1]>y&&b[1]<=y)return {kind:'plane',p:vadd(a,delta(b,a),(a[1]-y)/(a[1]-b[1]))}
}
// Extrapolate the final incoming segment only when a rim/board impact
// preempts the plane crossing. A hard shot can rebound well short.
function approach(f:Flight,y:number):Sample{
  const v=f.incoming,p=f.previous,d=v[1]**2+2*G*(p[1]-y)
  if(d<0||p[1]<y&&v[1]<=0)return {kind:'peak',p:f.peak}
  const t=(v[1]+Math.sqrt(d))/G
  return {kind:'approach',p:[p[0]+v[0]*t,y,p[2]+v[2]*t]}
}

function diagnose(s:ShotReport,clearance:number):ShotReport['verdict']{
  if(s.made)return 'made'
  if(s.contact==='obstacle')return 'blocked'
  if(!s.assisted&&s.rise<0)return 'low'
  if(Math.abs(s.side)>Math.max(clearance,Math.abs(s.depth)))return s.side<0?'left':'right'
  if(s.depth>clearance)return 'long'
  if(s.depth<-clearance){
    const v=s.velocity
    if(!s.assisted&&v[1]>2*Math.hypot(v[0],v[2])&&s.rise>Math.max(.8,s.distance*.3))return 'high'
    return 'short'
  }
  return 'close'
}

function compare(s:ShotReport,last?:ShotReport):ShotReport['trend']{
  if(!last||last.ring!==s.ring||s.assisted!==last.assisted||plane(last.at,s.at)>1||
    s.releaseTick-last.tick>120*HZ||s.contact==='obstacle'||last.contact==='obstacle')return 'first'
  if(s.made)return last.made?'streak':'closer'
  if(last.made)return 'farther'
  const miss=(r:ShotReport)=>Math.hypot(r.side,r.depth,Math.min(0,r.rise))
  const gain=miss(last)-miss(s)
  return gain>.08?'closer':gain<-.08?'farther':'steady'
}

function advice(s:ShotReport,r:Entity){
  if(!s.assisted&&(s.verdict==='short'||s.verdict==='low')){
    // Even the best launch angle cannot cover this displacement when
    // speed² < g * (height + straight-line distance), before air drag.
    const h=r.p[1]-s.at[1]
    if(norm(s.velocity)**2<G*(h+Math.hypot(h,s.distance)))
      return s.distance>11?'这个位置有点远，往前走两步再投。':'这球还够不着篮筐，多蓄一点力。'
  }
  switch(s.verdict){
    case 'made':return s.contact==='board'?'打板进了，记住这个角度。':s.trend==='streak'?'连着进了，保持这个节奏。':'进了，记住这次出手的力度。'
    case 'blocked':return '球被挡住了，换个空当再投。'
    case 'left':return '偏左了，往右瞄一点。'
    case 'right':return '偏右了，往左瞄一点。'
    case 'low':return '球没到筐高，下一球抬高一点。'
    case 'high':return '弧线太陡，瞄低一点让球往前走。'
    case 'short':return s.assisted?'短了，加点力，绿区中间松手。':'短了，下一球多蓄一点力。'
    case 'long':return s.assisted?'投长了，收点力，绿区中间松手。':'投长了，下一球收一点力。'
    case 'close':return '差一点，稳住方向再来一球。'
  }
}

function finish(w:World,state:AssessmentState,r:Entity,made:boolean,sample:Sample){
  const {previous,incoming,peak,contact,sample:_,...shot}=state.flight!
  const yaw=look(shot.at,r.p),offset=delta(sample.p,r.p)
  const s:ShotReport={...shot,tick:w.state.tick,made,contact,sample:sample.kind,rise:peak[1]-r.p[1],
    side:dot(offset,right(yaw)),depth:dot(offset,forward(yaw)),verdict:'close',trend:'first',tip:''}
  s.verdict=diagnose(s,clearance(w.defs.get(s.ball)!,r))
  s.trend=compare(s,state.last)
  s.tip=advice(s,r)
  delete state.flight
  return state.last=s
}

/** Call once per post-physics tick, including empty event batches. No
 * commands, scoring, entity changes or retained references into the world. */
export function assess(w:World,state:AssessmentState,events:readonly Fact[],options:AssessmentOptions={}):ShotReport|undefined{
  const t=w.state.tick
  for(const e of events){
    if(e.type!=='grip.thrown'||e.tick!==t||e.id===(state.flight?.throwId??state.last?.throwId))continue
    const next=release(w,e,options)
    if(next)state.flight=next
    else if(state.flight?.ball===e.subject)delete state.flight
  }
  const f=state.flight
  if(!f)return
  if(!allowed(options.rings,f.ring)||!allowed(options.balls,f.ball)||t-f.releaseTick>4*HZ){
    delete state.flight;return
  }
  const r=w.defs.get(f.ring)!,y=r.p[1],p=w.position(f.ball)
  const related=(e:Fact)=>e.tick===t&&e.subject===f.ball&&e.cause===f.throwId
  const made=events.some(e=>e.type==='ring.scored'&&e.target===f.ring&&related(e))
  const caught=w.actor.held===f.ball||events.some(e=>e.id>f.throwId&&(
    e.target===f.ball&&(e.type==='grip.taken'||e.type==='resident.received')||
    e.subject===f.ball&&e.type==='item.recovered'))
  // The timed drill can re-serve a ball still rattling on the rim.
  // Resolve its observed approach, never the warp back to the hand.
  if(caught){
    if(made||f.sample&&events.some(e=>e.type==='item.served'&&e.subject===f.ball))
      return finish(w,state,r,made,f.sample??approach(f,y))
    delete state.flight;return
  }
  if(!f.sample){
    const hit=events.find(e=>e.type==='body.impact'&&related(e))
    if(hit){
      f.contact=contact(w,r,hit.target)
      f.sample=approach(f,y)
    }else{
      if(p[1]>f.peak[1])f.peak=p
      const sample=crossing(f.previous,p,y)
      if(sample)f.sample=sample
    }
  }
  // Geometry is evidence, never a score. Keep following board and rim
  // bounces while the ball can still drop through the basket.
  if(made)return finish(w,state,r,true,crossing(f.previous,p,y)??f.sample??approach(f,y))
  if(p[1]<f.previous[1]&&p[1]<y-.45)return finish(w,state,r,false,f.sample??{kind:'peak',p:f.peak})
  f.previous=p
  if(!f.sample)f.incoming=w.physics.velocity(f.ball)
}

const fields=(obj:object,keys:string[])=>!!obj&&typeof obj==='object'&&Object.getPrototypeOf(obj)===Object.prototype&&
  Object.keys(obj).every(k=>keys.includes(k))
const count=(n:number,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>0&&n<=max
const base=['throwId','releaseTick','ball','ring','at','velocity','charge','assisted','sweet','distance','contact','sample']
const samples=['plane','approach','peak']

/** Check the snapshot against authored definitions. When preflighting a
 * different timeline, pass its tick, not the running world's clock. */
export function validateAssessment(w:World,state:AssessmentState,tick=w.state.tick):boolean{
  if(!fields(state,['flight','last'])||!Number.isSafeInteger(tick)||tick<0)return false
  const valid=(s:Release&{contact:Contact})=>{
    const ball=w.defs.get(s.ball),r=w.defs.get(s.ring)
    return !!(ball?.grip&&ball.body?.shape==='ball'&&ball.body.mode==='dynamic'&&r&&accepts(ball,r)&&
      count(s.throwId)&&count(s.releaseTick,tick)&&finite(s.charge,1)&&s.charge>=0&&vec(s.at)&&
      vec(s.velocity)&&norm(s.velocity)<20&&s.velocity[1]>0&&finite(s.distance,14)&&
      Math.abs(s.distance-plane(s.at,r.p))<1e-6&&Math.abs(s.at[1]-r.p[1])<=4&&
      typeof s.assisted==='boolean'&&(s.assisted?s.distance<=11.01&&s.sweet===sweet(ball,r,s.at):
        s.sweet===undefined&&aimed(s.at,s.velocity,r))&&['none','board','rim','obstacle'].includes(s.contact))
  }
  const {flight:f,last:s}=state
  if(f!==undefined){
    if(!fields(f,[...base,'previous','incoming','peak'])||!valid(f)||tick-f.releaseTick>4*HZ||
      !vec(f.previous)||!vec(f.incoming)||norm(f.incoming)>40||!vec(f.peak)||f.peak[1]<f.at[1]||
      f.peak[1]-f.at[1]>15||plane(f.previous,f.at)>60||plane(f.peak,f.at)>60)return false
    if(f.sample!==undefined){
      if(!fields(f.sample,['kind','p'])||!samples.includes(f.sample.kind)||!vec(f.sample.p)||
        plane(f.sample.p,f.at)>60||Math.abs(f.sample.p[1]-f.at[1])>15||
        (f.contact==='none')!==(f.sample.kind==='plane'))return false
    }else if(f.contact!=='none')return false
  }
  if(s!==undefined){
    if(!fields(s,[...base,'tick','made','side','depth','rise','verdict','trend','tip'])||!valid(s)||
      !count(s.tick,tick)||s.tick<s.releaseTick||s.tick-s.releaseTick>4*HZ||
      f&&(s.tick>f.releaseTick||s.throwId>=f.throwId)||typeof s.made!=='boolean'||
      !finite(s.side,80)||!finite(s.depth,80)||!finite(s.rise,20)||!samples.includes(s.sample)||
      !['first','closer','farther','steady','streak'].includes(s.trend)||s.trend==='streak'&&!s.made||
      s.verdict!==diagnose(s,clearance(w.defs.get(s.ball)!,w.defs.get(s.ring)!))||s.tip!==advice(s,w.defs.get(s.ring)!))return false
  }
  return true
}
