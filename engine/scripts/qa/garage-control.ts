// SPDX-License-Identifier: MIT
import type {Vec} from '../../src/content/schema'

export type GarageRoute={layout:{angle:number;translation:Vec;scale:number}
  stages:{name:string;axis:0|1;until:number;heading:number;line?:number}[]}

/** Test input for a surveyed basement route. Stages are expressed in the
 * source model's own coordinates. No route value enters vehicle physics. */
export function garageSteering(route:GarageRoute){
  const {angle,scale,translation:[tx,ty]}=route.layout
  const c=Math.cos(angle),s=Math.sin(angle)
  let index=0
  return (foot:Vec,yaw:number)=>{
    const [x,,z]=foot
    const local=[(c*(x-tx)-s*(z+ty))/scale,(-s*(x-tx)-c*(z+ty))/scale]
    const gate=route.stages[index]
    const direction=Math.sign(gate.axis===0?Math.cos(gate.heading):Math.sin(gate.heading))
    if(direction*(local[gate.axis]-gate.until)>=0)index++
    if(index>=route.stages.length)return
    const stage=route.stages[index],{axis,line,heading}=stage
    const side=axis===0?Math.cos(heading):-Math.sin(heading)
    const target=heading+(line===undefined?0:Math.atan2(.78*(line-local[1-axis])*side,1))
    const delta=yaw-angle+Math.PI/2-target
    const right=Math.min(1,Math.max(-1,Math.atan2(Math.sin(delta),Math.cos(delta))*2.2))
    return {right,index,stage}
  }
}
