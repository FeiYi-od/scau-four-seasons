// SPDX-License-Identifier: MIT
import {rest,type Transition,type Vehicle} from '../kernel/protocol'
import type {Physics} from '../kernel/physics'
import type {Entity,Vec} from '../content/schema'
import {chassisCenter,pilot} from './cabin'
import {departingChassis} from './chassis'
import {movedTransfer,passage,seatedSole,transferSample} from './transfer'

/** At speed an apparently free side may be occupied by the next handlebar
 * when the rider's shoe reaches it. Compare the two swept paths over the
 * existing animation, not merely their end points at the instant of E.
 * This is advisory: never operate the brakes or suppress a dismount.
 * Actual contacts and moving obstructions are still resolved every tick. */
export function departurePaths(p:Physics,e:Entity,v:Vehicle,wet:number,
  boundary:(q:Vec,yaw:number,roll:number)=>string|undefined){
  const curve:{p:Vec;yaw:number}[]=[]
  const restMotion=rest()
  return (t:Transition)=>{
    if(!v.speed)return true
    if(!curve.length){
      let from=chassisCenter(t.dock,e.ride!,v)
      const temp={...v,axles:v.axles&&{...v.axles},cartSeat:v.cartSeat&&{...v.cartSeat}}
      for(let i=0;i<t.duration;i++){
        from=departingChassis(p,e,temp,from,restMotion,wet,boundary)
        curve.push({p:pilot(from,e.ride!,temp),yaw:temp.yaw})
      }
    }
    let last=t.dock
    for(let i=0;i<curve.length;i++){
      const at=curve[i]
      const moved=movedTransfer(p,t,at.p,at.yaw,i+1)
      const next=transferSample(moved)
      const sole=seatedSole(e.ride!)*next.dock
      if(passage(p,last,next.p,e.id,sole)||!p.canStand(next.p,e.id,sole))return false
      last=next.p
    }
    return true
  }
}
