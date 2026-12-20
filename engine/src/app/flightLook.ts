// SPDX-License-Identifier: MIT
import {clamp} from '../kernel/math'

/** Third-person release follow-through, expressed as normal look input.
 * The outgoing sight ray and the visible world must move together. Aim,
 * first person and reduced motion always win. A deliberate correction
 * silences the assist until the next cast, including after a landing. */
export class FlightLook{
  private tracked=false
  private following=false
  private elapsed=0
  private rate=0
  private settle=0
  reset(){
    this.tracked=this.following=false
    this.rate=this.elapsed=this.settle=0
  }
  pitchDelta(dt:number,pitch:number,vy:number,line:boolean,air:boolean,ground:boolean,
             direct:boolean,enabled:boolean){
    if(!enabled){this.reset();return 0}
    if(line){
      this.reset()
      this.tracked=true
      return 0
    }
    if(this.tracked){
      this.tracked=false
      this.following=air&&pitch>-.18
    }
    if(direct||!air&&!ground){this.reset();return 0}
    if(!this.following)return 0
    this.elapsed+=dt
    if(this.elapsed<.11)return 0
    if(ground)this.settle+=dt
    // Open the ground plane as the apex approaches. Stop above the
    // player's feet. Keep the impact follow-through under a second.
    const target=ground?-.056:.085-.477*clamp((6-vy)/16)
    const k=ground?6.5:5.4
    const error=target-pitch,e=Math.exp(-k*dt)
    const change=error-(error+(k*error-this.rate)*dt)*e
    this.rate=clamp((this.rate+(k*error-this.rate)*k*dt)*e,-1.32,1.32)
    if(this.settle>.92||ground&&Math.abs(error)<.004&&Math.abs(this.rate)<.04)this.reset()
    return clamp(change,-1.32*dt,1.32*dt)
  }
}
