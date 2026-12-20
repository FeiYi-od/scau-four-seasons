// SPDX-License-Identifier: MIT
import {residentPoint,stature} from './stature'
import type {Vec} from '../../content/schema'
import type {World} from '../../kernel/world'
import {feet} from './bound'
import {delta,dist,dot,look,plane,right,wave,yawQ,zero} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import {advance,atHeight,decide,face,project,projectHeight} from './motion'
import {change,returnToDuty} from './relief'
import {roundLine} from './roundLines'
import {offer,receiveLine} from './handoff'
import {routes,transitGraph} from './routes'
import type {Emit,Intro,MatchDefinition,Objective,Social} from './state'

type Court=MatchDefinition['scrimmage']
export const assemblyTicks=36
export const call='到位'
export const coverRadius=.88
const cache=new WeakMap<Court,number[]>()
const homeCost=new WeakMap<Court,number[]>()

/** The entry's two flanks are already linked, surveyed points in the court
 * graph. Prefer the flank visited by the guide. No new world coordinates. */
export function coverNodes(g:Court){
  const saved=cache.get(g)
  if(saved)return saved
  const entry=g.spawns[0],origin=g.nodes[entry],approach=g.walk.at(-2)??g.walk[0]
  const across=right(look(approach,origin))
  const links=g.edges.flatMap(([a,b])=>a===entry?[b]:b===entry?[a]:[])
    .filter(n=>!g.spawns.includes(n))
  const cost=(i:number)=>Math.min(...g.guide.map(p=>plane(p,g.nodes[i])))+.3*plane(origin,g.nodes[i])
  const side=(i:number)=>dot(across,delta(g.nodes[i],origin))
  const closest=(ids:number[])=>ids.sort((a,b)=>cost(a)-cost(b)||a-b)[0]
  const flanks=links.filter(i=>plane(origin,g.nodes[i])<2.45)
  const nodes=[closest(flanks.filter(i=>side(i)<-.6)),closest(flanks.filter(i=>side(i)>.6))]
    .filter(i=>i!==undefined).sort((a,b)=>cost(a)-cost(b))
  if(!nodes.length)nodes.push(closest(links)??entry)
  cache.set(g,nodes)
  return nodes
}

function nearest(p:Vec,points:Vec[]){
  let n=0
  for(let i=1;i<points.length;i++)if(plane(p,points[i])<plane(p,points[n]))n=i
  return n
}
function next(p:Vec,points:Vec[]){
  const n=nearest(p,points),here=points[n],ahead=points[n+1]
  if(ahead&&(plane(p,here)<.58||dot(delta(ahead,here),delta(p,here))>0))return n+1
  return n
}

export function cue(w:World,game:MatchDefinition,emit:Emit,extra=false){
  const g=game.scrimmage,{host,walk,guide}=g,s=w.state.social!,m=s.people[host],a=w.actor
  const relief=s.reply?.page==='again'?w.society.relief(game,extra):undefined
  const event=emit('scrimmage.accepted',game.id,host,{at:[...a.p],...extra&&{extra:true},...change(relief)},s.reply?.cause)
  if(relief)w.society.stories.dirty=true
  delete s.reply;delete s.result;delete s.thanks[game.id]
  m.wave=w.state.tick;m.declined=true;m.v=zero()
  delete m.retreat;delete m.heard
  s.intro={id:game.id,host,...relief&&{relief},...extra&&{extra:true},tick:w.state.tick,cause:event.id,walk:next(a.p,walk),guide:nearest(m.p,guide),from:[...a.p]}
  offer(w,game,s.intro,emit)
}
export function bench(w:World,s:Social,id:string,on:boolean,tick=w.state.tick){
  const p=w.physics,m=s.people[id]
  p.projectResident(id,on,stature(w,id,m))
  if(on){projectHeight(w,id,m);p.warp(id,feet(m,tick),yawQ(m.yaw))}
}

/** Recompute after the player's real step. Backtracking, taking the other
 * flank and opening the phone do not consume a timer or move the actor. */
export function locate(w:World,g:Court,q:Intro){
  if(q.handoff||q.signal!==undefined||q.spawned!==undefined)return
  const a=w.actor,t=w.state.tick,home=g.nodes[g.spawns[0]]
  const node=coverNodes(g).find(i=>plane(a.p,g.nodes[i])<=coverRadius&&Math.abs(a.p[1]-g.nodes[i][1])<.52&&
    // Only the fixed column separates its two sides. A dropped blaster or
    // a teammate crossing the chalk must not cancel a player's signal.
    !w.physics.cast(atHeight(a.p,.88),atHeight(g.nodes[i],.88),.14,[],true))
  q.walk=next(a.p,g.walk)
  // Clear the raised lip between the two columns before asking the player
  // to turn. A diagonal off the slope can snag the right-hand footing.
  if(node===undefined&&dist(a.p,home)>=(q.arrived===undefined?1.62:2.88)){
    delete q.arrived;delete q.cover;return
  }
  q.arrived??=t
  q.walk=g.walk.length
  if(node===undefined||!a.grounded)delete q.cover
  else q.cover=node
}

