// SPDX-License-Identifier: MIT
import {heightRatio,residentPoint,stature} from './stature'
import type {Entity,Vec} from '../../content/schema'
import {capacity,radiusOf,roundId,speedOf} from '../../content/loads'
import {approach,clamp,delta,dist,dot,forward,look,mul,plane,right,vadd,wave,zero} from '../../kernel/math'
import {DT,G,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {carryPose} from '../toolPose'
import {placeHandPose,rotateBy} from '../handPose'
import {releaseAt} from '../handheld'
import {crouchDepth} from '../stance'
import {commit,maintain,releaseOrder,report,role,shield} from './maneuver'
import {runLeg,atHeight,decide,face,lowered,notices,project,visible} from './motion'
import {matchGraph,routes} from './routes'
import {lineup,stations,teamAt} from './squads'
import {borrow,change,closest,promise} from './relief'
import {giveSpace,nearbyCover,sidestep} from './space'
import {lane,type Emit,type MatchDefinition,type Person,type PlayerSlot,type SoftMatch,type Tally} from './state'
export {arrive,depart} from './transit'

type Ground=MatchDefinition['scrimmage']

export const changeTicks=(e:Entity)=>Math.round(HZ*(e.grip?.feed?.seconds??1.25))
export function start(w:World,game:MatchDefinition,cause:number,emit:Emit){
  const s=w.state.social!,t=w.state.tick,g=game.scrimmage
  const extra=!!(s.intro?.extra&&g.extra),spots=stations(g,extra)
  const runners=g.entrance&&s.intro?.partner?s.transit?.members:undefined
  const relief=s.intro?.relief
  if(relief){
    borrow(s,relief.out,relief.in)
    w.society.stories.dirty=true
  }
  delete s.intro;delete s.transit
  const born=emit('scrimmage.started',game.id,'player',{seconds:g.seconds,points:g.points,...extra&&{extra:true},...change(relief)},cause)
  const slots:PlayerSlot[]=['player',...lineup(g,extra,relief)].map((id,i)=>({
    id,team:teamAt(i),spent:s.people[id]?.spent??0,throws:0,tags:0,next:t+121+(i%4)*35,invulnerable:0,
    node:relief?.in===id?closest(g,s.people[id]):spots[i],path:[],blocked:0,plan:t+68+i*17,role:i?'bot':'player',readyAt:t+65+i*18
  }))
  // Continue precisely the same leg, stride and facing. A stage change
  // grants scoring and control, never a new transform or a lineup.
  if(runners)for(const slot of slots.slice(1)){
    const runner=runners[slot.id],m=s.people[slot.id]
    if(runner?.node!==undefined){slot.node=runner.node;slot.path=runner.path.slice()}
    delete m.retreat;delete m.heard;delete m.seen
  }
  s.match={id:game.id,...relief&&{relief},start:t,end:t+g.seconds*HZ,cause:born.id,slots,score:[0,0],shots:{}}
}

const chest=(w:World,id:string)=>id==='player'?1.14-.43*crouchDepth(w.actor):
  (1.14-lowered(w.state.social!.people[id]))*heightRatio(stature(w,id))
const skipTarget=(w:World,id:string,target:string)=>target==='player'?
  [id,target,w.actor.held??'',w.actor.device?.offhand?.id??'']:[id,target]

// Signed distance beside a teammate's firing line. A raised toy is
// observable only across a clear lane. Otherwise predict the line from
// our own last sighting or sound, never from an unseen opponent's pose.
const laneMargin=1.16
function laneSide(origin:Vec,yaw:number){
  const along=forward(yaw),side=right(yaw)
  return (point:Vec)=>{
    const v=delta(point,origin)
    return dot(v,along)>.4?dot(v,side):undefined
  }
}
function playerLine(w:World,id:string,m:Person){
  const a=w.actor
  if(a.device?.kind==='blaster'&&a.device.lift>.7&&!w.physics.cast(residentPoint(w,id,m.p),atHeight(a.p),.015,[],true))
    return laneSide(a.p,a.yaw)
}

// Teammates can call their intended stations. A passing body can mask
// a glimpse of a toy but cannot make another route physically shorter.
const links=new WeakMap<Ground,number[][]>()
function neighbours(g:Ground){
  let next=links.get(g)
  if(!next){
    next=g.nodes.map(()=>[])
    for(const [a,b] of g.edges){next[a].push(b);next[b].push(a)}
    links.set(g,next)
  }
  return next
}

function clue(m:Person){
  if(m.heard&&(!m.seen||m.heard.tick-m.seen.tick>HZ*.72))return m.heard.at
  return m.seen?.at
}
function plan(w:World,match:SoftMatch,g:Ground,slot:PlayerSlot,m:Person,i:number,hide:boolean,guarding=false){
  const t=w.state.tick,p=w.physics,{nodes}=g,edges=neighbours(g),skip=[slot.id]
  const height=stature(w,slot.id,m),scale=heightRatio(height)
  const recent=clue(m)??report(w,match,slot,m),long=w.society.kit(slot.id)?.grip?.handling?.stance==='long'
  const task=hide&&recent?'shelter':role(w,match,slot,recent,guarding,long)
  const partners=match.slots.filter(a=>a!==slot&&a.team===slot.team).map(a=>{
    const player=a.role==='player',peer=w.state.social!.people[a.id]
    const here=player?w.actor.p:peer.p,goal=player?here:peer.retreat?.p??nodes[a.path.at(-1)??a.node]
    const line=player?playerLine(w,slot.id,m):peer.intent==='play'&&
      visible(w,residentPoint(w,slot.id,m.p),residentPoint(w,a.id,here),[slot.id,a.id])?laneSide(here,peer.yaw):undefined
    return {player,here,goal,line}
  })
  const buddy=partners.find(a=>a.player),support=!!buddy
  const anchor=buddy?.here??partners[0].goal
  const aimed=buddy?.line,side=aimed??(recent?laneSide(anchor,look(anchor,recent)):undefined)
  // An actor midway along an edge need not retrace the previous leg.
  // Never snap them to a station, or choose one through a partition.
  const near:number[]=[]
  for(let j=0;j<nodes.length;j++)if(edges[j].length&&plane(nodes[j],m.p)<2.7)near.push(j)
  near.sort((a,b)=>plane(nodes[a],m.p)-plane(nodes[b],m.p))
  const from=near.find(j=>plane(m.p,nodes[j])<.16||!p.traceWalk(m.p,nodes[j],skip,height))??slot.node
  const eye=recent&&atHeight(recent,1.32)
  const covered=(a:Vec,h=1.08)=>!!eye&&!!p.cast(atHeight(a,h*scale),eye,.025,[],true)
  const free=(a:Vec)=>partners.every(peer=>Math.abs(peer.line?.(a)??Infinity)>laneMargin&&
    (peer.player||plane(peer.goal,a)>1.08))
  // Enter a real nearby shadow while there is still time to use it.
  // A foot-sized probe around every hypothetical destination is much
  // more expensive and tells us nothing about the path from here.
  if(hide&&recent&&!slot.blocked&&plane(m.p,nodes[from])<1.5){
    const safe=shield(w,m.p,recent,slot.id)&&free(m.p)
    // A pillar that protects from one participant may leave the runner in
    // full view of another. Only consider a second, personally visible
    // opponent, and only for this decision. Never hand out a second target.
    let flank:Vec|undefined,nearest=Infinity
    if(!safe)for(const other of match.slots){
      if(other.team===slot.team||other.invulnerable>t||!p.object(other.id).isEnabled())continue
      const at=w.position(other.id),d=plane(at,m.p)
      if(d<nearest&&plane(at,recent)>1.75&&inSight(w,slot.id,m,other.id)){flank=at;nearest=d}
    }
    const shelter=!safe&&nearbyCover(w,slot.id,nodes[from],recent,m.p,g,free,flank)
    if(safe||shelter){
      slot.node=from;slot.path=[];slot.plan=t+85
      if(shelter)m.retreat={p:shelter,until:t+HZ}
      commit(w,g,slot,m,'shelter',recent)
      return
    }
  }
  const table=routes(g,from,(a,b)=>{
    if(a===from&&p.traceWalk(m.p,nodes[b],skip,height))return Infinity
    if(slot.blocked&&slot.path[0]===b)return 9
    const begin=a===from?m.p:nodes[a],end=nodes[b]
    let penalty=0
    for(const peer of partners){
      const ray=peer.line??(peer.goal===anchor?side:undefined)
      const u=ray?.(begin),v=ray?.(end)
      if(u!==undefined&&v!==undefined&&u*v<0)penalty+=peer.line?7:2.7
      if(plane(peer.goal,end)<1.25)penalty+=3.5
    }
    return penalty
  })
  const patrol=g.spawns[(support?2:0)+(slot.throws+i)%2]
  const preferred=long?7.15:support?5.15:4.6
  const hidden=new Map<number,boolean>()
  function screen(j:number){
    let value=hidden.get(j)
    if(value===undefined){value=covered(nodes[j],1.38);hidden.set(j,value)}
    return value
  }
  // Reserve different ends of the same passage. A second long runner
  // should hold an oblique angle instead of following the first one.
  const candidates:{j:number;score:number}[]=[]
  for(const [j,node] of nodes.entries()){
    const cost=table.cost[j]
    if(cost>(hide?6.9:7.8))continue
    if(partners.some(peer=>!peer.player&&peer.goal===node))continue
    let score=-.31*cost
    for(const peer of partners){
      const spacing=plane(peer.goal,node)
      score-=Math.max(0,(peer.player?3.05:3.35)-spacing)*(peer.player?2.1:2.4)
      if(peer.player)score-=Math.max(0,spacing-(long?6.8:5.35))*(long?1.28:1.73)
      const gap=Math.abs(peer.line?.(node)??Infinity)
      score-=Math.max(0,laneMargin-gap)*(peer.player?6:4.2)
    }
    if(!aimed)score-=Math.max(0,laneMargin-Math.abs(side?.(node)??Infinity))*3.5
    if(slot.blocked&&j===from)score-=4
    if(recent){
      const gap=plane(node,recent)
      if(gap<2.35)continue
      const open=!screen(j),low=open&&!covered(node,1.02)
      const edge=edges[j].some(k=>plane(nodes[k],node)<3.3&&screen(k)===open)
      if(hide){
        if(!low&&shield(w,node,recent,slot.id))score+=6.2
        score+=!open?9.2:!low?4.3:-1.7
        if(!open&&edge)score+=1.35
        if(open&&j===from)score-=3.55
        score-=Math.max(0,cost-2.65)*1.15
      }else{
        if(task==='cross'){
          // Select a genuinely different angle while somebody is watching.
          const arc=Math.abs(Math.sin(look(recent,m.p)-look(recent,node)))
          score+=arc*4.05-Math.max(0,2.16-cost)*1.74
        }else if(task==='watch'){
          score+=open?1.7:-1.4
          score-=Math.max(0,cost-2.65)*1.9
        }else if(!slot.target)score-=Math.max(0,gap-3.6)*.53
        score+=open?2.15:-1.1
        if(open&&!low)score+=1.3
        if(open&&edge)score+=1.56
        if(slot.fire!==undefined){
          const shift=Math.abs(Math.sin(look(recent,m.p)-look(recent,node)))
          score+=shift*(long?1.05:1.83)
          if(j===from)score-=long?.85:1.84
        }
      }
      let split=1
      for(const peer of partners)split=Math.min(split,Math.abs(Math.sin(look(recent,peer.goal)-look(recent,node))))
      score+=split*(long?1.6:2.34)-Math.abs(gap-(hide?6.1:preferred))*.53
    }else{
      score-=.69*plane(node,nodes[patrol])
      if(j===from)score-=1.45
    }
    candidates.push({j,score})
  }
  candidates.sort((a,b)=>b.score-a.score)
  const to=candidates.find(({j})=>j===from||!p.standBlocker(nodes[j],skip,.094,0,height))?.j??from
  slot.node=from;slot.path=table.path(to);slot.blocked=0
  // A teammate or spectator may occupy the only exit. Where no
  // connected edge works, make an actual, checked lateral step. Never
  // pretend the origin is a new angle or a sheltered post.
  if(to===from&&recent&&(hide||task==='cross')&&slot.throws){
    const escape=sidestep(w,g,slot.id,m,recent)
    if(escape&&free(escape))m.retreat={p:escape,until:t+HZ}
  }
  // A selected node is just a candidate. A post behind a pillar may
  // turn out to be exposed from the other player's new bearing.
  const protect=hide&&recent&&!m.retreat&&shield(w,to===from?m.p:nodes[to],recent,slot.id)
  commit(w,g,slot,m,task==='shelter'&&!protect?'cross':task,recent)
}
// Never use the rear proximity allowance of ordinary interactions to
// acquire a target. A little peripheral retention avoids flicker in turns.
function inSight(w:World,id:string,m:Person,target:string){
  const p=w.position(target),angle=wave(look(m.p,p)-m.yaw-(m.headYaw??0))
  return Math.abs(angle)<(m.seen?.id===target?1.69:1.48)&&notices(w,id,m,target,p,chest(w,target))
}
function observe(w:World,match:SoftMatch,m:Person,slot:PlayerSlot){
  const t=w.state.tick,previous=slot.target
  let best=Infinity
  const backing=dot(m.v,forward(m.yaw))<0
  delete slot.target
  for(const other of match.slots){
    if(other.team===slot.team||t<other.invulnerable||!w.physics.object(other.id).isEnabled())continue
    const p=w.position(other.id)
    let d=plane(m.p,p)-(other.id===m.seen?.id?1.85:0)
    // Prefer an unmarked lane when two equally visible players emerge.
    // Only a confirmed personal sighting below can authorise the target.
    if(match.slots.length===6)for(const mate of match.slots)
      if(mate!==slot&&mate.team===slot.team&&mate.target===other.id)d+=1.4
    // A cross-step is committed to the current bearing. Finish it before
    // transferring attention to someone on the opposite shoulder.
    if(backing&&m.seen?.id!==other.id&&Math.abs(wave(look(m.p,p)-m.yaw))>.62)continue
    // Ducking behind a column breaks sight by design. Keep attention on
    // that lane for one stride instead of snapping to the next distant
    // figure the instant the pillar masks the original one. A close
    // encounter or a ball from a new bearing can still interrupt the look.
    if(slot.order?.task==='shelter'&&m.seen&&other.id!==m.seen.id&&t-m.seen.tick<.72*HZ&&
      (!m.heard||m.heard.tick<=m.seen.tick)&&plane(m.p,p)>3.6)continue
    if(d>=best||!inSight(w,slot.id,m,other.id))continue
    best=d;slot.target=other.id
  }
  if(slot.target){
    if(previous!==slot.target)slot.next=Math.max(slot.next,t+26)
    m.seen={id:slot.target,at:[...w.position(slot.target)],tick:t}
  }
}

// The straight line may be clear even while a teammate is already
// cutting across it. Predict only the next fraction of a visible stride,
// against the actual release velocity. This check never steers the shot.
function crossing(w:World,b:SoftMatch,slot:PlayerSlot,start:Vec,velocity:Vec,at:Vec){
  const limit=Math.min(.33,plane(start,at)/Math.max(.1,Math.hypot(velocity[0],velocity[2])))
  for(const mate of b.slots){
    if(mate===slot||mate.team!==slot.team||!w.physics.object(mate.id).isEnabled())continue
    const peer=mate.role==='player'?w.actor:w.state.social!.people[mate.id]
    const dx=peer.p[0]-start[0],dz=peer.p[2]-start[2]
    const vx=peer.v[0]-velocity[0],vz=peer.v[2]-velocity[2]
    const t=clamp(-(dx*vx+dz*vz)/(vx*vx+vz*vz||1),0,limit)
    if(Math.hypot(dx+vx*t,dz+vz*t)>.36)continue
    const h=stature(w,mate.id),base=h===undefined?peer.p:w.position(mate.id)
    const top=h===undefined?1.78:h-lowered(w.state.social!.people[mate.id])*heightRatio(h)
    const height=start[1]+velocity[1]*t-G*.5*t*t-base[1]
    if(height>.035&&height<top&&!w.physics.cast(start,residentPoint(w,mate.id,base),.015,[],true))return true
  }
  return false
}

export function release(w:World,match:SoftMatch,slot:PlayerSlot,e:Entity,m:Person,emit:Emit){
  const t=w.state.tick,p=w.physics
  const target=match.slots.find(other=>other.id===slot.target)
  if(!target||target.team===slot.team||t<target.invulnerable||t<slot.invulnerable||
    slot.reload!==undefined||t<slot.next||slot.spent>=capacity(e))return
  // Observation is staggered. Re-check the eye right now as a target
  // can slip behind a pillar while the muzzle is still clear.
  if(!inSight(w,slot.id,m,target.id))return
  // Raise only the local hand centre. The case, muzzle offset, pellet
  // radius and exit velocity belong to the physical toy, not the rig.
  const scale=heightRatio(stature(w,slot.id,m)),base=atHeight(m.p,-lowered(m)*scale)
  const hand=carryPose(e,'right',false,m.pitch,10,1,0)
  hand.p[1]*=scale
  const pose=placeHandPose(hand,base,m.yaw)
  if(!visible(w,atHeight(base,1.32*scale),pose.p,[slot.id],.049))return
  const launch=releaseAt(p,e,slot.spent,pose.p,pose.q,slot.id)
  if(launch.blocked!==undefined)return
  const {id,start,q,velocity}=launch
  // A glimpse past a column isn't enough. Check from the real launch
  // centre, with the pellet radius, through the current lane. Teammates
  // remain solid, including a partner who stepped across since observe().
  const at=atHeight(w.position(target.id),chest(w,target.id))
  const skip=skipTarget(w,slot.id,target.id),radius=radiusOf(e)+.004
  // Dispersion and elevation change the actual line of flight. Avoid
  // slamming the first part of that arc directly into an adjacent post.
  if(crossing(w,match,slot,start,velocity,at)||!visible(w,start,at,skip,radius)||
    !visible(w,start,vadd(start,velocity,.75/Math.hypot(...velocity)),skip,radius))return
  m.spent=++slot.spent
  p.loadRounds(e,slot.spent)
  p.warp(id,start,q,velocity,mul(rotateBy([1,0,0],q),-.168/radiusOf(e)))
  slot.fire=t;slot.throws++
  const f=emit('scrimmage.launched',slot.id,id,{at:start,velocity,remaining:capacity(e)-slot.spent,index:slot.throws},match.cause)
  match.shots[id]={at:t,by:slot.id,cause:f.id,index:slot.throws}
  return true
}
function aim(w:World,b:SoftMatch,slot:PlayerSlot,m:Person,i:number,e:Entity,emit:Emit){
  const seen=m.seen!,at=seen.at,t=w.state.tick
  const distance=plane(m.p,at),long=e.grip?.handling?.stance==='long'
  const height=chest(w,seen.id)
  const spread=Math.sin((slot.throws+1)*3.805+i*4.4+b.start*.017)
  const side=(long?.076:.186),angle=look(m.p,at)+Math.atan2(side,distance)-(long?.009:.02)+spread*.083
  const turn=wave(angle-m.yaw)
  m.yaw=wave(m.yaw+clamp(turn,-5.48*DT,5.48*DT))
  // Follow the sampled chest, accounting for gravity. Dispersion is
  // repeatable; no ray damage or score based on a dice roll.
  const reach=Math.max(.5,distance-(long?.89:.765)),speed=speedOf(e)
  const scale=heightRatio(stature(w,slot.id,m)),sight=e.grip?.handling?.sight?.[1]??(long?1.343:1.395)
  const rise=at[1]+height-m.p[1]+lowered(m)*scale-(long?1.38:1.416)-(scale-1)*sight
  const arm=.48+(scale-1)*(long?.197:.295)
  const pitch=clamp(Math.atan2(rise+.5*G*(reach/speed)**2,reach+arm)+Math.cos(i+slot.throws*5)*.039,-.73,.75)
  m.pitch=approach(m.pitch,pitch,2.85*DT)
  if(t<slot.next||t-m.since<25||(m.crouch??0)>.12||Math.abs(turn)>.046||Math.abs(pitch-m.pitch)>.039||distance<1.64||distance>13)return
  // Let the preceding shot clear before committing to the same lane.
  // Keep the individual aim, fire cadence and real launch physics.
  if(b.slots.length===6&&b.slots.some(mate=>mate!==slot&&mate.team===slot.team&&
    mate.role==='bot'&&mate.fire!==undefined&&t-mate.fire<(mate.target===slot.target?29:17)))return
  if(release(w,b,slot,e,m,emit)){
    slot.next=t+((slot.throws+i)%2===0?195:130)+(slot.throws*29+i*17)%54
    releaseOrder(slot,m,t)
    slot.plan=t+1
  }else{
    releaseOrder(slot,m,t)
    slot.next=t+62
    slot.blocked=1;slot.plan=t+1
  }
}

export function recharge(w:World,b:SoftMatch,slot:PlayerSlot,m:Person,e:Entity,emit:Emit,force=false){
  const t=w.state.tick
  if(slot.reload===undefined&&(force&&slot.spent>0||slot.spent===capacity(e))&&t-(slot.fire??0)>27){
    slot.reload=t;slot.plan=t
    emit('scrimmage.reloading',slot.id,e.grip?.tool?w.defs.get(e.id)?.resident?.kit:undefined,{ticks:changeTicks(e)},b.cause)
  }
  if(slot.reload===undefined||t-slot.reload<changeTicks(e))return
  // Never pull a stray round out of the player's hands.
  if([w.actor.held,w.actor.device?.offhand?.id].some(taken=>taken?.startsWith(e.id+'.soft.')))return
  for(let i=0;i<slot.spent;i++)delete b.shots[roundId(e.id,i)]
  w.physics.loadRounds(e);slot.spent=0;delete m.spent;delete slot.reload
  slot.next=Math.max(slot.next,t+21)
}
export function play(w:World,game:MatchDefinition,b:SoftMatch,slot:PlayerSlot,i:number,e:Entity,emit:Emit){
  const s=w.state.social!,m=s.people[slot.id],t=w.state.tick,g=matchGraph(game.scrimmage)
  // The player can stay behind a pillar while both wings cross a
  // distant streamed sector. Keep each runner's real floor resident.
  w.physics.ensure(m.p)
  const lower=(depth:number)=>{m.crouch=approach(m.crouch??0,depth,3.65*DT)}
  const glance=(yaw:number)=>{m.headYaw=approach(m.headYaw??0,clamp(yaw,-.72,.72),3.6*DT)}
  if(m.seen&&t-m.seen.tick>=HZ*3){delete m.seen;delete slot.target}
  if(m.heard&&t-m.heard.tick>=HZ*2)delete m.heard
  if(slot.tag!==undefined&&t-slot.tag<75){
    delete m.retreat;delete slot.order;slot.blocked=0
    decide(m,slot.id,t,'recover','tagged',emit);m.v=zero()
    lower(.74);glance(0);m.pitch=approach(m.pitch,-.32,.032)
    project(w,slot.id,m)
    return
  }
  // The next runner can change a nearly spent magazine under cover
  // while their partner is up. Never shorten an existing firing delay.
  let support=false,changing=false,mates=0,available=0
  for(const a of b.slots){
    if(a===slot||a.team!==slot.team)continue
    if(a.role==='player'){
      support=true
      if(w.actor.device?.feed)changing=true
    }else{
      mates++
      if(a.reload!==undefined)changing=true
      const peer=s.people[a.id]
      if(a.reload===undefined&&t>=a.invulnerable&&peer.intent!=='cover'&&peer.intent!=='recover'&&peer.intent!=='reload')available++
    }
  }
  const waiting=slot.reload===undefined&&changing&&slot.spent===capacity(e)&&
    slot.fire!==undefined&&t-slot.fire<160
  if(!waiting)recharge(w,b,slot,m,e,emit,!changing&&slot.spent===capacity(e)-1&&
    slot.fire!==undefined&&t-slot.fire<65&&m.intent==='cover'&&!!m.seen&&
    !!w.physics.cast(residentPoint(w,slot.id,m.p,1.08),residentPoint(w,m.seen.id,m.seen.at,1.32),.025,[],true))
  if((t+3*i)%10===0)observe(w,b,m,slot)
  const reloading=slot.reload!==undefined
  // Never volunteer the last available observer for a retreat. A
  // player is free to move or look away instead of guarding a teammate.
  const guarding=mates>0&&!available
  const forced=waiting||reloading||slot.invulnerable>t
  const withdrawing=slot.fire!==undefined&&!forced&&slot.next-t>42&&!!m.seen&&!guarding
  const coverStart=forced||withdrawing||slot.order?.task==='shelter'
  if((slot.path.length||t>=slot.readyAt)&&giveSpace(w,g,slot.id,m,g.nodes[slot.path[0]],support)){
    releaseOrder(slot,m,t);slot.blocked=0
    lower(coverStart?.22:0);glance(0)
    m.pitch=approach(m.pitch,-.16,.027)
    decide(m,slot.id,t,reloading?'reload':coverStart?'cover':'search','make-room',emit)
    project(w,slot.id,m)
    return
  }
  const arrived=slot.path.length>0&&plane(m.p,g.nodes[slot.path[0]])<.065
  if(arrived)slot.node=slot.path.shift()!
  if(m.retreat&&(!coverStart&&slot.order?.task!=='cross'||t>=m.retreat.until||slot.blocked>=4||plane(m.p,m.retreat.p)<.08)){
    if(slot.blocked>=4)slot.plan=t
    delete m.retreat
  }
  // Keep the team's approach lane until it reaches the first cover.
  // Actual obstruction or a tag still takes precedence.
  const approachLane=slot.path.length&&!slot.throws&&slot.tag===undefined
  const mark=clue(m)
  maintain(w,slot,m,mark??slot.order?.mark,guarding,forced)
  if(m.reason==='make-room')slot.plan=t
  // Taking turns prevents a simultaneous graph search spike. Do not
  // discard a good route each time an opponent steps behind a pillar.
  const turn=b.slots.length!==6||(t-b.start+i)%5===0
  // Don't order a stationary observer away from a clear opening just
  // before their first release. A failed physical launch, incoming threat
  // or a lost sighting immediately hands control back to the planner.
  const readyLane=slot.target&&m.seen?.id===slot.target&&t-m.seen.tick<=10&&!forced&&!withdrawing&&
    !slot.path.length&&!slot.blocked&&t>=slot.readyAt&&slot.next-t<=46&&
    t-slot.next<38&&plane(m.p,m.seen.at)>=1.64&&plane(m.p,m.seen.at)<=8.3
  const replan=slot.blocked>=14||turn&&!readyLane&&!m.retreat&&!slot.order&&
    (!approachLane||m.reason==='make-room')&&t>=slot.plan
  const hearing=m.heard&&t-m.heard.tick<40&&m.seen&&plane(m.heard.at,m.p)<10
  const under=!!hearing&&!guarding&&t-m.since>68&&slot.next-t>57
  if(replan)plan(w,b,g,slot,m,i,forced||withdrawing||under,guarding)
  const order=slot.order
  const cover=forced||order?.task==='shelter'||!order&&withdrawing
  const waypoint=g.nodes[slot.path[0]]
  // While aimed, refresh only what is visible now. Losing sight leaves
  // the last sample in memory, never the opponent's live coordinates.
  if(slot.target&&m.seen?.tick!==t&&(m.intent==='play'||!cover&&slot.next-t<46)){
    if(inSight(w,slot.id,m,slot.target))m.seen={id:slot.target,at:[...w.position(slot.target)],tick:t}
    else{delete slot.target;if(!order)slot.plan=t+17}
  }
  const after=clue(m)??order?.mark
  // Keep the chosen side through a short step, even if a different
  // opponent comes into view. It never advances the graph cursor.
  if(!order&&!waypoint&&!m.retreat&&cover&&after&&(replan||arrived)){
    const at=(!replan&&nearbyCover(w,slot.id,g.nodes[slot.node],after,m.p,g))||
      (withdrawing&&sidestep(w,g,slot.id,m,after))
    if(at&&(!support||Math.abs(playerLine(w,slot.id,m)?.(at)??Infinity)>laneMargin))
      m.retreat={p:at,until:t+HZ}
  }
  const dest=waypoint??m.retreat?.p
  const confirmed=m.seen&&m.seen.id===slot.target&&t-m.seen.tick<=10
  const gap=after?plane(m.p,after):Infinity
  const focus=confirmed&&!cover&&gap>=1.64&&gap<=13
  // A short opening can interrupt the approach, but no aim through
  // walls, no firing on the move and no charge at a hidden target.
  // An intermediate station can be a better place to plant than the
  // distant endpoint. Once braking starts, complete it instead of toggling
  // between running and aiming either side of the waypoint.
  const openPost=focus&&slot.next-t<46&&gap<=(e.grip?.handling?.stance==='long'?11:7)&&
    (arrived||m.intent==='play'||plane(m.p,g.nodes[slot.node])<.44&&t-(order?.start??t)>42)
  const committed=!!dest&&order&&order.arrived===undefined&&order.task!=='watch'&&
    !openPost&&(t-order.start<56||gap>3.1)
  const wantAim=focus&&!committed&&(!dest||openPost||slot.next-t<46&&
    (!approachLane||gap<8.3||slot.path.length===1))
  const speed=Math.hypot(m.v[0],m.v[2])
  const settled=!cover&&!committed&&!confirmed&&m.seen&&t-m.seen.tick<=18&&slot.next-t<46&&speed<.16
  const moving=dest&&!wantAim&&!settled
  const braking=!moving&&speed>.05
  const aimNow=wantAim&&!braking
  if(reloading)decide(m,slot.id,t,'reload','spent',emit)
  else if(cover)decide(m,slot.id,t,'cover',withdrawing?'break-sight':'rejoin',emit)
  else if(aimNow)decide(m,slot.id,t,'play','sight',emit,slot.target)
  else if(order?.task==='cross'&&moving)decide(m,slot.id,t,'support','shift',emit)
  else if(after&&after===order?.mark)decide(m,slot.id,t,'search','check-lane',emit)
  else if(after){
    const seen=after===m.seen?.at
    decide(m,slot.id,t,'search',seen?'last-seen':'sound',emit,seen?m.seen?.id:undefined,seen?undefined:m.heard?.cause)
  }
  else decide(m,slot.id,t,'support','patrol',emit)
  // Lower only at a verified shadow. A hurry across open ground should
  // read as a sprint, not a series of half squats.
  lower(order?.task==='shelter'&&order.arrived!==undefined?.93:reloading&&!moving?.38:0)
  if(aimNow){
    m.v=zero()
    aim(w,b,slot,m,i,e,emit)
  }else{
    m.pitch=approach(m.pitch,reloading?-.26:cover?-.21:moving?-.13:-.05,.027)
    if(moving){
      // Keep the sampled opponent in view across a short lateral step
      // or withdrawal. The feet follow the route, not the gaze. Once
      // contact fades, resume a forward run toward the next station.
      const hold=m.seen&&t-m.seen.tick<HZ&&gap<13&&!reloading?m.seen.at:undefined
      const long=e.grip?.handling?.stance==='long',next=g.nodes[slot.path[1]]
      const away=cover||order?.task==='cross'
      const run=away?(long?3.54:3.74):long?3.11:3.48
      const pace=approachLane?(long?2.42:2.92):hold&&(!away||!order&&cover)?(cover?2.4:long?2.08:2.32):run
      const moved=runLeg(w,slot.id,m,dest,pace,next,hold)
      slot.blocked=moved?0:slot.blocked+1
    }else if(braking){
      runLeg(w,slot.id,m,undefined,0,undefined,after)
    }else{
      m.v=zero()
      const target=after??g.nodes[g.spawns[slot.team==='jade'?2:0]]
      face(m,target,3.45)
    }
  }
  const scan=Math.sin((t-b.start)/58+i*2.56)
  glance(after?wave(look(m.p,after)-m.yaw):scan*(moving?.31:.65))
  project(w,slot.id,m)
}
export function registerContact(w:World,b:SoftMatch,id:string,target:string,speed:number,emit:Emit){
  const shot=b.shots[id],t=w.state.tick
  if(!shot||speed<1.85||t-shot.at>HZ*1.54)return
  const slot=b.slots.find(r=>r.id===target)
  if(!slot)return
  delete b.shots[id]
  const owner=b.slots.find(r=>r.id===shot.by)!
  if(owner.team===slot.team||t<slot.invulnerable||t>=b.end)return
  const game=w.challenge!.scrimmage!
  if(b.score.some(v=>v>=game.points))return
  delete slot.order
  slot.tag=t;slot.invulnerable=t+Math.round(2.85*HZ)
  slot.plan=t+76;slot.next=Math.max(slot.next,slot.invulnerable)
  owner.tags++;b.score[lane(owner.team)]++
  const event=emit('scrimmage.tagged',owner.id,target,
    {round:id,team:owner.team,jade:b.score[0],amber:b.score[1],at:w.physics.p(id),index:shot.index},shot.cause)
  b.marker={at:t,out:owner.id==='player',target}
  if(w.state.challenge)w.state.challenge.count=b.score[0]
  return event.id
}
export function done(w:World,game:MatchDefinition,b:SoftMatch){
  const t=w.state.tick
  if(t>=b.end||b.score.some(n=>n>=game.scrimmage.points))return 'completed'
  const distance=dist(w.actor.p,game.scrimmage.nodes[game.scrimmage.spawns[0]])
  if(distance>28){
    b.away??=t
    if(t-b.away>HZ*1.3)return 'cancelled'
  }else delete b.away
}
export function finish(w:World,b:SoftMatch,reason:string,emit:Emit,cause?:number){
  const s=w.state.social!,t=w.state.tick,[jade,amber]=b.score
  const result:Tally={id:b.id,at:t,score:[jade,amber],seconds:Math.round((t-b.start)/HZ),reason,
    tags:b.slots[0].tags,winner:jade===amber?'draw':jade>amber?'jade':'amber'}
  const r=b.relief,chapter=promise(w,s,b.id)
  const end=emit('scrimmage.finished',b.id,'player',
    {jade,amber,reason,winner:result.winner,seconds:result.seconds,...change(r)},cause??b.cause)
  if(chapter&&chapter.finished!<=b.start){
    result.cause=end.id
    w.society.stories.dirty=true
  }
  if(r){
    result.relief=r
    borrow(s,r.in,r.out)
    const host=s.people[r.in]
    delete host.jump
    host.homeward=end.id
    project(w,r.in,host)
  }
  if(reason==='completed')s.thanks[b.id]=t
  s.result=result
  for(const slot of b.slots)if(slot.role==='bot')delete s.people[slot.id].retreat
  delete s.match
}
