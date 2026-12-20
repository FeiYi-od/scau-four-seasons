// SPDX-License-Identifier: MIT
import {residentPoint,stature} from './stature'
import type {Vec} from '../../content/schema'
import {clamp,delta,dot,forward,look,mul,plane,right,vadd,vec} from '../../kernel/math'
import type {World} from '../../kernel/world'
import {advance,atHeight,face} from './motion'
import type {MatchDefinition,Person} from './state'

type Ground=MatchDefinition['scrimmage']
function nearLane(g:Ground,at:Vec){
  return g.edges.some(([a,b])=>{
    const v=delta(g.nodes[b],g.nodes[a])
    const t=clamp(dot(delta(at,g.nodes[a]),v)/Math.max(.001,dot(v,v)))
    return plane(at,vadd(g.nodes[a],v,t))<1.48
  })
}

// The player can turn after a supporting runner has chosen a station.
// Finish a crossing already underway, or slide to the nearer side. Do
// not react through the wall or when the player is looking overhead.
function clearLane(w:World,g:Ground,id:string,m:Person,leaving:boolean){
  const a=w.actor,p=w.physics
  if(a.device?.kind!=='blaster'||a.device.lift<.7)return false
  const side=right(a.yaw),at=delta(m.p,a.p),offset=dot(at,side)
  if(Math.abs(offset)>(leaving?.94:.62))return false
  const ahead=dot(at,forward(a.yaw))
  if(ahead<.55||ahead>5.5||Math.abs(at[1]-Math.tan(a.pitch)*ahead)>.97)return false
  const drift=dot(m.v,side)
  if(!leaving&&Math.abs(offset+drift*.24)>.73)return false
  if(p.cast(residentPoint(w,id,m.p),atHeight(a.p),.015,[],true))return false
  const dir=Math.sign(Math.abs(drift)>.86?drift:offset)||1
  const skip=[id],height=stature(w,id,m)
  for(const sign of [dir,-dir]){
    const to=vadd(m.p,side,sign*1.05-offset)
    const fit=p.support(to,.36,.42,skip)
    if(!fit)continue
    to[1]=fit.y+.014
    if(!nearLane(g,to)||p.standBlocker(to,skip,.094,0,height)||p.traceWalk(m.p,to,skip,height))continue
    const tracking=!!m.seen&&w.state.tick-m.seen.tick<74&&Math.cos(look(m.p,m.seen.at)-m.yaw)>.86
    return advance(w,id,m,to,2.26,{run:!tracking,face:!tracking})
  }
  return false
}

// The standing probe is wider than a runner's actual capsule. A held
// item may touch that margin as the player brushes past. Only allow an
// escape step if it separates the real shapes and ends on the same lane.
export function giveSpace(w:World,g:Ground,id:string,m:Person,dest?:Vec,support=false){
  const p=w.physics,leaving=m.reason==='make-room'
  let key='',gap=Infinity,comfort=1.18
  const roster=w.state.social?.match?.slots
  for(const entry of roster??['player',...g.roster]){
    const who=typeof entry==='string'?entry:entry.id
    if(who===id)continue
    const at=w.position(who),d=plane(m.p,at)
    if(d>=gap||Math.abs(m.p[1]-at[1])>1.4||!p.object(who).isEnabled())continue
    // A recognised challenger needs enough room for an actual aimed
    // release. An ally crossing the lane only needs shoulder clearance.
    const known=m.seen?.id===who&&(leaving||w.state.tick-m.seen.tick<=10)
    const margin=known?1.8:who==='player'?1.05:.76
    if(d>=margin+(leaving?.18:0))continue
    if(p.cast(residentPoint(w,id,m.p),residentPoint(w,who,at),.015,[],true))continue
    key=who;gap=d;comfort=margin+.18
  }
  if(!key)return support&&clearLane(w,g,id,m,leaving)
  const other=w.position(key),yaw=look(other,m.p),ahead=dest?look(m.p,dest):yaw
  if(dest&&gap>.67&&Math.cos(yaw-ahead)>.14)return false
  const skip=[id],height=stature(w,id,m)
  while(skip.length<3){
    const hit=p.standBlocker(m.p,skip,.094,0,height)
    if(!hit||hit!==key&&!(key==='player'&&hit===w.actor.held))break
    skip.push(hit)
  }
  const item=skip.find(key=>key!==id&&key!=='player')
  const contact=item?p.object(id).collider(0).contactCollider(p.object(item).collider(0),.15):null
  const backing=key===m.seen?.id||Math.cos(yaw-m.yaw)<-.48
  const cost=(a:number)=>Math.cos(a)+.4*Math.cos(yaw+a-ahead)+(backing?0:.64*Math.cos(yaw+a-m.yaw))
  const angles=[0,.62,-.62,1.06,-1.06,1.42,-1.42].sort((a,b)=>cost(b)-cost(a))
  for(const turn of angles){
    const dir=forward(yaw+turn)
    if(contact&&dot(dir,vec(contact.normal1))>0)continue
    const to=vadd(m.p,dir,.56)
    const fit=p.support(to,.24,.31,[id])
    if(!fit)continue
    to[1]=fit.y+.014
    if(!nearLane(g,to)||p.standBlocker(to,[id],.094,0,height)||p.traceWalk(m.p,to,skip,height))continue
    if(backing){
      face(m,other,5.1)
      // When the held object already touches the probe, discard inward
      // momentum before accelerating into the verified escape step.
      if(item)m.v=mul(dir,Math.max(0,dot(m.v,dir)))
    }
    return advance(w,id,m,to,Math.min(2.22,6*(comfort+.08-gap)),{run:!backing,face:!backing,item})
  }
  return false
}

