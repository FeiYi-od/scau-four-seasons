// SPDX-License-Identifier: MIT
import {clamp} from '../kernel/math'
import type {Reach} from '../systems/reach'

/** The normal carry camera moves back as soon as the hands close. On a
 * low pickup the player is still folding forward; retreating first makes
 * the collar sweep push the camera sharply forward a few frames later.
 * Track just the horizontal approach. The fitted collar and the physical
 * sweep still have the last word on the actual eye. */
export class ReachEye{
  private previous?:number

  reset(){this.previous=undefined}

  advance(dt:number,eye:number,head:number,reach?:Reach,height=1){
    const low=reach?clamp((.66-height)/.41):0
    if(!low&&this.previous===undefined)return 0
    let ahead=eye
    if(reach&&low){
      const phase=reach.age/reach.contact
      // Lead at constant speed, decelerate into hand contact and only
      // release the minimum after that. An earlier release can make the
      // lens reverse briefly just before the arms take the weight.
      const u=clamp((phase-.46)/.28)
      const lead=Math.min(phase,.46)+.28*u*(1-.5*u)
      const t=clamp((phase-1)/.32)
      const weight=(1-t*t*(3-2*t))*low
      const target=.074+.55*head+.165*lead
      ahead+=Math.max(0,target-eye)*weight
    }
    const last=this.previous??eye
    const move=Math.max(eye,clamp(ahead,last-1.34*dt,last+1.9*dt))
    this.previous=move>eye+.0001?move:undefined
    return move-eye
  }
}
