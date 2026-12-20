// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp,delta,dist,dot,forward,norm,vadd,wave} from '../kernel/math'
import type {Physics} from '../kernel/physics'
import {Spring} from './avatar/spring'

type Target={id:string;position:Vec}
type Arm={pivot:Vec;eye:Vec;side:Vec;yaw:number;pitch:number;length:number;fov:number;aspect:number;space?:(x:number)=>number}
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}

/** A camera translation changes parallax without changing aim. For a load
 * at depth z beyond the player a lateral displacement x opens x*z/(d+z)
 * metres on the player's plane. Use the actual shortened arm, not zoom. */
export class NearFocus{
  private lift=new Spring()
  private slide=new Spring()
  private tracking?:string
  private sign=1
  private gap=0
  private previousYaw?:number
  private previousPitch=0
  private steady=0

  private load(arm:Arm,target:Target){
    const {pivot,eye,side,yaw,pitch}=arm
    const rel=delta(target.position,pivot),ahead=dot(rel,forward(yaw)),x=dot(rel,side)
    const sin=Math.sin(pitch),cos=Math.cos(pitch)
    const vertical=rel[1]*cos-ahead*sin,depth=rel[1]*sin+ahead*cos
    const d=dist(eye,pivot)
    if(ahead<.06||depth<.42||rel[1]>-.25||Math.abs(x)>.49)return 0
    const shoulder=dot(delta(eye,pivot),side)
    const shift=(dir:number)=>dir*clamp((.334*(d+depth)-dir*x*d)/depth-dir*shoulder,0,d*.338)
    // Keep the same shoulder while panning across the object. Switching
    // sides each time the centre crosses zero would rock the camera.
    const intent=smooth((.45-Math.abs(x))/.21)*smooth((.72-vertical)/.32)*
      smooth((ahead-.06)/.39)*smooth((-rel[1]-.25)/.34)
    if(intent<.005)return 0
    if(this.tracking!==target.id){
      if(this.steady<.061)return 0
      this.tracking=target.id
      this.sign=x<-.078?-1:1
      if(arm.space&&arm.space(shift(this.sign))<.67&&arm.space(shift(-this.sign))>.88)this.sign*=-1
    }
    return intent*shift(this.sign)
  }

  frame(dt:number,arm:Arm,seat:number,target:Target|undefined,weight:number,disabled:boolean){
    const {pivot,eye,side,aspect,fov,length}=arm
    // During a sweep the arm may still be retracting around a corner.
    // Wait for the user to settle before deciding which flank is clear.
    const turning=this.previousYaw!==undefined&&
      Math.abs(wave(arm.yaw-this.previousYaw))+Math.abs(arm.pitch-this.previousPitch)>dt*.48
    this.steady=turning?0:this.steady+dt
    this.previousYaw=arm.yaw;this.previousPitch=arm.pitch
    this.gap=target?0:this.gap+dt
    if(disabled||this.gap>.96)this.tracking=undefined
    const d=dist(eye,pivot)
    const pick=target?weight*this.load(arm,target):0
    // Only the unrequested compression against a wall merits a wider lens.
    // A deliberate close zoom in the open keeps its selected perspective.
    const close=seat*smooth((1.97-d)/1.04)*smooth((length-d)/.56)
    this.lift.move(close,14,dt,disabled)
    this.slide.move(pick,12,dt,disabled)
    const sit=disabled?0:this.lift.x
    const load=disabled?0:this.slide.x
    if(Math.abs(load)+sit<.001)return
    const tall=clamp((.96-aspect)/.49)
    const widening=sit*(25-7*tall)+tall*7*clamp(Math.abs(load)/(d*.19))
    const room=d*Math.tan((fov+widening)*Math.PI/360)*aspect
    const lateral=dot(delta(eye,pivot),side)
    const shift=load+sit*(.24*(1-tall)-lateral*tall)
    const x=clamp(lateral+shift,-room*.65,room*.65)-lateral
    const offset=vadd([0,-.236*sit,0],side,x)
    return {offset,widening}
  }
}

/** Fraction of the requested translation left by world and panel sweeps.
 * Extend the checks by the lens reserve: stopping just short of a thin
 * surface must not leave the near rectangle on its other side. */
export function lensTravel(p:Physics,skip:string[],from:Vec,to:Vec){
  const d=dist(from,to)
  if(d<.0001)return 1
  const end=vadd(to,delta(to,from),.21/d)
  const hit=p.cast(from,end,.185,skip,false,undefined,true)
  const panel=p.stream?.data.cover?.cast(from,end)
  return clamp(Math.min(hit?hit.distance-.055:d,panel?panel.distance-.21:d)/d)
}

/** Bound the sideways travel, then verify the new sight line. A pillar
 * can be directly between the pivot and two otherwise clear endpoints. */
export function slideCamera(p:Physics,skip:string[],pivot:Vec,eye:Vec,offset:Vec){
  if(norm(offset)<.001)return
  const t=lensTravel(p,skip,eye,vadd(eye,offset))
  if(t<.001)return
  const at=vadd(eye,offset,t)
  if(lensTravel(p,skip,pivot,at)<1)return
  for(let i=0;i<3;i++)eye[i]=at[i]
}