/** An approach from the opposite side of a column cannot simply point
 * back at the entrance. Only query loaded colliders, never stream or
 * mutate the walk cursor while the HUD/Agent is inspecting the route. */
function waypoint(w:World,court:Court,goal:Vec){
  const a=w.actor,skip=['player',court.host,...court.roster,...a.held?[a.held]:[]]
  const clear=(p:Vec)=>!w.physics.traceWalk(a.p,p,skip)
  if(clear(goal))return goal
  const g=transitGraph(court)
  let cost=homeCost.get(g)
  if(!cost){cost=routes(g,g.spawns[0],()=>0).cost;homeCost.set(g,cost)}
  const options=g.nodes.map((p,i)=>{
    const d=dist(p,a.p)
    return {p,d,total:d+cost[i]}
  }).filter(x=>x.d>.16&&x.d<13&&Number.isFinite(x.total)).sort((a,b)=>a.total-b.total)
  return options.find(row=>clear(row.p))?.p??goal
}

/** The other flank is defined in court space. Turning the camera after
 * choosing cover cannot swap our partner's assignment. */
export function supportWing(g:Court,q:Intro){
  const entry=g.entrance!,p=g.nodes[q.cover??g.spawns[0]]
  const [a,b]=entry.meet.map(k=>plane(g.nodes[k],p))
  return a<b?1:0
}

/** Stagger from the actual first run. A runner arriving at a waiting
 * point must not restart the clock, nor should a rematch cue the team
 * before the previous pair has left. */
export function wingTime(w:World,g:Court,q:Intro,second=false){
  if(q.signal===undefined||!q.partner)return Infinity
  const ready=Math.max(q.signal+Math.round(.28*HZ),q.partner.tick+Math.round(1.52*HZ))
  const [,a,b]=g.roster,people=w.state.social!.people
  const cleared=(id:string)=>people[id].reason==='between-rounds'?people[id].since+1:0
  if(!second)return Math.max(ready,cleared(a),cleared(b))
  const lead=people[a]
  return Math.max(ready,lead.reason==='joining'?lead.since:ready)+Math.round(.68*HZ)
}

export function flankTime(w:World,g:Court,q:Intro){
  const lead=w.state.social!.people[g.roster[2]]
  return Math.max(wingTime(w,g,q,true),lead.reason==='joining'?lead.since:0)+Math.round(.54*HZ)
}

// A runner who missed the scheduled entry could not find a concealed,
// clear step. Eligibility still depends on the scene, never a player zone.
export function waitingForSpace(w:World,g:Court,q:Intro){
  const s=w.state.social!,x=s.transit
  if(!x||x.mode!=='in'||q.spawned!==undefined||!q.partner)return false
  const [,a,b]=g.roster,first=x.members[a],second=x.members[b]
  if(Object.values(x.members).some(m=>m.exiting)||q.extra&&g.extra&&s.people[g.extra.roster[0]].reason!=='lineup')return false
  if(first.active&&second.active)return !!(q.extra&&g.extra&&!x.members[g.extra.roster[1]].active&&
    w.state.tick>flankTime(w,g,q))
  return w.state.tick>wingTime(w,g,q,first.active)
}

function teammateSide(w:World,g:Court){
  const id=g.roster[0],a=w.actor,m=w.state.social!.people[id]
  if(!g.entrance||!w.society.active(id)||plane(a.p,m.p)>9)return
  const angle=wave(look(a.p,m.p)-a.yaw)
  if(Math.abs(angle)<1.08||w.physics.cast(w.eye,residentPoint(w,id,m.p,1.58),.02,[],true))return
  return Math.abs(angle)>2.48?'身后':angle>0?'左边':'右边'
}

