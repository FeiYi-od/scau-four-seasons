// SPDX-License-Identifier: MIT
import {Vector3,type Quaternion} from 'three'
import {clamp} from '../../kernel/math'
import {cadence} from '../../systems/stride'
import {soleHeight,rollSole,type SoleMotion} from './ground'
import {anatomy} from './identity'
import {StrideFilter} from './strideFilter'
import type {StandingMotion} from './standingMotion'
import type {AvatarFrame} from '../avatar'

const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}
const shoe=()=>({at:new Vector3(),pitch:0,yaw:0,bend:0,free:0,weight:0})
export type StrideTarget=ReturnType<typeof shoe>

/** Fit one performance to the controller's stride clock. A foot in swing
 * takes its arc and knee angle from the same pose. In support, roll the
 * shoe over the ground at the speed the capsule is actually travelling. */
export class MeasuredStride{
  readonly feet=[shoe(),shoe()]
  readonly filter=new StrideFilter()
  reset=true
  private readonly joint=new Vector3()
  private pace=0
  private active=0
  weight=0
  constructor(private readonly sizes=anatomy){}

  sample(f:AvatarFrame,take:StandingMotion,phase:number,dt:number,walk:number,turn:number,reset:boolean){
    this.reset=reset
    const speed=Math.max(0,f.speed)
    const aligned=smooth((speed-.21)/.7)*(1-smooth((Math.abs(f.strafe)-.06)/.63))
    const straight=aligned*(1-turn)*(1-smooth((Math.abs(f.turnRate??0)-.24)/2.4))
    this.pace+=(speed-this.pace)*(reset?1:1-Math.exp(-dt*11))
    this.active=reset?straight:clamp(this.active+dt*(straight>.55?6:-9))
    this.weight=take.weight*smooth(this.active)*smooth(walk)*(1-smooth((f.guard??0)/.24))
    const h=this.sizes.ankle
    const jog=smooth((this.pace-1.46)/1.46),run=smooth((this.pace-2.92)/2.78)
    const distance=this.pace/cadence(this.pace,0)
    const lead=Math.min(.307-.096*jog+.028*run,distance*.24)
    // One phase unit is a pair of contacts. Preserve the support
    // distance while shortening the time on the ground at higher speeds.
    const contact=Math.min(.545,(lead+.402+.045*jog+.044*run)/Math.max(distance,.05))
    for(let i=0;i<2;i++){
      const sign=i?1:-1,src=take.feet[i],foot=this.feet[i]
      foot.weight=this.weight
      const t=(phase+i*.5)%1
      const u=(t-contact)/(1-contact)
      const off=smooth((u+.025)/.31),land=smooth((u-.742)/.258)
      const swing=off*(1-land)
      foot.free=smooth(u/.19)*(1-smooth((u-.83)/.17))
      const toe=smooth((t/contact-.49+.18*jog)/(.4+.48*jog))
      const heel=1-smooth(t/contact/.28)
      const roll=Math.max(heel,toe)
      const transfer=(1-jog)*smooth((t-.23)/.21)*(1-smooth((t-.47)/.12))
      const pitch=src.pitch*(src.pitch>0?.63:.702+.066*jog+.176*transfer)*roll
      foot.pitch=pitch
      foot.yaw=-.06*sign+swing*(.28*src.yaw+.06*sign)
      const departure=distance*contact-lead
      // The two extensions meet inside a fully captured swing. Limit
      // overreach on either side without snapping back at release.
      const z=t<contact?distance*t-lead:u>.7?-.052*Math.tanh((1-t)*distance/.052)-lead:
        departure+.073*Math.tanh((t-contact)*distance/.073)
      const p=foot.at.set(sign*(.078-.009*jog),soleHeight(h,pitch),z)
      rollSole(p,h,foot.yaw,pitch)
      p.x+=(src.x-p.x)*.6*swing
      const recorded=src.z/(1+.153*run)
      p.z+=(recorded-p.z)*swing
      foot.bend=src.bend>1.82?1.82+.27*Math.tanh((src.bend-1.82)/.27):src.bend
      // Reserve a small gap for the toe vertices while the leg passes.
      p.y+=foot.free*(.011+.01*jog+.02*run+.38*src.lift*smooth((t-.76)/.12)*(1-run))
    }
  }

  lift(hip:Vector3,rotation:Quaternion,feet:Vector3[],soles?:readonly SoleMotion[]){
    const {thigh,shin}=this.sizes
    for(let i=0;i<2;i++){
      const track=this.feet[i],w=track.weight*track.free
      if(!w)continue
      const joint=this.joint.set(i?.089:-.089,0,0).applyQuaternion(rotation).add(hip)
      const foot=feet[i],x=joint.x-foot.x,z=joint.z-foot.z
      const span=thigh*thigh+shin*shin+2*thigh*shin*Math.cos(Math.max(.25,track.bend))
      // Fold the airborne knee to the measured angle. Only raise the
      // ankle, so terrain clearance and the planted foot stay authoritative.
      const delta=joint.y-Math.sqrt(Math.max(.028,span-x*x-z*z))-foot.y
      const reach=thigh+shin-.008
      const needed=Math.max(0,joint.y-Math.sqrt(Math.max(.028,reach*reach-x*x-z*z))-foot.y)
      const margin=.012+.042*smooth((this.pace-2.2)/2.7)
      const lift=needed+w*.5*(delta-needed+Math.hypot(delta-needed,margin))
      foot.y+=lift
      const patch=soles?.[i].contact
      if(patch?.valid)patch.clearance+=lift
    }
  }
}
