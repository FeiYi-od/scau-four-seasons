// SPDX-License-Identifier: MIT
// A stride has two support contacts. A fixed-step clock can be shared by
// headless events, the foot plant, camera motion and spatial sound.
import type {Vec} from '../content/schema'
import {DT} from '../kernel/protocol'
import {clamp,dot,forward,right} from '../kernel/math'

/** At rest both feet have returned under the hips. Give the inside foot
 * half a swing to clear the floor before its first contact. A retreat on
 * the centre line follows the committed turn, even across the yaw wrap. */
export function openingStride(movement:Vec,yaw:number,turn?:-1|1){
  const side=dot(right(yaw),movement)
  const lateral=Math.abs(side)>.14*Math.hypot(movement[0],movement[2])
  const left=lateral?side<0:turn===1&&dot(forward(yaw),movement)<0
  return left?.75:.25
}

export function cadence(speed:number,lateral:number,low=0){
  // Paired contacts per second. Calibrated against level walking and
  // jogging in the 120 Hz takes documented in docs/motion-capture.md.
  // A side shuffle covers less ground per step than forward travel.
  const walk=Math.min(speed,1.6)
  const jog=clamp((speed-1.6)/1.32),run=clamp((speed-2.92)/2.78)
  const straight=.70+.22*walk+.368*jog+.244*run
  const shuffle=1.16+.28*walk+.196*jog+.163*run
  const side=clamp(Math.abs(lateral)),rate=straight+(shuffle-straight)*side
  // A flexed leg cannot take a standing stride without straightening
  // the leading knee. Move the contact clock, including the sound events.
  return rate+low*Math.max(0,Math.min(2.08,.91+.386*speed+.259*side)-rate)
}

export function stride(phase:number,speed:number,movement:Vec,yaw:number,low=0){
  const span=Math.hypot(movement[0],movement[2])
  const side=span>.0005?dot(right(yaw),movement)/span:0
  const drive=clamp((speed-.024)/.84)
  const next=phase+cadence(speed,side,low)*drive*drive*(3-2*drive)*DT
  return {phase:next%1,foot:next>=1?'left':phase<.5&&next>=.5?'right':undefined}
}
