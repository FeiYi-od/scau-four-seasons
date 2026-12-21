// SPDX-License-Identifier: MIT
// Campus-specific physical evidence lives here. The event filter, text,
// counters and artwork are authored in content/packs/campus.footprints.json.
import {parkedInBay} from './arenaGarage'
import type {Milestone} from '../systems/milestones'
import type {Entity,MilestoneSpec} from '../content/schema'
import {matches,type Fact} from '../kernel/events'
import type {World} from '../kernel/world'

const bike=(e?:Entity)=>!!e?.ride&&!e.ride.cart&&!e.ride.deck&&!e.ride.cabin&&!e.ride.pedals
const onFoot=(w:World)=>!w.actor.riding&&!w.actor.seated&&!w.actor.transition
type Check={event:string;test:(e:Fact,w:World)=>boolean}
const proof:Record<string,Check>={
  inbound:{event:'zone.entered',test:(e,w)=>{
    const id=w.actor.riding
    if(!id||e.cause||w.actor.transition||w.defs.get(id)?.ride?.cart)return false
    const v=w.state.vehicles[id]
    return !!v&&Math.cos(v.yaw)*v.speed<0
  }},
  parked:{event:'vehicle.parked',test:(e,w)=>{
    const vehicle=w.state.vehicles[e.subject]
    if(w.movementOrigin!=='player'||!vehicle||vehicle.odometer<2||!w.defs.get(e.subject)?.ride?.cabin||!e.cause)return false
    const leave=w.events.trace(e.cause,1).path[0]
    return leave?.type==='vehicle.dismounted'&&leave.target===e.subject&&leave.data?.speed===0&&
      !!parkedInBay(w.position(e.subject),vehicle.yaw,false)
  }},
  walk:{event:'zone.entered',test:(e,w)=>!e.cause&&onFoot(w)&&w.actor.grounded},
  basket:{event:'ring.scored',test:(e,w)=>{
    if(!e.cause||!e.target?.startsWith('arena.hoop.')||!w.defs.get(e.subject)?.tags?.includes('basketball'))return false
    const shot=w.events.trace(e.cause,1).path[0]
    return shot?.type==='grip.thrown'&&shot.subject===e.subject
  }},
  singles:{event:'badminton.finished',test:e=>!!e.target?.startsWith('sport.bird.')},
  bike:{event:'vehicle.mounted',test:(e,w)=>!!e.target&&bike(w.defs.get(e.target))},
  passenger:{event:'shuttle.arrived',test:(e,w)=>w.actor.seated?.host===e.subject},
  westLake:{event:'water.entered',test:(e,w)=>{
    // Both rider and vehicle splash. Ignore empty bikes and dismounts.
    const id=w.actor.riding
    return !!id&&bike(w.defs.get(id))&&!w.actor.transition&&w.actor.water?.id===e.target&&!e.cause
  }},
  homeWin:{event:'football.finished',test:e=>typeof e.data?.home==='number'&&typeof e.data.away==='number'&&e.data.home>e.data.away}
}

export const supportsProof=(m:MilestoneSpec)=>!!m.proof&&Object.hasOwn(proof,m.proof)&&proof[m.proof].event===m.on.type

/** Bind once at map load. A missing check never downgrades into a free award. */
export function bindMilestones(rows:readonly MilestoneSpec[]=[]):Milestone[]{
  return rows.map(({on,proof:key,...meta})=>{
    const check=key?Object.hasOwn(proof,key)&&proof[key]:undefined
    if(key&&(!check||check.event!==on.type))throw Error('Invalid milestone proof '+key)
    return {...meta,event:on.type,accepts:(e,w)=>matches(e,on)&&(!check||check.test(e,w))}
  })
}
