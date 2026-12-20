// SPDX-License-Identifier: MIT
import type {Gait} from './gait'
import {clamp} from '../../kernel/math'

/** In the chest frame +X is right and -Z is forwards. The timing comes
 * from the supporting foot, never the key that happens to be held. */
type Step=Pick<Gait,'phase'|'walk'|'run'|'vz'|'vx'|'turn'|'push'|'shift'|'hipYaw'>

export class UpperMotion {
  lean=0
  twist=0
  roll=0
  swing=0
  elbow=0
  reach=0
  spread=0
  counter=0
  private side=0
  private turn=0
  private stride=0

  advance(g:Step,dt:number,onFoot:boolean,initial:boolean){
    const load=onFoot?g.walk:0
    const front=load*clamp(-g.vz,0,1),back=load*clamp(g.vz,0,1)
    const lateral=load*clamp(g.vx,-1,1)
    const transfer=initial||!onFoot?1:1-Math.exp(-17*dt)
    // Retain a little momentum when the torso frame changes under the
    // arms. A reversal through zero speed must not flip both wrists.
    this.side+=(lateral-this.side)*transfer
    this.turn+=((onFoot?g.turn:0)-this.turn)*transfer
    const accel=clamp((lateral-this.side)*1.7,-1,1)
    const across=Math.abs(this.side)
    const run=g.run,turn=this.turn,effort=onFoot?g.push:0
    const phase=2*Math.PI*g.phase
    const beat=Math.cos(phase-.14)
    const pump=Math.cos(phase-.3)
    const forward=front*(.374+.323*run)
    const retreat=back*(.209+.185*run)
    this.stride+=((forward-retreat)-this.stride)*(initial||!onFoot?1:1-Math.exp(-25*dt))
    // Pelvis leads on the advancing side. The opposite shoulder comes
    // through, with a small lag at the elbow when direction reverses.
    this.lean=-(.059+.143*run)*front-(.038+.051*run)*back-.046*across
      -.072*Math.max(effort,0)-.031*Math.min(effort,0)-.027*Math.abs(turn)*load
    this.twist=beat*(front*(.088+.056*run)-.048*back)-.092*this.side+.315*g.hipYaw*across
      +.043*turn+.026*accel
    this.roll=.024*g.shift-.032*this.side-.064*accel+.057*turn*load
    this.swing=this.stride*pump+this.side*.079*Math.sin(phase-.28)
    const flex=run*(1+.8*(1-run))
    this.elbow=(.105+.806*flex)*front+(.151+.44*run)*back+(.165+.35*run)*across
      +.047*Math.abs(turn)*load
    this.reach=(.045+.18*flex)*front+(.03+.095*run)*back-(.038+.014*run)*across
    this.spread=.015*run*load+.031*across+.049*Math.abs(accel)+.027*Math.abs(turn)*load
    this.counter=this.side*.033*Math.sin(phase-.37)-turn*.019*load
  }
}
