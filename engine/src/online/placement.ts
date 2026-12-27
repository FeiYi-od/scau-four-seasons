// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {dist,right,forward,vadd} from '../kernel/math'
import type {RoomActor} from './types'

/** A visit clears routes, activities and the last return point. Only
 * separate idle newcomers at the default spawn on their first room frame. */
export function canSeparateOnJoin(w:World){
  const a=w.actor,s=w.state,q=s.social
  if(!a.grounded||w.movement?.handsBusy?.()||a.held||a.seated||a.riding||a.transition||a.tether||a.flight||a.loading||a.righting||
    a.returnPoint||a.destination||s.mission||s.challenge||s.badminton||s.football||s.training||
    q?.match||q?.intro||q?.reply||q?.coaching||q?.errands?.exchange)return false
  return dist(a.p,w.defs.get(w.def.spawn)!.p)<.68&&Math.hypot(...a.v)<.35
}

// One check on a local join or explicit travel only. A remote pose may
// disqualify an occupied spot but can never supply a teleport destination.
export function roomLanding(w:World,at:{p:Vec;yaw:number},slot:number,peers:RoomActor[],me:string){
  if(slot<1)return
  const phys=w.physics
  phys.ensure(at.p)
  const offsets=[[1.04,.14],[-1.04,.14],[.52,-1.02],[-.52,-1.02],[0,-2],[1.72,-.72],[-1.72,-.72],[.82,1.05],[-.82,1.05],[1.02,-1.99],[-1.02,-1.99]]
  const side=right(at.yaw),front=forward(at.yaw)
  // Count walkable spots, not raw offsets. Players travelling in the
  // same frame have not received each other's new positions yet.
  let rank=0,spare:Vec|undefined
  for(const [x,z] of offsets){
    const candidate:Vec=vadd(vadd(at.p,side,x),front,z)
    const foot=phys.support(candidate,.18,.24)
    if(!foot)continue
    candidate[1]=foot.y+.016
    if(!phys.canStand(candidate,w.actor.held??undefined))continue
    rank++
    if(peers.some(p=>p.id!==me&&dist(candidate,p.p)<.81))continue
    if(rank>=slot)return candidate
    spare??=candidate
  }
  return spare
}
