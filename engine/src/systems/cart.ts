// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import {DT,G,type CartSeat,type Motion,type Vehicle} from '../kernel/protocol'
import {approach,clamp,vadd} from '../kernel/math'
import {personMass,type Physics} from '../kernel/physics'
import {pilotLocal} from './cabin'
import {toVehicle} from './riding'

type Spec=NonNullable<Entity['ride']>
export function sittingInCart():CartSeat{
  return {phase:0,side:-1,power:0,drag:0,brake:0}
}
export const cartCoastLimit=12
/** The foot slides back by 25 cm in the cart frame. Advance that
 * part by road travel so the shoe can actually stay on the pavement. */
const start=.22,end=.50
export function shoe(s:Spec,v:Vehicle,foot:Vec,side:number,phase:number){
  const stride=clamp((phase-start)/(end-start))
  const z=pilotLocal(s,true)[2]-.591+.25*(v.cartSeat?.reverse?1-stride:stride)
  return vadd(foot,toVehicle([side*.137,0,z],v.yaw,v.pitch,v.roll))
}
function purchase(p:Physics,s:Spec,v:Vehicle,foot:Vec,side:number,phase:number){
  const at=shoe(s,v,foot,side,phase),surface=p.support(at,.12,.105)
  return !!surface&&Math.abs(surface.y-at[1])<.092
}

/** Foot-propelled riding. Steering is a drag on one side, so it costs
 * speed and cannot spin a stopped or airborne cart in place. The seat
 * raises the loaded centre of mass. Keep side force below wheel lift. */
export function scoot(p:Physics,e:Entity,v:Vehicle,foot:Vec,m:Motion,wet:number,immersion:number){
  const seat=v.cartSeat!,s=e.ride!,mass=personMass+(e.body?.mass??14)
  const speed=v.speed,u=Math.abs(speed),air=v.axles?.air===3
  const ground=(side:number,phase=.39)=>!air&&purchase(p,s,v,foot,side,phase)
  // Pulling back in motion is a foot brake. A separate backward press
  // at rest can paddle away from a wall when the exit is obstructed.
  // The wall may stop the wheels in the middle of a forward stroke.
  // A fresh backward press at rest retracts that foot. Otherwise the
  // remaining stroke would consume the press as a brake indefinitely.
  if(u<.12&&!air&&!seat.brake&&!m.brake&&m.forward<0&&!seat.reverse)seat.phase=seat.power=0
  if(!seat.phase){
    if(m.forward>=0||m.brake)delete seat.reverse
    else if(u<.12&&!seat.brake&&!air)seat.reverse=true
  }
  const reverse=!!seat.reverse
  const brake=m.brake?1:reverse?clamp(m.forward):clamp(-m.forward)
  const drive=brake?0:clamp(reverse?-m.forward:m.forward)
  const grip=1-clamp(wet)*.26
  const left=ground(-1),right=ground(1)
  const toe=brake?0:m.right>0&&right||m.right<0&&left?m.right:0
  seat.drag=air?0:approach(seat.drag,toe,DT*6)
  seat.brake=air?0:approach(seat.brake,brake,DT*8)
  if(air)seat.phase=seat.power=0
  if(!seat.phase&&drive&&!air){
    seat.side=toe?toe>0?-1:1:seat.side===1?-1:1
    if(ground(seat.side,0))seat.power=drive
  }
  let thrust=0
  if(seat.power){
    const phase=seat.phase
    if(phase<start)seat.phase=Math.min(start,phase+DT*start/.096)
    else if(phase<end){
      const stroke=clamp((phase-start)/(end-start))
      const purchaseTime=.25/Math.max(1.12,u)
      if(ground(seat.side,phase)&&drive&&seat.side*seat.drag<.26){
        const force=(reverse?-198:m.sprint?375:263)*Math.min(drive,seat.power)
        const taper=clamp(((reverse?1.38:s.maxSpeed)-u)/.84)
        thrust=force*(.58+.68*Math.sin(Math.PI*stroke))*taper*grip/mass
      }
      seat.phase=Math.min(end,phase+DT*(end-start)/purchaseTime)
    }else seat.phase=phase+DT*(1-end)/(m.sprint?.155:.221)
    if(seat.phase>=1)seat.phase=seat.power=0
  }
  const drag=seat.drag>0?right?seat.drag:0:left?seat.drag:0
  const stopping=seat.brake*(Number(left)+Number(right))*.5
  const grade=air?0:-G*Math.sin(v.pitch)
  const roll=air?0:.284+.023*u*u
  const loss=roll+(stopping*5.22+Math.abs(drag)*.69)*grip+clamp(immersion/.47)*u*1.5
  const next=clamp(approach(speed+(grade+thrust)*DT,0,loss*DT),-cartCoastLimit,cartCoastLimit)
  const com=(personMass*(s.basket!.floor[1]+.28)+(mass-personMass)*.46)/mass
  const lateralLimit=G*s.cart!.track*.45/com
  const limit=Math.min(.585,Math.atan(lateralLimit*s.wheelbase/Math.max(1,next*next)))
  const steer=approach(v.steer,-drag*limit*grip,DT*3.7)
  const curve=air?0:Math.tan((v.steer+steer)*.5)/s.wheelbase
  return {speed:next,steer,steerRate:(steer-v.steer)/DT,change:next*curve*DT,roll:v.roll,
    lateral:next*next*curve,frontRatio:1/Math.cos(steer)}
}
