// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'

export const pickupAt=.26,releaseAt=.82
export function ease(t:number){const x=clamp(t);return x*x*(3-2*x)}
export const rising=(t:number)=>ease((t-pickupAt)/.346)
export const serving=(t:number)=>ease((t-.649)/.19)

/** The authoritative ball is held only in [pickupAt,releaseAt). A throw
 * releases before the hands stop. Keep the same end point for callers
 * whose fixed step goes a fraction of a tick beyond the release. */
export function returnBallPoint(t:number,scale=1):Vec{
  const lift=rising(t),push=serving(Math.min(t,releaseAt))/serving(releaseAt)
  // A different reach must not scale the radius of a ball on the floor.
  const y=(.122+1.082*lift+.116*push)*(1+(scale-1)*lift)
  return [0,y,-.46+.084*lift-.101*Math.sin(Math.PI*lift)-.319*push]
}
