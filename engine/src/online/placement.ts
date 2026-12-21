// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {dist,right,forward,vadd} from '../kernel/math'
import type {RoomActor} from './types'

// One check on a local join or explicit travel only. A remote pose may
// disqualify an occupied spot but can never supply a teleport destination.
export function roomLanding(w:World,at:{p:Vec;yaw:number},slot:number,peers:RoomActor[],me:string){
  if(slot<1)return
  const phys=w.physics
  phys.ensure(at.p)
  const offsets=[[1.04,.14],[-1.04,.14],[.52,-1.02],[-.52,-1.02],[0,-2],[1.72,-.72],[-1.72,-.72],[.82,1.05],[-.82,1.05]]
  const side=right(at.yaw),front=forward(at.yaw)
  for(let i=0;i<offsets.length;i++){
    const [x,z]=offsets[(i+slot-1)%offsets.length]
    const candidate:Vec=vadd(vadd(at.p,side,x),front,z)
    const foot=phys.support(candidate,.18,.24)
    if(!foot)continue
    candidate[1]=foot.y+.016
    if(peers.some(p=>p.id!==me&&dist(candidate,p.p)<.81))continue
    if(phys.canStand(candidate,w.actor.held??undefined))return candidate
  }
}
