// SPDX-License-Identifier: MIT
import {clamp} from '../kernel/math'

/** Desired horizontal speed before terrain, fluid, load or impulse. */
export function footSpeed(sprint:boolean,low:number){
  return (sprint?5.7:2.92)*(1-low*(sprint?.56:.48))
}
const blend=(t:number)=>{const f=clamp(t);return f*f*(3-2*f)}

/** A thumb can take a half-step without giving up the full stick throw.
 * The encoded commands remain ordinary move commands, including during
 * a crouch. At the switch to the run band their *speed* stays continuous. */
export function walkStick(x:number,y:number,low:number){
  const r=Math.hypot(x,y)
  if(r<=.085)return {x:0,y:0,sprint:false}
  // Soften small deviations around a cardinal, preserving total displacement.
  x*=blend((Math.abs(x)/r-.038)/.108)
  y*=blend((Math.abs(y)/r-.038)/.108)
  const t=Math.min(r,1),walk=footSpeed(false,low),run=footSpeed(true,low)
  // Preserve the familiar mid-stick walk and the original jog distance.
  // A Hermite ramp joins them to sprint with no velocity or slope jump.
  const jog=1/1.24,runBand=clamp((t-jog)/(1-jog))
  const speed=t<=jog ? walk*(t/jog)*blend((t-.085)/.19)
    : walk+(run-walk)*blend(runBand)+walk*((1-jog)/jog)*runBand*(1-runBand)**2
  const sprint=speed>walk
  const scale=speed/(sprint?run:walk)/Math.hypot(x,y)
  return {x:clamp(x*scale,-1,1),y:clamp(y*scale,-1,1),sprint}
}
