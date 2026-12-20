// SPDX-License-Identifier: MIT
import type {PerspectiveCamera} from 'three'
import type {Badminton} from '../systems/badminton'
import type {Actor} from '../kernel/protocol'
import {clamp} from '../kernel/math'

/** Compose with the normal, already collision-tested boom. Only the
 * projected view changes. A player who deliberately looks away from the
 * court immediately gets the usual orbit and aiming controls back. */
export class BadmintonCamera{
  private pan=0
  private lift=0
  private widen=0
  frame(camera:PerspectiveCamera,fov:number,b:Badminton|undefined,actor:Pick<Actor,'yaw'|'pitch'>,
    first:boolean,dt:number,weight=1){
    let lift=0,pan=0,widen=0
    if(b&&!b.entry&&weight>0){
      const {x,y,z}=camera.position
      const portrait=clamp((1-camera.aspect)/.57)
      const alignment=clamp((-Math.sin(actor.yaw)-.55)/.42)*clamp((.91-Math.abs(actor.pitch+.13))/.59)
      const assist=clamp(weight)*alignment
      const [cx,,cz]=b.center
      const forward=Math.max(2.7,cx-x)
      // Centring is a bias, never a hard lock. Leave the space above the
      // net open for the shuttle and the bottom of the frame for footwork.
      pan=Math.atan2(z-cz,forward)*assist*(first?.45:.69+portrait*.21)
      widen=assist*(first?21+portrait*10:11.5+portrait*7)
      if(b.phase==='invite'){
        // Keep the same collision-tested view. Bring the player at the
        // tape into focus for the exchange and ease back for the serve.
        pan=0
        widen=-Math.min(12,fov*.17)*assist
        lift=0
      }
      if(first&&b.phase==='serve'&&b.server==='player'){
        // The cork rests just ahead of the left fingers, below eye level.
        // Bring both hands into frame until the forward stroke starts.
        lift=-clamp(.432+camera.rotation.x,0,.33)*assist
      }
      if(b.phase==='flight'){
        const [sx,sy,sz]=b.shuttle.p
        const range=Math.hypot(sx-x,sz-z)
        const angle=Math.atan2(sy-y,Math.max(.53,range))
        const upper=(fov+widen)*Math.PI/360*(first?.68:.685)
        const extra=clamp(angle-camera.rotation.x-upper,0,first?.84:.355)
        lift=extra*assist
        if(portrait>0&&sx>x+.4){
          const shuttle=Math.atan2(z-sz,sx-x)
          const left=shuttle-pan-(camera.rotation.y+Math.PI/2)
          const edge=Math.atan(Math.tan((fov+widen)*Math.PI/360)*camera.aspect)*.72
          pan+=clamp(left-clamp(left,-edge,edge),-.32,.32)*portrait*assist
        }
      }
    }
    const ease=(from:number,to:number,k:number)=>to+(from-to)*Math.exp(-k*dt)
    this.lift=ease(this.lift,lift,lift>this.lift?16:8)
    this.pan=ease(this.pan,pan,10)
    this.widen=ease(this.widen,widen,10)
    if(Math.abs(this.pan)+Math.abs(this.lift)+Math.abs(this.widen)<.0001)return fov
    camera.rotation.x+=this.lift
    camera.rotation.y+=this.pan
    return fov+this.widen
  }
}
