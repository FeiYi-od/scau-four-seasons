// SPDX-License-Identifier: MIT
import {clamp} from '../kernel/math'

/** A thumb can use both full pedals and full lock. Map the rim of a
 * circular stick to the four edges of a square. A small excursion still
 * gives a small input even on a diagonal, and centre jitter stays silent.
 * Keyboard and scripted move commands use independent axes already. */
export function drivingStick(x:number,y:number){
  const corner=Math.max(Math.abs(x),Math.abs(y))
  const radius=Math.min(1,Math.hypot(x,y))
  const axis=(value:number,centre:number)=>{
    if(Math.abs(value)<=centre||!corner)return 0
    const gain=radius/corner
    return Math.sign(value)*clamp((Math.abs(value)-centre)*gain/(1-centre*gain))
  }
  const a=axis(x,.075),b=axis(y,.07)
  const right=a*(1+.58*radius*(1-Math.abs(a)))
  const forward=b
  return {right,forward}
}
