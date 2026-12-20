// SPDX-License-Identifier: MIT
import type {HandTool,PalmSocket,PalmSockets,Vec} from '../content/schema'
import {dist,dot,norm} from '../kernel/math'
import type {HandPose} from './handPose'
import {racketBed,racketGrip,racketGripRadius,racketSize} from './racket'

export type {PalmSocket,PalmSockets}
export type PalmTool=HandPose&PalmSockets&{
  kind:HandTool
  /** Seconds since the last activation. Omit for an undepressed button. */
  phase?:number
  /** Lift from ordinary carry (0) to eye level (1). */
  progress?:number
  /** Primary and secondary grips are authored for a right hand. The
   * visual solver mirrors them locally for an independent left grip. */
  primarySide?:'left'|'right'
  /** The other hand's own object and activation phase, in actor space.
   * Overrides the support contact on the primary object. */
  offhand?:HandPose&{socket:PalmSocket;phase?:number}
  /** A single object passes between the palms. `from` stays constant
   * when logical ownership switches sides at progress .5. */
  handoff?:{from:'left'|'right';progress:number;half:Vec}
  /** The feed contact and its outward normal are in the object's frame. */
  reload?:{progress:number;side:'left'|'right';feed:Vec;axis:Vec}
}

/** Dimensions and coordinates are local to the body and independent of
 * mesh names, player height, cameras and the current level. Scale only
 * the built-in defaults. Author points are already in final metres. */
export function palmSockets(tool:HandTool,size:Vec,overrides?:PalmSockets):PalmSockets{
  if(overrides)return overrides
  if(tool==='prop')return {right:{shape:'wrap',p:[0,0,0],fingers:[0,0,-1],back:[1,0,0],
    radius:Math.max(.004,Math.min(size[0]*.5,.023))}}
  if(tool==='racket')return {right:{shape:'wrap',p:racketGrip(size[1]),fingers:[0,0,-1],back:[1,0,0],
    radius:racketGripRadius*size[2]/racketSize[2],swivel:true}}
  const [x,y,z]=size
  if(tool==='camera'){
    const at=([i,j,k]:Vec):Vec=>[i*x/.186,j*y/.116,k*z/.194]
    // The handle is vertical. Approach it from outside the camera body
    // as the elbows bend, especially when looking down through the lens.
    return {right:{shape:'shutter',p:at([.07,0,.026]),fingers:[-.839,0,-.545],back:[.545,0,-.839],
      radius:.023*x/.186,button:at([.067,.051,.025])},
      // Roll the heel of the supporting palm back towards the camera.
      // A flat placement pushes the free thumb through the front optic.
      left:{shape:'support',p:at([-.026,-.038,-.044]),fingers:[.944,-.060,-.325],back:[.065,-.93,.362]}}
  }
  const at=([i,j,k]:Vec):Vec=>[i*x/.108,j*y/.238,k*z/.414]
  return {right:{shape:'trigger',p:at([0,-.064,.063]),fingers:[-.368,0,-.93],back:[.93,0,-.368],
    radius:.023*x/.108,button:at([.003,-.032,.021])}}
}

export function socketIssue(tool:HandTool,size:Vec,sockets:PalmSockets):string|undefined{
  const inside=(p:Vec)=>p.every((x,i)=>Math.abs(x)<=size[i]*.5+.001)
  for(const side of ['right','left'] as const){
    const s=sockets[side]
    if(!s)continue
    if(!inside(s.p)||s.button&&!inside(s.button))return side+' contact is outside the tool box'
    const d=norm(s.fingers)*norm(s.back)
    if(d<1e-7||Math.abs(dot(s.fingers,s.back))/d>.96)return side+' needs independent fingers and back directions'
    const button=s.shape==='trigger'||s.shape==='shutter'
    if(button!==!!s.button)return side+' activation shapes need a button, other shapes omit it'
    if(s.button&&dist(s.button,s.p)>.118)return side+' button is outside finger reach'
    if(s.swivel&&s.shape!=='wrap')return side+' swivel requires a cylindrical wrap'
  }
  if(sockets.left&&dist(sockets.right.p,sockets.left.p)<.045)return 'two hands cannot share one contact'
  if(tool==='racket'&&sockets.right.p[1]>=racketBed(size[1])[1])return 'racket hand must be below the string bed'
}
