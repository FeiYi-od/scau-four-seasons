// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import {clamp,delta,mul,norm} from '../../kernel/math'

/** Positions and direction in the actor's soles frame. The two hands
 * remain associated with the same contacts, including on reversal. */
export type Righting={
  left:Vec
  right:Vec
  barSide:-1|1
  axis:Vec
  stem?:Vec
  contact:number
  progress:number
}

/** The rider stands on the low side, facing the bike. When it fell to
 * the right, the front wheel is on the rider's right. On the left it is
 * mirrored. Grip centres include steering. Seat coordinates refer to the
 * top of the saddle, so move the supporting hand to its near edge. */
export function rightingPose(bar:Vec,saddle:Vec,axis:Vec,barSide:-1|1,contact:number,progress:number,farGrip?:Vec):Righting{
  const n=norm(axis)||1
  const front:Vec=[axis[0]/n,axis[1]/n,axis[2]/n]
  const t=clamp(progress)
  const side=.066*barSide
  const rim:Vec=[saddle[0]-side*front[2],saddle[1]+.034*(1-t),saddle[2]+side*front[0]]
  const across=farGrip&&delta(farGrip,bar)
  const stem=across&&norm(across)>.05?mul(across,1/norm(across)):undefined
  return {left:barSide<0?bar:rim,right:barSide>0?bar:rim,barSide,axis:front,contact:clamp(contact),progress:t,stem}
}
