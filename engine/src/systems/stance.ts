// SPDX-License-Identifier: MIT
import type {Actor} from '../kernel/protocol'
import {HEIGHT,EYE,HZ} from '../kernel/protocol'
export const lowHeight=1.17,lowEye=1.04
export type Stance={phase:number;low:boolean;cause?:number;blocked?:string}
export function crouchDepth(a:Pick<Actor,'stance'>){
  const t=a.stance?.phase??0
  return t*t*(3-2*t)
}
export const actorHeight=(a:Pick<Actor,'stance'>)=>HEIGHT-(HEIGHT-lowHeight)*crouchDepth(a)
export const actorEye=(a:Pick<Actor,'stance'>)=>EYE-(EYE-lowEye)*crouchDepth(a)
/** No timer on headroom. The same intent finishes when there is clearance.
 * Check only the new section above the current head. A shoulder touching a
 * wall or a toe resting on a stair cannot veto raising the body. */
export function advanceStance(s:Stance,overhead:(height:number)=>string|null){
  const next=s.low?Math.min(1,s.phase+1/Math.round(HZ*.33)):Math.max(0,s.phase-1/Math.round(HZ*.36))
  const phase=next<1e-6?0:next>1-1e-6?1:next
  // Stand only when there is room for the whole rise. Extending to
  // within the controller skin of a beam jams lateral motion underneath.
  const hit=!s.low&&overhead(HEIGHT)
  if(hit){s.blocked=hit;return}
  delete s.blocked;s.phase=phase
}
