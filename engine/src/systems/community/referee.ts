// SPDX-License-Identifier: MIT
import {heightRatio,stature} from './stature'
import {approach,clamp,look,plane,wave,zero} from '../../kernel/math'
import {DT,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {crouchDepth} from '../stance'
import {decide,lowered,notices} from './motion'
import type {Emit,MatchDefinition,Person,SoftMatch,Team} from './state'

const reaction=14
const duration=Math.round(1.31*HZ)

/** A single, short signal per adjudication. A fast exchange can
 * change the score while his hand is still up. Finish the current arc
 * before answering the latest point. Only existing save clocks are used. */
export function referee(w:World,g:MatchDefinition['scrimmage'],b:SoftMatch,m:Person,emit:Emit){
  const id=b.relief?.out??g.host
  const t=w.state.tick,mark=b.marker,people=w.state.social!.people
  m.v=zero()
  if(m.seen)delete m.seen
  if(m.heard&&t-m.heard.tick>HZ)delete m.heard
  const indicating=m.reason==='point-jade'||m.reason==='point-amber'
  const age=indicating&&mark&&m.wave!==undefined&&m.wave>=b.start?t-m.wave:Infinity
  const busy=age<duration
  const pending=mark&&t-mark.at>=reaction&&t-mark.at<=duration+reaction&&(m.wave??-1)<mark.at
  let team:Team|undefined
  if(busy)team=m.reason==='point-jade'?'jade':'amber'
  else if(pending)team=b.slots.find(a=>a.id===mark.target)?.team==='jade'?'amber':'jade'
  const side=team==='jade'?-1:team==='amber'?1:0
  const gaze=m.yaw+(m.headYaw??0)
  // Return to a surveyed lane when action passes behind a pillar. This
  // sweep depends on the clock, never on the position of a hidden runner.
  const centre=look(m.p,g.nodes[g.spawns[2]])
  let target=busy?gaze:centre+(side?side*.41:.43*Math.sin((t-b.start)/103))
  let best=.36,who:string|undefined
  // Once the arm rises, indicate the play he saw. Do not redirect a
  // finger in mid-air if someone ducks or another runner crosses him.
  const pointing=busy&&age>=18
  if(!pointing)for(const slot of b.slots){
    if(team&&slot.team!==team)continue
    const player=slot.id==='player',actor=people[slot.id],p=player?w.actor.p:actor.p
    const d=plane(m.p,p)
    if(d<.34)continue
    const elapsed=t-(slot.fire??-Infinity)
    const shot=elapsed>=5?clamp((83-elapsed)/78):0
    const play=!player&&actor.intent==='play'
    const drift=wave(look(m.p,p)-gaze)
    const lead=team&&mark&&(!busy||m.wave!>=mark.at)&&
      (team==='jade'?player===mark.out:slot.tags&&slot.fire!==undefined&&slot.fire<=mark.at&&mark.at-slot.fire<1.54*HZ)
    const score=(lead?5:team?2:0)+2.8*shot+(play?.8:0)+
      (player?.03:.41)+.28*clamp(1-d/12)+.18*Math.cos(drift)
    if(score<=best||!notices(w,id,m,slot.id,p,player?1.36-.43*crouchDepth(w.actor):(1.36-lowered(actor))*heightRatio(stature(w,slot.id,actor))))continue
    best=score;who=slot.id;target=look(m.p,p)
  }
  // Hearing reports a coarse, stationary location. It may prompt a
  // glance but cannot give the referee a runner's current coordinates.
  if(!team&&best<2&&m.heard&&t-m.heard.tick>=6&&t-m.heard.tick<39&&plane(m.p,m.heard.at)>.5){
    target=look(m.p,m.heard.at);who=undefined
  }
  if(team&&!busy)m.wave=t
  if(!team&&m.wave!==undefined&&m.wave>=b.start)delete m.wave
  decide(m,id,t,'watch',team?'point-'+team:'officiating',emit,who,b.cause)
  const turn=wave(target-m.yaw)
  // The eyes lead, then the shoulders settle slightly to the inside of
  // the indicating arm. The feet and capsule stay in the same place.
  const rate=team?3.65:2.03
  m.yaw=wave(m.yaw+clamp((turn-side*.44)*(team?8.3:3.32)*DT,-rate*DT,rate*DT))
  const head=clamp(wave(target-m.yaw),-.75,.75)
  m.headYaw=pointing?head:approach(m.headYaw??0,head,(team?4.46:3.23)*DT)
}
