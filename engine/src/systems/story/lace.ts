// SPDX-License-Identifier: MIT
import {clamp} from '../../kernel/math'

export const laceDuration=2.8
export type Lace=Readonly<{depth:number;time?:number}>
const smooth=(a:number,b:number,x:number)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
/** Seconds from the start of a single tie. The caller owns the clock. */
export function laceAt(time:number):Lace|undefined{
  if(!(time>0&&time<laceDuration))return
  return {depth:smooth(0,.84,time)*(1-smooth(2,laceDuration,time)),time}
}
