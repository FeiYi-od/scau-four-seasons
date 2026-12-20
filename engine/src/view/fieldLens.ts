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
  const span=Math.abs(side),back=Math.max(0,-forward)
  // On a wide diagonal in portrait, keep the camera behind the runner.
  // Advancing the pivot would narrow the view at both ends of the pass.
  const diagonal=clamp((span-10)/9)*clamp((.8-aspect)/.34)
  const depth=clamp(forward*(forward<0?.59:.37),-8.42,5.1*(1-diagonal))
  const transverse=span*(.54+.91*narrow)
  const range=Math.min(16.9,9.2+6.9*narrow+1.3*diagonal)
  const pull=clamp(Math.max(transverse+back*.32,back*1.04,forward*.29)-1.55,0,range)
  return {side:clamp(side*.515,-9.12,9.12)*room,depth:depth*room,pull:pull*room}
}

/** Keep the runner inside the current frame, even while swinging from
 * landscape to portrait. Project the usable width after the springs:
 * the shoulder shares the horizontal space and the lens can still be
 * much closer than the intended boom. Leave a margin for the head. */
export function fieldPan(side:number,arm:number,lead:number,aspect:number,shoulder:number){
  if(aspect>=.95)return side
  const distance=arm-.8*lead-.6
  const limit=Math.max(0,distance*aspect*.66-Math.abs(shoulder))
  return clamp(side,-limit,limit)
}
