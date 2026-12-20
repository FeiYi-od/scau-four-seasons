// SPDX-License-Identifier: MIT
import type {Position} from '../kernel/protocol'
import type {Vec} from '../content/schema'
import {clamp,plane,wave} from '../kernel/math'

export const LIFT_SECONDS=.96, LAND_SECONDS=1.08
const rho=1.44
export const ease=(x:number)=>x*x*(3-2*x)
export const blend=(a:number,b:number,x:number)=>a+(b-a)*x
export const range=(x:number,a:number,b:number)=>ease(clamp((x-a)/(b-a)))

/** The width of the projected footprint is greatest during rotations.
 * Cap the camera height with a smooth minimum of all four available
 * distances. A rectangular map edge must never become a visible frame. */
export function visibleSpan(span:number,p:Vec,yaw:number,aspect:number,box:number[]){
  const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
  const x=c*aspect+s,z=s*aspect+c
  const gaps=[p[0]-box[0],p[2]-box[1],box[2]-p[0],box[3]-p[2]]
  const sum=gaps.reduce((v,g,i)=>v+Math.pow(span*(i%2?z:x)/(2*Math.max(40,g-84)),6),1)
  return span/Math.pow(sum,1/6)
}

/** Equal-width endpoints of van Wijk & Nuij's smooth zoom path. Coordinates
 * stay in metres. Scale by the short edge for a portrait display and ease
 * time independently of ground distance so the camera settles at both ends. */
export class FlightPath{
  readonly length:number
  readonly duration:number
  readonly span:number
  private readonly r:number
  private readonly turn:number
  constructor(readonly from:Position,readonly to:Position,aspect:number){
    this.length=plane(from.p,to.p)
    this.span=blend(43,79,range(this.length,12,280))/Math.max(.63,Math.min(1,aspect))
    this.r=Math.asinh(rho*rho*this.length/(2*this.span*Math.max(1,aspect)))
    this.turn=wave(to.yaw-from.yaw)
    this.duration=.82+Math.min(2.94,.725*this.r)
  }
  sample(t:number){
    // Most of the distance in an unmodified zoom curve gets swept in
    // a few frames. Put more time over the campus, less on near-static
    // endpoint frames. The projection remains the same analytic curve.
    const x=clamp(t),time=blend(x,ease(x),.6),r=this.r
    const v=2*time-1,q=r*(.51*v+.49*v*v*v)
    const u=r<1e-5?time:clamp(.5+.5*Math.tanh(q)/Math.tanh(r))
    const p=this.from.p.map((x,i)=>blend(x,this.to.p[i],u)) as Vec
    const span=this.span*Math.cosh(r)/Math.cosh(q)
    return {p,span,yaw:this.from.yaw+this.turn*ease(x),progress:u}
  }
}

export type DrivePhase='lift'|'cross'|'wait'|'land'
export class FlightClock{
  phase:DrivePhase='lift'
  time=0
  skip=false
  private sent=false
  get sum(){return this.path.duration+LIFT_SECONDS+LAND_SECONDS}
  constructor(readonly path:FlightPath){}
  /** The only edge that can submit a world command. We do not move the
   * character on intermediate tiles. A short wait is owned by Journey. */
  advance(dt:number,arrived:boolean,ready=true){
    const delta=Math.min(.1,Math.max(0,dt))
    if(this.skip&&arrived)this.time=this.sum
    else if(this.skip||this.phase==='wait')this.time=LIFT_SECONDS+this.path.duration
    else this.time=Math.min(this.sum,this.time+delta)
    const t=this.time-LIFT_SECONDS
    if(t<0)this.phase='lift'
    else if(t<this.path.duration-1e-8)this.phase='cross'
    else if(!arrived){
      this.phase='wait'
      this.time=LIFT_SECONDS+this.path.duration
    }else this.phase='land'
    const submit=ready&&!this.sent&&this.phase!=='lift'
    if(submit)this.sent=true
    const high=this.phase==='lift'?ease(clamp(this.time/LIFT_SECONDS)):
      this.phase==='land'?ease(clamp((this.sum-this.time)/LAND_SECONDS)):1
    return {submit,high,cross:clamp(t/this.path.duration),end:arrived&&this.time>=this.sum-1e-8}
  }
}
