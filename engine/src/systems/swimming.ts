// SPDX-License-Identifier: MIT
import {HZ,type Actor} from '../kernel/protocol'
import {clamp} from '../kernel/math'

/** A single cycle for the skeleton and the simulation. At .12 the
 * hands start spreading, .244–.584 is the pull; the legs push at .48.
 * Retain the absolute phase across saves, variable frame rates and turns. */
export const swimCycles=(seconds:number)=>seconds*.813
export function strokeAt(a:Actor,tick:number){
  const water=a.water
  if(!water?.swimming||a.riding||a.seated||a.transition)return
  const m=a.motion,vertical=m.vertical??0
  const effort=Math.hypot(m.forward,m.right,vertical)
  const speed=Math.hypot(a.v[0],a.v[2],vertical?a.v[1]:0)
  if(effort<.075||speed<.17)return
  const mode=water.submerged?'dive':a.held?'kick':m.forward>.16?'pull':'scull'
  // Always admit at most one fact per cycle, including a grip or
  // direction change between the pull and the kick.
  const phase=(t:number)=>Math.floor(swimCycles(t/HZ)-.303)
  const cycle=phase(tick)
  if(cycle===phase(tick-1))return
  return {mode,cycle,depth:water.depth,speed,power:clamp(Math.sqrt(speed/1.76)*clamp(effort,.28,1),.12,1.21)}
}
