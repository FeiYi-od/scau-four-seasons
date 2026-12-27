// SPDX-License-Identifier: MIT
import type {Vector3} from 'three'
import {stance} from './pivot'

const smooth=(n:number)=>{const u=Math.max(0,Math.min(n,1));return u*u*(3-2*u)}
const spot=()=>({x:0,y:0,z:0,heading:0,pitch:0,distance:0,duration:0})

/** A stopped stride clock can end anywhere, including mid-flight. Receive the
 * weight on the nearer sole and finish the other step. The former support can
 * then come under the hip without ever pulling both planted feet together. */
export class BrakingSteps {
  private last=[spot(),spot()]
  private eligible=false
  private elapsed=0
  private lead=0
  private tempo=1
  private split=false
  private measured=false
  active=false
  get settling(){
    return this.active&&this.elapsed<this.last[0].duration+(this.split?0:this.last[1].duration)+.022
  }

  advance(stopping:boolean,moving:boolean,dt:number,approach:number,split=false,measured=false){
    if(!stopping)this.active=false
    if(stopping&&this.eligible&&dt>0){
      this.active=true;this.elapsed=0
      this.measured=measured
      const [a,b]=this.last
      // A normal deceleration has already consumed a good part of the
      // recovery. Finish the two steps at a cadence appropriate to the
      // remaining momentum. A hard stop in mid-flight needs the full arc.
      const duration=measured?.396:.214+.211*smooth((approach-1.13)/2)
      this.tempo=Math.max(1,(a.duration+b.duration+.022)/duration)
      // After a low pivot, the rear foot can go straight to the crouch
      // target. Don't put it down under the hip and pick it up again.
      this.split=split&&Math.abs(a.y-b.y)<.026&&a.distance<.13
      this.lead=this.split?0:Math.abs(a.y-b.y)>.009?(a.y>b.y?0:1):(a.distance>b.distance?0:1)
      if(this.split)b.duration=.22*this.tempo
    }
    if(dt>0)this.eligible=moving
    if(this.active)this.elapsed+=dt*this.tempo
  }

  record(s:number,p:Vector3,height:number,pitch:number,heading:number){
    const sample=this.last[s<0?0:1]
    sample.x=p.x;sample.y=p.y;sample.z=p.z
    sample.pitch=pitch;sample.heading=heading
    sample.distance=Math.hypot(p.x-s*stance.width,p.z-stance.back-s*stance.stagger,
      (heading+s*stance.open)*.125)
    const reach=Math.hypot(sample.distance,p.y-height)
    // A high heel may be a full shank behind the hip at a sprint stop.
    // Reserve enough time for that return arc before accepting the weight.
    sample.duration=Math.max(.093+Math.min(.104,reach*.28),reach*.39)
  }

  foot(s:number,p:Vector3,height:number){
    const i=s<0?0:1,from=this.last[i],early=i===this.lead
    const at=this.elapsed-(early?0:this.last[this.lead].duration+.022)
    const u=smooth(at/from.duration)
    // The supporting shoe only comes down. Its contact patch stays where
    // it was until the other leg accepts the load.
    const level=early?u:smooth(this.elapsed/.103)
    const pitch=from.pitch*(1-level)
    const heading=from.heading-(from.heading+s*stance.open)*u
    const arc=Math.sin(Math.PI*u)
    const lift=this.split&&!early?0:this.measured?
      arc*arc*Math.min(.023,from.distance*.144):arc*Math.min(.046,from.distance*.32)
    p.set(from.x+(s*stance.width-from.x)*u,
      height+(from.y-height)*(1-level)+lift,
      from.z+(stance.back+s*stance.stagger-from.z)*u)
    return {pitch,heading}
  }

  get load(){
    if(!this.active)return 0
    const t=this.elapsed,split=this.last[this.lead].duration
    const total=split+this.last[1-this.lead].duration
    return (this.lead===0?1:-1)*Math.sin(2*Math.PI*smooth(t/total))
  }
}
