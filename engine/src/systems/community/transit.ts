// SPDX-License-Identifier: MIT
import {residentPoint,stature} from './stature'
import type {Vec} from '../../content/schema'
import {approach,clamp,delta,dist,dot,forward,look,plane,right,vadd,wave,zero} from '../../kernel/math'
import {DT,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {screened} from './screen'
import {bench,coverNodes,flankTime,supportWing,waitingForSpace,wingTime} from './arrival'
import {advance,decide,face,project} from './motion'
import {matchGraph,routes,transitGraph} from './routes'
import {sideline} from './relief'
import {players,stations} from './squads'
import type {Emit,Intro,MatchDefinition,Transit} from './state'

type Ground=MatchDefinition['scrimmage']
type Member=Transit['members'][string]
// Transit owns every available body, even when a smaller rematch starts
// with the two additional players still walking out of the previous game.
const rosters=new WeakMap<Ground,readonly string[]>()
function roster(g:Ground){
  let ids=rosters.get(g)
  if(!ids)rosters.set(g,ids=players(g,true))
  return ids
}
const reserve=3,visitor=4
function wingFor(g:Ground,i:number){
  if(!g.entrance||!i||i===reserve)return
  return g.entrance.wings[i===visitor?0:i-1]
}

function begin(w:World,game:MatchDefinition,mode:Transit['mode'],q?:Intro){
  const s=w.state.social!
  if(s.transit?.id===game.id&&s.transit.mode===mode)return s.transit
  const members:Transit['members']={}
  const g=game.scrimmage
  for(const id of roster(g)){
    const m=s.people[id],active=w.physics.object(id).isEnabled()
    members[id]={active,path:[],blocked:0}
    const staying=id===g.roster[0]||q?.extra&&id===g.extra?.roster[0]
    if(mode==='in'&&active&&g.entrance&&!staying)members[id].exiting=true
    delete m.seen;delete m.heard;delete m.wave;delete m.retreat
  }
  const x:Transit={id:game.id,tick:w.state.tick,mode,members}
  s.transit=x
  return x
}
function gates(g:Ground,i:number){
  const entry=g.entrance
  if(!entry){
    const starts=stations(g,true)
    return g.nodes.map((_,j)=>j).filter(j=>!starts.includes(j))
  }
  const wing=wingFor(g,i)
  if(i===visitor)return [...entry.wings.map(v=>v.path[0]),...entry.gates]
  return wing?[wing.path[0],...entry.gates]:[...entry.gates].reverse()
}
function stepIn(w:World,g:Ground,i:number,member:Member,goal:number){
  if(stepFrom(w,g,i,member,goal,wingFor(g,i)))return true
  // The centre runner can also cut in from the other screened approach
  // if a spectator is looking straight behind the first wing.
  return i===visitor&&!!g.entrance&&stepFrom(w,g,i,member,goal,g.entrance.wings[1])
}
function stepFrom(w:World,g:Ground,i:number,member:Member,goal:number,wing:ReturnType<typeof wingFor>){
  const s=w.state.social!,id=roster(g)[i],m=s.people[id],height=stature(w,id,m)
  // A spectator can stand behind the pad. Check only the distant part
  // of this same authored approach, from upstream toward the court.
  const doors=wing?wing.path.slice(0,-1):gates(g,i),home=g.nodes[g.spawns[0]]
  for(const [index,door] of doors.entries()){
    let at=g.nodes[door]
    if(wing&&index&&plane(at,home)<.7*plane(g.nodes[doors[0]],home))break
    w.physics.ensure(at)
    // The last visitor shares the concealed first turn, then cuts into
    // the middle on the court graph instead of following a wing all the way.
    const path=wing&&i!==visitor?wing.path.slice(index+1):
      routes(i===visitor?matchGraph(g):g,door,()=>0).path(goal)
    if(!path.length)continue
    const next=g.nodes[path[0]],panel=wing&&w.defs.get(wing.screen)
    const clear=(p:Vec)=>!roster(g).some(key=>s.transit!.members[key].active&&plane(s.people[key].p,p)<1.2)&&
      !w.physics.standBlocker(p,[],.094,0,height)&&screened(w,p,look(p,next),panel,height)
    if(!w.physics.support(at,.24,.31)||!clear(at)){
      // A high, oblique boom can see over the normal waiting mark. Tuck
      // in behind the same pad, with the same visibility and route checks.
      if(!panel||index)continue
      at=vadd(at,delta(panel.p,at),.5)
      at[1]=g.nodes[door][1]
      const floor=w.physics.support(at,.24,.31)
      if(!floor)continue
      at[1]=floor.y+.014
      if(!clear(at)||w.physics.traceWalk(at,next,[],height))continue
    }
    if(wing&&index&&w.physics.traceWalk(at,next,[],height))continue
    const yaw=look(at,next)
    m.p=[...at];m.yaw=yaw;m.v=zero();m.pitch=-.14;m.headYaw=m.crouch=0
    member.active=true;member.path=path;member.node=door
    bench(w,s,id,true)
    return true
  }
  return false
}

/** Reconnect after a cancellation or replay on the same side of a wall.
 * Penalize the occupied exit, keeping the west gate available as a bypass. */
function redirect(w:World,g:Ground,i:number,member:Member,goal:number|undefined){
  const id=roster(g)[i],m=w.state.social!.people[id],{nodes}=g,height=stature(w,id,m)
  const nearest=nodes.map((v,k)=>({k,d:dist(m.p,v)})).sort((a,b)=>a.d-b.d)
  const origin=nearest.find(({k,d})=>d<.04||d<5.6&&!w.physics.traceWalk(m.p,nodes[k],[id],height))
    ??nearest.find(({k,d})=>d<5.6&&!w.physics.traceWalk(m.p,nodes[k],[...roster(g),'player',g.host],height))
  if(!origin)return
  const {k:from,d}=origin
  const table=routes(g,from,(_,b)=>member.blocked&&member.path[0]===b?36:0)
  if(goal===undefined){
    const choices=gates(g,i)
    let best=Infinity
    for(const door of choices){
      const range=plane(nodes[door],w.actor.p),cost=table.cost[door]+(range<8?64:0)
      if(door===from)continue
      // A spectator following a runner around a corner can see both
      // waiting positions. Prefer the other corridor over pacing there.
      const value=cost+(!screened(w,nodes[door],look(m.p,nodes[door]),undefined,height)?84:0)
      if(value<best){goal=door;best=value}
    }
  }
  if(goal===undefined)return
  const path=table.path(goal)
  if(d>.035){path.unshift(from);delete member.node}
  else member.node=from
  member.path=path
  member.blocked=0
}
/** Walk the clear shoulder of the lane when a spectator is standing on
 * a waypoint. The detour is never saved as an arbitrary world position. */
function pass(w:World,g:Ground,id:string,member:Member){
  const path=member.path
  const m=w.state.social!.people[id],p=w.physics,height=stature(w,id,m)
  const others=['player',g.host,...roster(g).filter(key=>key!==id&&w.state.social!.transit!.members[key].active)]
  let dest=g.nodes[path[0]]
  if(path.length>1&&plane(m.p,dest)<1.16&&others.some(key=>plane(w.position(key),dest)<.61)&&
    !p.traceWalk(m.p,g.nodes[path[1]],[id,...others],height)){
    member.node=path.shift();dest=g.nodes[path[0]]
  }
  const yaw=look(m.p,dest),ahead=forward(yaw),side=right(yaw)
  for(const key of others){
    if(key!=='player'&&!p.object(key).isEnabled())continue
    const at=w.position(key),offset=delta(at,m.p)
    if(Math.abs(offset[1])>1.5||plane(at,m.p)>1.38||plane(at,dest)<.61)continue
    const along=dot(ahead,offset),cross=dot(side,offset)
    if(along<.015||Math.abs(cross)>.65||along>plane(m.p,dest))continue
    const turn=cross>.015?-1:1
    for(const width of [.82,.71])for(const sign of [turn,-turn]){
      const to=vadd(vadd(at,side,sign*width),ahead,-.47)
      // A clear sweep of the torso can still cross a raised slab at
      // ankle height. Sample the same sole and step as advance, starting
      // on the runner's floor even if the spectator stands on a ledge.
      const line=delta(to,m.p),n=Math.ceil(plane(m.p,to)/.25)
      let y=m.p[1],clear=true
      for(let j=1;j<=n;j++){
        const step=vadd(m.p,line,j/n);step[1]=y
        const fit=p.support(step,.24,.31,[id])
        if(!fit){clear=false;break}
        step[1]=y=fit.y+.014
        if(p.standBlocker(step,[id],.094,0,height)){clear=false;break}
      }
      to[1]=y
      if(clear&&!p.traceWalk(m.p,to,[id],height))return to
    }
  }
  return dest
}

// On a shared narrow leg, match the runner in front instead of stepping
// off the edge of a raised path to overtake them. A stationary blocker
// or opposing foot traffic still uses the normal shoulder/redirect checks.
function followingPace(w:World,g:Ground,id:string,member:Member){
  if(!g.extra)return
  const s=w.state.social!,at=s.people[id].p,dest=g.nodes[member.path[0]]
  const ahead=forward(look(at,dest))
  let pace=Infinity
  for(const key of roster(g)){
    if(key===id||!g.extra.roster.includes(key)&&!g.extra.roster.includes(id))continue
    const other=s.transit!.members[key]
    if(!other.active||!other.path.length||member.path[0]!==other.path[0]&&member.path[1]!==other.path[0])continue
    const lead=s.people[key],gap=plane(at,lead.p),speed=dot(ahead,lead.v)
    if(gap>2.3||speed<.45||dot(ahead,delta(lead.p,at))<.76*gap)continue
    pace=Math.min(pace,Math.max(.2,speed+(gap-1.62)*3))
  }
  return Number.isFinite(pace)?pace:undefined
}

// A path persists across changes of control. Only a visited node can
// become the origin of the next leg. No position changes on stage cuts.
function follow(w:World,g:Ground,i:number,member:Member,goal:number|undefined,emit:Emit,hold=false){
  const id=roster(g)[i],m=w.state.social!.people[id],t=w.state.tick,entering=goal!==undefined
  w.physics.ensure(m.p)
  const stop=hold?member.path[0]??member.node:goal
  const gap=stop===undefined?Infinity:plane(m.p,g.nodes[stop])
  const meeting=i===0&&entering&&!!g.entrance?.meet.includes(goal)
  // A spectator may be standing on the reserve's mark. Once the runner
  // has stopped beside them, don't make the introduction oscillate
  // between ready and blocked while the player stays on that spot.
  const settled=i===reserve&&member.node===goal&&m.reason==='lineup'
  const arrived=gap<(meeting?.13:.04)||gap<1.32&&(member.blocked>=20||settled)
  while(!arrived&&member.path.length&&plane(m.p,g.nodes[member.path[0]])<.027)member.node=member.path.shift()
  if(!arrived&&(!member.path.length||member.blocked>=34||entering&&member.path.at(-1)!==goal))
    redirect(w,g,i,member,goal)
  const moving=!arrived&&member.path.length>0
  const limit=moving?followingPace(w,g,id,member):undefined
  const dest=moving?(limit===undefined?pass(w,g,id,member):g.nodes[member.path[0]]):undefined
  m.crouch=approach(m.crouch??0,0,4*DT)
  m.pitch=approach(m.pitch,arrived?0:-.18,2.4*DT)
  if(arrived){
    if(!g.entrance&&m.reason!=='lineup'&&i===0)m.wave=t
    decide(m,id,t,'watch',meeting?'checking-in':'lineup',emit,'player')
    if(!hold){member.path=[];member.node=goal}
    member.blocked=0;m.v=zero()
    face(m,w.actor.p)
    const angle=clamp(wave(look(m.p,w.actor.p)-m.yaw),-.72,.72)
    // Check the approaches during a long wait. A fresh greeting takes priority.
    const scan=meeting&&t-(m.wave??m.since)>HZ*2?.57*Math.sin((t-m.since)/109):0
    m.headYaw=approach(m.headYaw??0,clamp(angle+scan,-.74,.74),3.8*DT)
  }else if(dest){
    decide(m,id,t,'stroll',entering?'joining':'leaving',emit)
    const next=g.nodes[member.path[1]],turn=next?wave(look(dest,next)-m.yaw):0
    const check=meeting&&gap<1.9?wave(look(m.p,w.actor.p)-m.yaw):turn*clamp(1.6-plane(m.p,dest))
    m.headYaw=approach(m.headYaw??0,clamp(check,-.57,.57),3.2*DT)
    const pace=entering?[3.74,3.57,3.29,3.62,3.47][i]:[2.93,2.77,3.07,3.09,2.95][i]
    const speed=Math.min(pace,meeting?Math.sqrt(10*gap):Infinity,limit??Infinity)
    if(advance(w,id,m,dest,speed,{run:true}))member.blocked=0
    else member.blocked=Math.min(90,member.blocked+1)
  }else m.v=zero()
  project(w,id,m)
  return arrived
}

function leave(w:World,g:Ground,i:number,member:Member,emit:Emit){
  const id=roster(g)[i],s=w.state.social!,m=s.people[id]
  const gate=gates(g,i).some(k=>plane(m.p,g.nodes[k])<.09)
  // No clock-driven disappearance. If a player follows a runner, continue
  // through another exit. Restore their magazine only once out of sight.
  if(dist(m.p,w.actor.p)>66||gate&&screened(w,m.p,m.yaw,undefined,stature(w,id,m))){
    bench(w,s,id,false)
    if(![w.actor.held,w.actor.device?.offhand?.id].some(key=>key?.startsWith(id+'.soft.'))){
      w.physics.loadRounds(w.society.kits.get(id)!);delete m.spent
    }
    member.active=false;member.path=[];member.blocked=0;delete member.node;delete member.exiting
    m.v=zero();m.pitch=0;delete m.crouch;delete m.headYaw;delete m.seen;delete m.heard
    delete m.jump
    decide(m,id,w.state.tick,'rest','between-rounds',emit)
    return true
  }
  follow(w,g,i,member,undefined,emit)
  return false
}

/** Prefer the other side of the doorway. A teammate reacts to the
 * visitor's real choice of cover. If they are already together, stay
 * together instead of crossing the player's sights to swap sides. */
function meet(w:World,g:Ground,q:Intro,member:Member,emit:Emit,waiting:boolean){
  const id=g.roster[0],t=w.state.tick,m=w.state.social!.people[id],entry=g.entrance!
  if(q.relief?.out===id&&q.partner&&q.signal!==undefined){
    follow(w,g,0,member,sideline(g),emit)
    return
  }
  if(!waiting&&q.partner&&q.signal!==undefined&&t>=Math.max(q.partner.tick+Math.round(1.39*HZ),q.signal+Math.round(.22*HZ))){
    const exit=entry.wings[supportWing(g,q)].path.at(-1)!
    follow(w,g,0,member,exit,emit)
    return
  }
  const near=coverNodes(g).indexOf(q.cover??-1)
  const node=q.partner?.node??entry.meet[near===1?0:1]
  if(!member.active&&((t-q.tick)%19!==0||!stepIn(w,g,0,member,node)))return
  const settled=follow(w,g,0,member,node,emit)
  if(!settled||q.handoff||q.partner)return
  const d=plane(m.p,w.actor.p)
  if(d>9&&q.signal===undefined||Math.abs(wave(look(m.p,w.actor.p)-m.yaw))>.72)return
  // Look at the real player, clear of the pillar, before raising the hand.
  // If the player has called and moved away, their voice still reaches us.
  if(w.physics.cast(residentPoint(w,id,m.p,1.58),w.eye,.02,[],true)&&
    (q.signal===undefined||t-q.signal<HZ*1.5))return
  const contact=emit('scrimmage.partner',q.id,id,{node,at:[...m.p]},q.cause)
  m.wave=t
  q.partner={node,tick:t,cause:contact.id}
}

// Give the first teammate a head start through the screened corridor.
// The second one peels off on our side while the player meets the host.
function reinforce(w:World,g:Ground,q:Intro,x:Transit,emit:Emit){
  const id=g.roster[0],lead=w.state.social!.people[id]
  const extra=g.extra!,member=x.members[extra.roster[0]]
  const goal=q.relief?.out===extra.roster[0]?sideline(g):extra.spawns[0]
  const since=lead.reason==='joining'?Math.max(q.tick,lead.since):q.tick
  const elapsed=w.state.tick-since-Math.round(1.24*HZ)
  if(!member.active&&(!x.members[id].active||elapsed<0||elapsed%17!==0||!stepIn(w,g,reserve,member,goal)))return false
  return follow(w,g,reserve,member,goal,emit)
}

// The third opponent follows the concealed part of the first wing, with
// room for both leaders to get clear. They branch onto the middle lane.
function flank(w:World,g:Ground,q:Intro,x:Transit,emit:Emit){
  const extra=g.extra!,member=x.members[extra.roster[1]],goal=extra.spawns[1]
  const elapsed=w.state.tick-flankTime(w,g,q)
  if(!member.active&&(elapsed<0||elapsed%17!==0||!stepIn(w,g,visitor,member,goal)))return false
  follow(w,g,visitor,member,goal,emit)
  return member.node!==undefined&&!g.entrance!.wings.some(wing=>member.node===wing.path[0])
}

/** A local greeting, followed by two independent runs from distant cover.
 * Every runner retains movement, collision and identity. The
 * response is acknowledged before the other team can enter on either side. */
function approachCourt(w:World,g:Ground,q:Intro,x:Transit,emit:Emit){
  const entry=g.entrance!,t=w.state.tick
  // When a rematch is called immediately, one runner may still have
  // the entire return leg to cover. Hold the greeting until both have
  // cleared, without reversing a run in an already-started save.
  const rivals=g.roster.slice(1).map(id=>x.members[id])
  const clearing=roster(g).some(id=>x.members[id].exiting)
  const extra=q.extra&&g.extra
  if(g.extra)for(const [j,id] of g.extra.roster.entries()){
    const member=x.members[id]
    if(member.exiting)leave(w,g,reserve+j,member,emit)
  }
  const covered=!extra||!x.members[extra.roster[0]].exiting&&reinforce(w,g,q,x,emit)
  const waiting=waitingForSpace(w,g,q)
  meet(w,g,q,x.members[g.roster[0]],emit,!covered||waiting||clearing&&rivals.every(m=>!m.active||m.exiting))
  const ready=wingTime(w,g,q)
  let joined=true
  for(const [j,wing] of entry.wings.entries()){
    const i=j+1,member=x.members[g.roster[i]]
    const elapsed=t-(j?wingTime(w,g,q,true):ready)
    // If a spectator blocks the second lane, the first player can
    // finish their current leg, not the entire run past the teammate.
    const hold=waiting&&member.active
    const goal=wing.path.at(-1)!
    // A visible player from the preceding round must finish leaving on
    // foot. Do not lift them out of the world to re-seed a return match.
    if(member.exiting){
      leave(w,g,i,member,emit)
      joined=false;continue
    }
    if(!member.active&&(!covered||clearing||j&&!rivals[0].active||elapsed<0||elapsed%17!==0||!stepIn(w,g,i,member,goal))){
      joined=false;continue
    }
    follow(w,g,i,member,goal,emit,hold)
  }
  return joined&&ready<=t&&!clearing&&(!extra||flank(w,g,q,x,emit))
}

export function arrive(w:World,game:MatchDefinition,q:Intro,emit:Emit){
  const g=transitGraph(game.scrimmage)
  if(!g.entrance&&q.signal===undefined)return false
  const x=begin(w,game,'in',q)
  if(g.entrance){
    // Upgrade an in-flight visit from a prior pack. Its runner numbers
    // refer to the same surveyed path, but the clock used to start later.
    if(x.tick!==q.tick){
      // Old paths lead *into* the former lineup. Reconnect from the
      // current foot position instead of walking the whole obsolete leg.
      for(const id of roster(g).slice(1)){
        const member=x.members[id]
        if(!member.active)continue
        member.exiting=true;member.path=[];member.blocked=0;delete member.node
      }
      x.tick=q.tick
    }
    return approachCourt(w,g,q,x,emit)
  }
  let assembled=true
  const goals=stations(g,q.extra)
  for(const [i,id] of roster(g).entries()){
    const member=x.members[id],elapsed=w.state.tick-x.tick-[32,0,13,48,66][i]
    const goal=q.relief?.out===id?sideline(g):goals[i+1]
    if(goal===undefined){
      if(member.active&&!leave(w,g,i,member,emit))assembled=false
      continue
    }
    if(!member.active&&(elapsed<0||elapsed%19!==0||!stepIn(w,g,i,member,goal))){
      assembled=false;continue
    }
    if(!follow(w,g,i,member,goal,emit))assembled=false
  }
  return assembled
}
export function depart(w:World,game:MatchDefinition,emit:Emit){
  const x=begin(w,game,'out'),s=w.state.social!,g=transitGraph(game.scrimmage)
  let left=true
  for(const [i,id] of roster(g).entries()){
    const member=x.members[id],m=s.people[id]
    if(!member.active)continue
    if(w.state.tick===x.tick){
      decide(m,id,w.state.tick,'stroll','leaving',emit)
      m.v=zero();left=false;continue
    }
    if(!leave(w,g,i,member,emit))left=false
  }
  if(left)delete s.transit
  return left
}
