// SPDX-License-Identifier: MIT
import {DT,type Motion,type Vehicle} from '../kernel/protocol'
import {clamp} from '../kernel/math'

/** Roll relative to a steady turn (left positive), rad/s, and time spent
 * beyond the rider's recoverable arc. All three are fixed-step save state. */
export type Weave={angle:number;rate:number;outside:number}

const frequency=4.8,limit=.21
export const balanceWindow=1.25
export const amplitude=(w:Weave)=>Math.hypot(w.angle,w.rate/frequency)
export const intensity=(w:Weave)=>clamp(amplitude(w)/.18)

// Reserve part of a large input for moving the front contact patch under
// the rider. A brief keyboard correction should not send them across a lane.
export function steeringShare(w:Weave){
  return 1-.82*clamp(amplitude(w)/.085)
}

type BalanceFrame=Pick<Vehicle,'speed'|'steer'|'roll'|'side'>&{axles?:Vehicle['axles']|{air:number}}
export function rebalance(w:Weave|undefined,shock:number,v:BalanceFrame,m:Pick<Motion,'right'|'forward'|'brake'>,dt=DT){
  const speed=Math.abs(v.speed)
  if(speed<=2||!w&&!shock)return
  let {angle,rate,outside}=w??{angle:0,rate:0,outside:0}
  const air=v.axles?.air??0
  const grip=air&1?0:1
  const turn=m.right*grip
  // Only loaded bumps feed the oscillation. Add travel to the current
  // swing without teleporting the chassis, even at a change of direction.
  if(shock){
    const arc=Math.min(limit,Math.hypot(angle,rate/frequency)+.115*shock)
    const side=Math.sign(rate||angle||v.roll||v.steer||v.side||1)
    rate=side*frequency*Math.sqrt(Math.max(0,arc*arc-angle*angle))
  }
  // Turn into the lean to catch the rider. Steering against the lean can
  // amplify the next swing. Braking needs contact, and lower speeds also
  // help when coasting. Coefficients tune playability, not accident odds.
  const catchLean=-turn*clamp(angle/.038,-1,1)
  const brake=air!==3&&(m.brake||m.forward*v.speed<0)
  // The rider can absorb a small swing, but has little reserve when
  // the next loaded tyre rises before the previous swing has settled.
  // Use both roll and rate so a fast centre crossing is not a recovery.
  const demand=clamp((Math.hypot(angle,rate/frequency)-.16)/.02)
  const damping=1.14-1.04*demand+clamp((6-speed)/3)*4+(brake?7:0)+
    (air!==3&&!m.forward?1.5:0)+catchLean*(catchLean>0?6:4.8)
  const torque=turn*1.25*clamp(Math.abs(angle)/.06)
  rate+=(torque-frequency*frequency*angle-damping*rate)*dt
  angle+=rate*dt
  const arc=Math.hypot(angle,rate/frequency)
  if(arc<.003&&!shock)return
  if(arc>limit){angle*=limit/arc;rate*=limit/arc}
  // Count whole swings rather than resetting a timer every time the
  // frame passes upright. A catch can still save a late outward swing.
  const unstable=arc>.168&&speed>4&&!brake
  const recovery=unstable?clamp(catchLean/.3):1
  outside=clamp(outside+dt*(1-4*recovery),0,balanceWindow)
  return {angle,rate,outside}
}

export function losingBalance(w:Weave,roll:number){
  return w.outside>=balanceWindow&&Math.abs(roll)>.145&&roll*w.rate>0&&roll*w.angle>0
}
