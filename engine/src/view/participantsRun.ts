// SPDX-License-Identifier: MIT
import {clamp,wave} from '../kernel/math'
import {ease} from '../systems/returnBallPath'
import type {Participant} from './participants'

/** Outside a sighted shot the body is free to follow the actual stride.
 * Keep the observer's heading in the simulation frame. A short withdrawal
 * stays backwards while a cut to either side opens the pelvis into the run. */
export function runHeading(row:Participant,speed:number,current:number,dt:number,reset:boolean,aim:number){
  const ready=aim===1&&((row.focus??1)===1||(row.fire??10)<.05)
  let want=row.yaw
  if(!ready&&speed>.45){
    const c=Math.cos(row.yaw),s=Math.sin(row.yaw)
    const side=(row.velocity[0]*c-row.velocity[2]*s)/speed
    const forward=(-row.velocity[0]*s-row.velocity[2]*c)/speed
    const retreat=ease((-forward-.08)/.43)
    want-=.98*side*ease((speed-.45)/1.8)*(1-2*retreat)
  }
  if((row.fire??10)<=dt)return row.yaw
  if(reset)return wave(want)
  const change=wave(want-current)
  const speedLimit=(ready?6.12:4.45)*dt
  const amount=ready?1:1-Math.exp(-dt*13)
  return wave(current+clamp(change*amount,-speedLimit,speedLimit))
}

export function fieldAim(row:Participant,speed:number){
  if(!row.toy)return 0
  if((row.fire??10)<.18)return 1
  const focus=row.focus??1
  if(focus===1)return 1
  return focus*(1-.93*ease((speed-.28)/1.57))
}