/** Pure, serializable view for the world marker, HUD and Agent. */
export function objective(w:World,g:Court,q:Intro):Objective{
  const p=w.actor.p,candidates=coverNodes(g)
  const target=(phase:Objective['phase'],at:Vec,label:string,node?:number):Objective=>({
    phase,target:[...at],distance:plane(at,p),label,...node!==undefined?{node}:{}
  })
  if(q.handoff){
    const m=w.state.social!.people[q.host]
    return {...target('receive',m.p,receiveLine(w,q.handoff,m,g)),who:q.host,speaker:w.defs.get(q.host)!.name}
  }
  if(q.signal!==undefined||q.spawned!==undefined){
    const here=q.cover??g.spawns[0]
    if(g.entrance&&q.signal!==undefined){
      const [id]=g.roster
      const active=q.partner&&w.state.tick-q.partner.tick>=0
      if(active&&q.extra&&g.extra&&q.spawned===undefined){
        const partner=g.extra.roster[0],s=w.state.social!
        const arriving=s.people[partner].reason!=='lineup',leaving=Object.values(s.transit?.members??{}).some(m=>m.exiting)
        if(arriving||leaving)return {...target('assemble',g.nodes[here],leaving?'等他们走过去再开。':
          w.defs.get(partner)!.name+'还在侧廊，马上到。',here),who:id,speaker:w.defs.get(id)!.name}
      }
      if(waitingForSpace(w,g,q)){
        const back=plane(p,g.nodes[here])>2.8
        return {...target('assemble',back?waypoint(w,g,g.nodes[here]):g.nodes[here],
          back?'先回柱子这边，我等你。':'给他们让点空，往旁边挪一步。',here),who:id,speaker:w.defs.get(id)!.name}
      }
      const side=q.partner&&w.state.tick-q.partner.tick<1.39*HZ&&teammateSide(w,g)
      const swap=q.relief&&active&&!q.extra
      const line=swap?roundLine(w,g,'relieve','笔给我，换你上。'):!active?w.defs.get(id)!.name+'，我到位了！':side?'我在你'+side+'。':supportWing(g,q)?
        roundLine(w,g,'left','我盯楼梯，你看树那边。'):roundLine(w,g,'right','树那边交给我。你看楼梯。')
      if(q.relief&&active&&q.extra&&q.spawned!==undefined)
        return {...target('assemble',g.nodes[here],roundLine(w,g,'pass','我来记。别忘了你跟谁一队。'),here),
          who:q.relief.out,speaker:w.defs.get(q.relief.out)!.name}
      const blocked=q.spawned!==undefined&&w.state.tick-q.spawned>=assemblyTicks
      return {...target('assemble',g.nodes[here],blocked?'转个身，我把这把递给你。':line,here),
        who:blocked?q.host:active?id:'player',speaker:blocked?w.defs.get(q.host)!.name:active?w.defs.get(id)!.name:'我'}
    }
    const elapsed=(w.state.tick-(q.signal??q.spawned!))/HZ
    const [id,label]=q.spawned!==undefined?[q.host,w.state.tick-q.spawned>=assemblyTicks?
      '这里太挤，转个身或往旁边挪一步。':q.relief?'好，这回我跟你。':'齐了，来吧。']:
      elapsed<2.7?[g.roster[0],'来了，就在侧廊。']:
      elapsed<6.3?[q.host,q.relief?'别把我写到记分那栏去啊。':'打中橙队算一分，先到 '+g.points+' 分赢。']:
      [g.roster[0],'我看这边，另一头交给你。']
    return {...target('assemble',g.nodes[here],label,here),who:id,speaker:w.defs.get(id)!.name}
  }
  if(q.arrived===undefined){
    const host=w.defs.get(q.host)!.name
    const want=g.walk[q.walk]??g.walk.at(-1)!
    const m=w.state.social!.people[q.host],goal=waypoint(w,g,want)
    if(m.wave!==undefined&&m.wave>=q.tick&&w.state.tick-m.wave<HZ*1.83&&plane(p,m.p)<6)
      return {...target('follow',goal,g.entrance?roundLine(w,g,'follow','跟我来，'+w.defs.get(g.roster[0])!.name+'在前面。'):'跟我来，进门找根柱子。'),who:q.host,speaker:host}
    return target('follow',goal,'跟'+host+'进门廊')
  }
  if(q.cover!==undefined){
    const side=q.partner&&teammateSide(w,g),hint=side?w.defs.get(g.roster[0])!.name+'在'+side+'，':''
    return {...target('signal',g.nodes[q.cover],hint+'喊“'+call+'”',q.cover),action:'use'}
  }
  const node=candidates.reduce((n,i)=>plane(p,g.nodes[i])+.32<plane(p,g.nodes[n])?i:n)
  const point=waypoint(w,g,g.nodes[node])
  return target('cover',point,'选一根圆柱作掩护',point===g.nodes[node]?node:undefined)
}

export function signal(w:World,g:Court,q:Intro,emit:Emit){
  if(q.signal!==undefined||q.spawned!==undefined)return
  locate(w,g,q)
  if(q.cover===undefined)return 'not-in-cover'
  if(q.relief)w.society.stories.dirty=true
  q.signal=w.state.tick
  q.signalCause=emit('scrimmage.signalled',q.id,q.host,{at:[...w.actor.p],node:q.cover,word:call},q.cause).id
}

/** Only the host follows a scripted path. A column, a passing rider or a
 * player standing still can delay him without locking the player's view. */
export function walkIn(w:World,game:MatchDefinition,q:Intro,emit:Emit){
  const {guide,walk}=game.scrimmage,t=w.state.tick,m=w.state.social!.people[q.host],a=w.actor
  if(dist(a.p,walk.at(-1)!)>28&&dist(a.p,q.from)>18)return 'left-court'
  if(m.homeward&&returnToDuty(w,game.scrimmage,m,emit))return
  const elapsed=t-q.tick
  while(guide[q.guide]&&plane(guide[q.guide],m.p)<.13)q.guide++
  const lead=guide[q.guide]
  if(lead&&elapsed>Math.round(.32*HZ)&&plane(m.p,a.p)<8){
    decide(m,q.host,t,'stroll','guide',emit,'player',q.cause)
    advance(w,q.host,m,lead,2.12,{slide:true,run:true,item:a.held??undefined})
  }else{
    decide(m,q.host,t,'watch','guiding',emit,'player',q.cause)
    m.v=zero()
    face(m,a.p)
  }
  project(w,q.host,m)
}
