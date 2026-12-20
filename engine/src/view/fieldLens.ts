// SPDX-License-Identifier: MIT
import {clamp} from '../kernel/math'

/** Camera-space metres. Follow the pass without turning the world under
 * the player's direction keys. A ball kicked into the near touchline
 * needs more room than one rolling away. Reserve the bottom left for the
 * radar. Limit anticipation so a reflection off a post cannot whip-pan. */
export function fieldLens(x:number,z:number,vx:number,vz:number,aspect:number,zoom:number){
  const room=clamp((zoom-2)/2.4)
  const lead=clamp((Math.hypot(x,z)-.9)/3.65)
  const side=x+clamp(vx*.137,-1.87,1.87)*lead
  const forward=z+clamp(vz*.129,-1.55,1.55)*lead
  const narrow=clamp((1.17-aspect)/.76)
  const offset=clamp(side*.515,-9.12,9.12)
  const depth=clamp(forward*(forward<0?.59:.37),-8.42,5.1)
  const span=Math.abs(side),back=Math.max(0,-forward)
  const transverse=span*(.54+.91*narrow)
  const pull=clamp(Math.max(transverse+back*.32,back*1.04,forward*.29)-1.55,0,9.2+6.9*narrow)
  return {side:offset*room,depth:depth*room,pull:pull*room}
}
