// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {World} from '../kernel/world'
import type {Controls} from '../app/input'
import type {View} from '../view/scene'
import type {Strike} from '../systems/tether'
import {wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'

/** A tiny marker on one real surface, not a permanent cross-hair.
 * Ray queries are rate limited, screen projection follows every drawn frame.
 * The controller submits the indicated world point, never a screen bearing. */
export class CatchGuide{
  private last=-1
  private yaw=0
  private pitch=0
  private cast=-1
  private hit?:Strike
  private point=new Vector3()
  constructor(private w:World,private v:View,private input:Controls,private pin:HTMLElement){}
  frame(){
    const {w,v,input,pin}=this,a=w.actor,t=a.tether,tick=w.state.tick
    const first=!t&&!a.flight
    if(!input.active||!w.tetherReady||!!t?.other||a.held||a.water?.swimming||v.orbit||
      first&&(!a.grounded||a.pitch<=.115||a.device||a.riding||a.seated||a.transition||a.righting||
        w.passengerSeat||w.binRide?.seat||w.state.football||w.state.badminton)){
      if(!pin.hidden)pin.hidden=true
      input.lineAim=undefined;this.hit=undefined;this.last=-1
      return
    }
    // Only preview a first cast when looking up. The ground picker reads
    // loaded surfaces without paging in collision tiles or steering a shot.
    const stamp=first?-2:t?.next?.cause??t?.cause??0
    // The old 5-tick sample can be a metre behind a fast-moving wrist.
    // Refresh hit points during a bank. Misses keep the cheaper cadence.
    const age=tick-this.last
    const turn=Math.abs(wave(a.yaw-this.yaw))+Math.abs(a.pitch-this.pitch)
    const moving=age*Math.hypot(...a.v)>.36*HZ
    const due=first?age>=HZ/3||age>=4&&(turn>.018||moving):
      age>=5||turn>.055||this.hit&&(turn>.012||moving)
    if(this.last<0||age<0||stamp!==this.cast||due){
      this.hit=w.lineTarget()
      this.cast=stamp;this.last=tick;this.yaw=a.yaw;this.pitch=a.pitch
    }
    const hit=this.hit
    if(hit){
      const p=this.point.fromArray(hit.point).project(v.camera)
      if(Math.abs(p.x)<.978&&Math.abs(p.y)<.956&&p.z>=-1&&p.z<=1){
        input.lineAim=first?undefined:hit.point
        const range=first?Math.round(hit.distance)+' m':''
        if(pin.dataset.range!==range)pin.dataset.range=range
        const edge=!first?'':(p.x>.6?'left ':'')+(p.y>.9?'top':p.y<-.9?'bottom':'')
        if(pin.dataset.edge!==edge)pin.dataset.edge=edge
        pin.hidden=false
        pin.style.left=(50+50*p.x).toFixed(2)+'%'
        pin.style.top=(50-50*p.y).toFixed(2)+'%'
        pin.classList.toggle('hooking',!!t?.next)
        return
      }
    }
    input.lineAim=undefined;pin.hidden=true
  }
}
