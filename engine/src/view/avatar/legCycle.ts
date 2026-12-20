// SPDX-License-Identifier: MIT
import {Vector3,type Quaternion} from 'three'
import {legs} from './legCapture'
import {anatomy} from './identity'
import type {SoleMotion} from './ground'
import {clamp} from '../../kernel/math'

type Clip=typeof legs[keyof typeof legs]
const ease=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const upper=anatomy.thigh,lower=anatomy.shin,length=upper+lower

/** Fit a measured knee and shoe to a two-link leg. The simulation owns
 * stance duration and the planted patch, including through changes in pace.
 * The recording supplies a preferred shape, never a support or root path. */
export class LegCycle {
  private readonly direction=new Vector3()
  private readonly series=new Float64Array(11)
  private flex=0
  private pitch=0
  private reach=0
  private load=0
  private recovery=0
  private influence=0
  private fore=0
  private clearance=0
  easeRoll=0

  reset(){this.influence=this.fore=this.easeRoll=0}

  private mix(clip:Clip,weight:number){
    if(weight<=0)return
    const [knee,shoe,travel]=clip
    for(let n=0;n<11;n++){
      const k=this.series[n]*weight
      this.flex+=k*knee[n]
      this.pitch+=k*shoe[n]
      this.reach+=k*travel[n]
    }
  }

  sample(cycle:number,swing:number,stance:number,walk:number,jog:number,fast:number,
         retreat:number,back:number,cross:number,weight:number,roll:number){
    this.reset()
    const active=walk+jog+back+cross
    if(weight*active<.001)return roll
    const t=cycle*2*Math.PI,c=Math.cos(t),s=Math.sin(t)
    const basis=this.series
    basis[0]=.001;basis[1]=c*.001;basis[2]=s*.001
    for(let n=3;n<11;n+=2){
      basis[n]=c*basis[n-2]-s*basis[n-1]
      basis[n+1]=s*basis[n-2]+c*basis[n-1]
    }
    this.flex=this.pitch=this.reach=0
    this.mix(legs.walk,walk/active)
    this.mix(legs.jog,jog*(1-fast)/active)
    this.mix(legs.run,jog*fast/active)
    this.mix(legs.slowBack,back*retreat/active)
    this.mix(legs.back,back*(1-retreat)/active)
    this.mix(legs.cross,cross/active)

    // Keep both ends of the swing attached to the physical stride. Only
    // a free shoe can depart from the horizontal path between those ends.
    const free=ease(swing/.27)*(1-ease((swing-.67)/.29))
    this.recovery=free
    this.fore=weight*free*(walk+jog*(1-.42*fast))
    this.influence=weight*(walk+jog*(1-.64*fast)+back*(.72-.1*retreat)+.64*cross)
    this.load=ease(stance/.23)*(1-ease((swing-.02)/.19))
    // The scan has a single stiff sole. Toe extension in the source
    // includes metatarsal travel, so don't pitch the whole boot that far.
    const push=ease((stance-.72)/.25)*(1-ease((swing-.62)/.29))
    const heel=walk*.65*push+jog*.57*free
    const reverse=back*(1-retreat)*free
    const sideways=cross*free
    this.easeRoll=weight*(reverse+.39*sideways)
    return roll+weight*(heel*(this.pitch*(.68+.13*jog)-roll)
      +reverse*(.46*this.pitch-roll)+sideways*(.48*this.pitch-roll))
  }

  follow(ankle:Vector3){
    if(this.fore)ankle.z-=this.fore*.83*(ankle.z+this.reach*length)
  }

  /** Resolve the vertical span implied by the captured knee. A fixed
   * ankle can change the height of the hips; a swinging foot can follow
   * the opposite hip instead. Never let a reference move a planted shoe. */
  private span(side:number,hip:Vector3,rotation:Quaternion,foot:Vector3){
    const base=this.direction.set(.089*side,0,0).applyQuaternion(rotation)
    const x=hip.x+base.x-foot.x,z=hip.z+base.z-foot.z
    const span=upper*upper+lower*lower+2*upper*lower*Math.cos(this.flex)
    return Math.sqrt(Math.max(.04,span-x*x-z*z))-base.y
  }

  support(side:number,hip:Vector3,rotation:Quaternion,foot:Vector3){
    if(!this.influence||!this.load)return 0
    const height=foot.y+this.span(side,hip,rotation,foot)
    return this.influence*this.load*.022*Math.tanh((height-hip.y)/.029)
  }

  lift(side:number,hip:Vector3,rotation:Quaternion,foot:Vector3,sole:SoleMotion,weight:number){
    if(!this.influence||!this.recovery||!weight)return
    const target=hip.y-this.span(side,hip,rotation,foot)
    const free=sole.contact.valid?sole.contact.clearance:this.clearance
    const adjust=.063*Math.tanh((target-foot.y)/.069)
    const raise=this.influence*this.recovery*weight*Math.max(.012-free,adjust)
    foot.y+=raise
    if(sole.contact.valid)sole.contact.clearance+=raise
  }

  floor(gap:number){this.clearance=gap}
}
