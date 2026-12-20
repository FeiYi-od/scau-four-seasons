// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {Vec} from '../../content/schema'
import type {CartSeat} from '../../kernel/protocol'
import {clamp} from '../../kernel/math'
import {soleHeight,type SoleMotion} from './ground'

export type BasketSeat={origin:Vec;stroke:CartSeat;air?:boolean;height?:(x:number,z:number)=>number|undefined}
const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}
const mix=(a:number,b:number,k:number)=>a+(b-a)*k

/** Reverse the same two steps to get out. While seated, footwork is
 * driven only by the accepted propulsion, steering and braking state.
 * Positive Z is towards the handle; the folded front is at Z=-.325. */
export class BasketMotion{
  private origin=new Vector3()
  private target=new Vector3()
  private stage=0
  private lower=0
  private reach=0
  private step=0
  private air=false
  private height?:BasketSeat['height']
  private stroke!:CartSeat
  lean=0
  tilt=0
  load=0
  sample(state:BasketSeat,stage:number,pelvis:Vector3){
    this.origin.fromArray(state.origin)
    this.air=!!state.air;this.height=state.height
    const {phase,side,power,drag,brake}=this.stroke=state.stroke
    this.stage=stage
    this.lower=ease((stage-.49)/.47)
    this.reach=ease((stage-.29)/.71)
    this.step=power>0?ease(phase/.22)*(1-ease((phase-.5)/.5)):0
    const shift=Math.sin(Math.PI*this.reach),press=power*this.step
    const brace=brake+.5*Math.abs(drag)
    const front=this.step*(this.stroke.reverse?ease((phase-.22)/.28):1-ease((phase-.22)/.28))
    this.load=ease((stage-.39)/.426)
    this.lean=-.034-.295*shift-.192*this.lower-.104*press+.062*brace
    this.tilt=-.091*side*press-.11*drag
    const support=Math.max(brake,Math.abs(drag),this.step)
    pelvis.x=mix(pelvis.x,.012*side*press+.011*drag,this.reach)
    pelvis.y=mix(pelvis.y,this.origin.y+.682+.011*support+.011*this.step-.010*front,this.lower)-.049*shift
    pelvis.z+=.026*shift-.044*support+.017*front
  }

  foot(side:number,ankle:Vector3,height:number,patch:SoleMotion['contact']){
    const {stage,origin,stroke}=this,{phase}=stroke
    // The standing foot stays on the approach. The other takes a short
    // step towards the frame before the hips travel across the front edge.
    const step=ease((stage-(side<0?.295:.482))/.274)
    const brace=ease((stage-.705)/.25)
    const idle=-.606+side*.021
    const strokeWeight=stroke.side===side?this.step:0
    const drag=clamp(Math.max(stroke.brake,side*stroke.drag))
    const weight=Math.max(drag,strokeWeight)
    const sweep=clamp((phase-.22)/.28)
    const press=mix(-.674,-.424,stroke.reverse?1-sweep:sweep)
    const z=mix(mix(idle,press,strokeWeight),-.522,drag)
    const pitch=brace*(.122*(1-weight)-.303*weight)
    const lift=brace*(.081*(1-weight)+.062*strokeWeight*Math.sin(Math.PI*ease((phase-.5)/.48)))
    ankle.set(side*(.112+.015*step+.01*weight),soleHeight(height,pitch)+.052*Math.sin(Math.PI*step)+lift,
      mix(-.875+side*.024,mix(side<0?-.594:-.675,z,brace),step)).add(origin)
    // The ankle, shoe and shadow use the same tilted chassis frame. The
    // contact follows the ball of the foot while the heel is lifted.
    patch.valid=!this.air
    patch.x=ankle.x;patch.y=origin.y;patch.z=ankle.z-.082-.044*weight
    patch.clearance=ankle.y-soleHeight(height,pitch)-origin.y
    patch.heading=-side*.063;patch.pitch=patch.roll=0
    if(patch.valid&&this.height&&brace){
      // The toes can cross onto a landing before the casters get there.
      // Probe the sole ends independently. Lift through the knee, never by
      // translating the rider or the cart, and keep the shadow on the tread.
      const heel=this.height(ankle.x,ankle.z+.048)
      const toe=this.height(ankle.x,ankle.z-.222)
      if(heel===undefined&&toe===undefined)patch.valid=false
      else{
        const high=toe??heel!,low=heel??high
        const grade=clamp((high-low)/.27,-.44,.44)
        const floor=Math.max(low+.048*grade,high-.222*grade)
        const bump=clamp(floor-origin.y,-.032,.17)*brace
        patch.pitch=brace*Math.atan(grade)
        ankle.y+=bump+soleHeight(height,pitch)*(1/Math.cos(patch.pitch)-1)
        patch.y+=brace*(floor-origin.y+(ankle.z-patch.z)*grade)
        patch.clearance=Math.max(0,patch.clearance+bump-(floor-origin.y)*brace)
        return pitch+patch.pitch
      }
    }
    return pitch
  }

  hand(side:number,wrist:Vector3,aim:Vector3,right:Vector3,pole:Vector3,pelvis:Vector3,knee:Vector3){
    // Rest on the thigh with curled fingers just over the knee. Each
    // hand follows its supporting leg rather than the opposing stroke.
    const k=this.load,arc=Math.sin(Math.PI*k)
    const target=this.target.copy(pelvis)
    target.x+=.089*side
    target.lerp(knee,.632+side*.021)
    target.x+=side*.013
    target.y+=.166+.055*arc
    wrist.lerp(target,k)
    aim.lerp(this.target.set(-.177*side,-.36,-1),k).normalize()
    right.lerp(this.target.set(.037,side,-.115),k)
    pole.lerp(this.target.set(.68*side,-.52,.59),k)
  }
}