// A surveyed centre line often runs just outside a pillar's shadow.
// Probe both sides of a node. A temporary foothold cannot move the
// route cursor, jump a ledge, or turn an open lane into imaginary cover.
const offsets=Array.from({length:12},(_,i)=>forward(i*Math.PI/6))
export function nearbyCover(w:World,id:string,node:Vec,mark:Vec,from:Vec=node,g?:Ground,available?:(goal:Vec)=>boolean,other?:Vec){
  const p=w.physics,eye=atHeight(mark,1.32),skip=[id],height=stature(w,id)
  const behind=(at:Vec)=>!!p.cast(residentPoint(w,id,at,1.08),eye,.025,[],true)
  if(plane(from,node)>1.56)return
  // A narrow post can mask the chest while leaving one shoulder in the
  // open. Look for a small correction before leaving the current pillar.
  const lateral=right(look(from,mark))
  const hidden=behind(from)
  if(hidden&&behind(vadd(from,lateral,.13))&&behind(vadd(from,lateral,-.13)))return
  let fallback:Vec|undefined
  // The outer ring is useful to a runner between columns, but only
  // along a surveyed lane. Stay within the same legal corridor on saves.
  for(const reach of g?[.28,.81,1.32,2.03]:[.81,1.32])for(const dir of reach===.28?[lateral,mul(lateral,-1)]:offsets){
    const goal=vadd(reach===.28?from:node,dir,reach)
    if(plane(goal,mark)<2.15||plane(goal,from)<.085||!behind(goal))continue
    if(reach>1.32&&g&&!nearLane(g,goal)||available&&!available(goal))continue
    const fit=p.support(goal,.47,.52,skip)
    if(!fit)continue
    goal[1]=fit.y+.014
    if(!behind(goal)||p.standBlocker(goal,skip,.094,0,height)||p.traceWalk(from,goal,skip,height)||
      p.cast(atHeight(from,.7),atHeight(goal,.7),.35,skip,true))continue
    const side=forward(look(goal,mark)+Math.PI*.5)
    if(!behind(vadd(goal,side,.13))||!behind(vadd(goal,side,-.13)))continue
    if(!other||p.cast(residentPoint(w,id,goal,1.08),atHeight(other,1.32),.025,[],true))return goal
    fallback??=goal
  }
  return fallback
}

// A challenged runner may have the only lane out of a recess blocked.
// If no hidden foothold exists, change the angle before peeking again.
export function sidestep(w:World,g:Ground,id:string,m:Person,mark:Vec){
  if(plane(m.p,mark)>3.4||w.physics.cast(residentPoint(w,id,m.p,1.08),atHeight(mark,1.32),.025,[],true))return
  const p=w.physics,skip=[id],height=stature(w,id,m),side=right(look(m.p,mark))
  for(const shift of [1.21,-1.21,.83,-.83]){
    const to=vadd(m.p,side,shift),fit=p.support(to,.38,.42,skip)
    if(!fit)continue
    to[1]=fit.y+.014
    if(nearLane(g,to)&&!p.standBlocker(to,skip,.094,0,height)&&!p.traceWalk(m.p,to,skip,height))return to
  }
}
