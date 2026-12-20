// SPDX-License-Identifier: MIT
import {residentPoint} from './stature'
import type {Vec} from '../../content/schema'
import {clamp,look,plane,right,vadd,wave} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {atHeight} from './motion'
import type {MatchDefinition,Person,PlayerSlot,PlayOrder,SoftMatch} from './state'

type Ground=MatchDefinition['scrimmage']
type Task=PlayOrder['task']

// Markings and waypoints do not confer protection. Require a fixed obstacle
// between the last known bearing and both shoulders at the low stance.
// A passer-by, a partner and a ball crossing in front never count as cover.
export function shield(w:World,feet:Vec,mark:Vec,id:string){
  const eye=atHeight(mark,1.32),chest=residentPoint(w,id,feet,1.08)
  const blocked=(at:Vec)=>!!w.physics.cast(at,eye,.022,[],true)
  if(!blocked(chest))return false
  const side=right(look(feet,mark))
  return blocked(vadd(chest,side,.128))&&blocked(vadd(chest,side,-.128))
}

// A partner can indicate a place, never grant line of sight, target identity
// or tracking. Only share through a short, unobstructed, same-side exchange.
export function report(w:World,b:SoftMatch,slot:PlayerSlot,m:Person){
  const t=w.state.tick
  let fresh=t-95,mark:Vec|undefined
  for(const other of b.slots){
    if(other===slot||other.role!=='bot'||other.team!==slot.team||other.invulnerable>t)continue
    const peer=w.state.social!.people[other.id],seen=peer.seen
    if(!seen||seen.tick<=fresh||plane(m.p,peer.p)>7.3)continue
    if(w.physics.cast(residentPoint(w,slot.id,m.p),residentPoint(w,other.id,peer.p),.022,[],true))continue
    fresh=seen.tick;mark=seen.at
  }
  return mark
}

// Only one teammate at a time volunteers to stay up in the same lane.
// Others can cross towards an unclaimed edge, even at equal distances.
export function role(w:World,b:SoftMatch,slot:PlayerSlot,mark:Vec|undefined,guarding:boolean,long:boolean):Task{
  if(!mark)return 'check'
  const t=w.state.tick,people=w.state.social!.people
  const live=slot.target!==undefined
  let cover=false,cross=false
  for(const peer of b.slots){
    if(peer===slot||peer.team!==slot.team||peer.invulnerable>t||peer.reload!==undefined)continue
    if(peer.role==='player'){
      const a=w.actor
      const sight=a.device?.kind==='blaster'&&a.device.lift>.7&&Math.abs(wave(a.yaw-look(a.p,mark)))<.64
      cover||=!!sight&&!a.device?.feed&&plane(a.p,people[slot.id].p)<8&&
        !w.physics.cast(atHeight(a.p),residentPoint(w,slot.id,people[slot.id].p),.025,[],true)
    }else{
      const friend=people[peer.id]
      if(plane(friend.p,people[slot.id].p)>12)continue
      cover||=!!peer.target&&(friend.intent==='play'||peer.order?.task==='watch')
      cross||=peer.order?.task==='cross'&&peer.order.arrived===undefined
    }
  }
  if(!live)return cover&&!cross?'cross':'check'
  return guarding||cross||(!cover&&long)?'watch':'cross'
}

export function commit(w:World,g:Ground,slot:PlayerSlot,m:Person,task:Task,mark:Vec|undefined){
  const start=w.state.tick
  let length=0,point=m.p
  for(const i of slot.path){length+=plane(point,g.nodes[i]);point=g.nodes[i]}
  if(m.retreat)length+=plane(point,m.retreat.p)
  // Do not drop a leg before a runner could physically arrive. A collision,
  // change of actual threat, or a lost partner can still interrupt it.
  const budget=Math.ceil(HZ*clamp(.58+length/(task==='watch'?1.68:2.31)+slot.path.length*.086,.8,3.86))
  slot.order={task,start,until:start+budget,...mark&&{mark:[...mark] as Vec}}
  slot.plan=start+Math.min(235,budget)
}

export function releaseOrder(slot:PlayerSlot,m:Person,t:number){
  delete slot.order
  delete m.retreat
  slot.plan=t
}

// Expire a bad shadow, wait in a real one, and allow one completed look
// before choosing another post. No per-frame random draws or global clock.
export function maintain(w:World,slot:PlayerSlot,m:Person,mark:Vec|undefined,guarding:boolean,forced:boolean){
  const order=slot.order,t=w.state.tick
  if(!order)return
  const hiding=order.task==='shelter'
  if(t>=order.until||slot.blocked>=12||hiding&&guarding&&!forced||forced&&!hiding){
    releaseOrder(slot,m,t)
    return
  }
  const age=t-order.start
  if(hiding&&mark&&order.mark&&age>26&&age%11===0&&plane(order.mark,mark)>1&&
    Math.abs(wave(look(m.p,mark)-look(m.p,order.mark)))>.55){
    // A fresh sighting round the other side invalidates the old post.
    if(order.arrived!==undefined&&!shield(w,m.p,mark,slot.id)){releaseOrder(slot,m,t);return}
  }
  if(slot.path.length||m.retreat||order.arrived!==undefined)return
  if(Math.hypot(m.v[0],m.v[2])>.34)return
  if(hiding&&(!mark||!shield(w,m.p,mark,slot.id))){
    // A blocked route is not a successful retreat. Try a physical
    // alternative at the next planning turn, without crouching in place.
    releaseOrder(slot,m,t)
    return
  }
  order.arrived=t
  const pause=hiding?51+(slot.throws*13+slot.node)%32:order.task==='watch'?111:66
  order.until=Math.min(order.start+5*HZ,t+pause)
  slot.plan=order.until
}
