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
    if(!input.active||!w.state.appearance?.reel||(!t&&!a.flight)||!!t?.other||a.held||a.water?.swimming||v.orbit){
      if(!pin.hidden)pin.hidden=true
      input.lineAim=undefined;this.hit=undefined;this.last=-1
      return
    }
    const stamp=t?.next?.cause??t?.cause??0
    // The old 5-tick sample can be a metre behind a fast-moving wrist.
    // Refresh hit points during a bank. Misses keep the cheaper cadence.
    const age=tick-this.last
    const turn=Math.abs(wave(a.yaw-this.yaw))+Math.abs(a.pitch-this.pitch)
    if(this.last<0||age<0||age>=5||stamp!==this.cast||turn>.055||
       this.hit&&(turn>.012||age*Math.hypot(...a.v)>.36*HZ)){
      this.hit=w.lineTarget()
      this.cast=stamp;this.last=tick;this.yaw=a.yaw;this.pitch=a.pitch
    }
    const hit=this.hit
    if(hit){
      const p=this.point.fromArray(hit.point).project(v.camera)
      if(Math.abs(p.x)<.978&&Math.abs(p.y)<.956&&p.z>=-1&&p.z<=1){
        input.lineAim=hit.point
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
