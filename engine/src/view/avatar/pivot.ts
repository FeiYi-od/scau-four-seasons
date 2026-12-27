// SPDX-License-Identifier: MIT
import type {Vector3} from 'three'

// In the original scan the ankle is 118 mm from the midline, 67 mm
// behind the hips and the toe opens by .283 rad. A narrow straight-footed
// stance makes the shoe tips cross on the second 68 degree pivot.
export const stance={width:.118,back:.060,stagger:.026,open:.265}
const pi=Math.PI
const smooth=(t:number)=>t*t*(3-2*t)

/** The root turns around the hips. Store each sole's bearing relative to
 * that root; subtracting the true change in yaw holds the entire contact
 * patch fixed, not just the ankle. Only the lifted foot may change bearing. */
export class TurnSteps {
  private phase?:number
  private index=-1
  private moving=-1
  private from=0
  private settle=0
  private returning=false
  private bearings=[0,0]
  private progress=0
  private fade=0
  active=false
  lift=0
  sway=0

  advance(phase:number|undefined,rate:number,weight:number,delta:number,dt:number,canPlant:boolean,splitStance=false){
    const prev=this.phase
    this.phase=phase
    if(phase===undefined||!canPlant||prev===undefined||phase<prev-1e-4||phase-prev>1.55*pi){
      // A teleport or host change has no common supporting surface.
      this.active=false
      this.lift=this.sway=this.fade=0
      this.bearings.fill(0)
      return
    }
    if(dt<=0)return
    const step=phase/pi
    const index=Math.max(0,Math.ceil(step-1e-7)-1)
    if(phase>prev+1e-7){
      if(!this.active||this.index!==index||this.returning){
        // Lead into the turn, then alternate legs. If a following turn
        // starts during the closing step, keep that foot airborne.
        // The low idle rests on the front (left) shoe, with the right
        // heel already raised. Close that split before changing support.
        const side=splitStance?1:(rate||delta)>0?-1:1
        const resume=this.active&&this.returning
        this.moving=!this.active?side:resume?this.moving:-this.moving
        this.from=this.angle(this.moving)
        this.fade=resume?this.lift:0
        this.index=index
        this.active=true
        this.returning=false
      }
      this.progress=Math.min(1,step-index)
      this.settle=0
    }else if(this.active&&this.progress>=.999999&&!this.returning){
      // The actor can hold both soles planted between consecutive turns.
      // Wait through that brief pause before committing the trailing foot.
      this.settle+=dt
      if(this.settle<.062)return
      this.settle=0
      this.returning=true
      this.moving=-this.moving
      this.from=this.angle(this.moving)
      this.fade=0
    }
    if(!this.active)return
    if(this.returning){
      // When the final phase stops at pi, the other shoe is still facing
      // the previous heading. Take a short recovery step; never drag it.
      this.settle+=dt
      this.progress=Math.min(1,this.settle/(.14+.06*Math.min(1,Math.abs(this.from))))
    }
    const t=smooth(this.progress)
    const free=this.moving<0?0:1
    this.from-=delta
    this.bearings[1-free]-=delta
    this.bearings[free]=this.from*(1-t)
    const arc=Math.sin(pi*t)*(this.returning?.79:.82+.18*weight)
    this.lift=arc+this.fade*(1-t)*(1-arc)
    this.sway=-this.moving*this.lift
    if(this.returning&&this.progress===1){
      this.active=false
      this.lift=this.sway=0
      this.bearings.fill(0)
    }
  }

  angle(side:number){return this.bearings[side<0?0:1]}

  foot(side:number,ankle:Vector3,height:number){
    const a=this.angle(side),c=Math.cos(a),s=Math.sin(a)
    const raise=this.moving===side?this.lift:0
    const x=side*(stance.width+.036*raise)
    const z=stance.back+side*stance.stagger-.022*raise
    const pitch=.11*raise*(2*this.progress-1)
    ankle.set(c*x+s*z,height+.064*raise,c*z-s*x)
    return pitch
  }
}
