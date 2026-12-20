// SPDX-License-Identifier: MIT
import type {Quat,Vec} from '../content/schema'
import {clamp,forward,wave} from '../kernel/math'

/** The nearest upright twist to the current rigid-body orientation. Avoid a
 * half-turn through the player when picking up a long object from behind. */
export function gripTwist([x,y,z,w]:Quat,heading:number){
  const angle=y*y+w*w>1e-7?2*Math.atan2(y,w):Math.atan2(-2*x*z,1-2*z*z)
  return wave(angle-heading)
}

/** Project all three real box axes onto the horizontal grip direction.
 * During a turn the actual box may be much deeper than its intended pose. */
export function heldDepth([a,b,c]:Vec,[x,y,z,w]:Quat,[u,,v]:Vec){
  const side=(1-2*(y*y+z*z))*u+2*(x*z-y*w)*v
  const up=2*((x*y-z*w)*u+(y*z+x*w)*v)
  const ahead=2*(x*z+y*w)*u+(1-2*(x*x+y*y))*v
  return .5*(a*Math.abs(side)+b*Math.abs(up)+c*Math.abs(ahead))
}

// Limit tip speed as well as joint speed. The ends of a two-metre
// bench otherwise travel just as fast as a scooter during a quarter turn.
export const turnSpeed=([a,,c]:Vec)=>Math.min(6,4/(.5*Math.hypot(a,c)))
export const gripStiffness=490
export const gripDamping=39

/** The arm spring lags a moving target by damping / stiffness. Use the box
 * orientation it can reach during that interval for clearance. Pulling
 * straight to the final pose lets a turning end cross the body, while
 * waiting for it to finish first leaves the hands suspended in space. */
export function gripDepth(size:Vec,q:Quat,heading:number,goal:number){
  const lag=turnSpeed(size)*gripDamping/gripStiffness
  const motion=clamp(wave(goal-gripTwist(q,heading)),-lag,lag)
  return heldDepth(size,q,forward(heading-motion))
}

export const uprightDepth=([a,,c]:Vec,yaw:number)=>
  .5*(Math.abs(Math.sin(yaw))*a+Math.abs(Math.cos(yaw))*c)
