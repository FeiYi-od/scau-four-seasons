// SPDX-License-Identifier: MIT
import {limit,waterside,type Section} from './huashanFork'
import type {Point} from './xiyuanWest'

// North edge of campus.water.m1190.m349 in world coordinates. The pond
// is larger than the visible reach. Keep the two terminal controls for
// interpolation, and leave the water triangles and levels untouched.
const wet:Section=[
  [-1202.4,-378.7],[-1163.4,-391.6],[-1162,-392],[-1156.2001,-393.6],
  [-1145.2001,-395],[-1140,-395],[-1131.6,-392.7],[-1116,-375.4],[-1112.9,-372]
]
const level=-6.3302

// Hold the exact old coping and carry each course below the same lake.
// x is monotone along both edges, including the turn at No. 13. Using
// corresponding x stations precludes crossed normals around this bend.
export function stoneToe([x,y,z]:Point,f=1,face=0):Point{
  // Die into the source waterline. Keep the last bevel out of the water.
  const run=limit(wet,x)-z-.034-.055*Math.max(0,1-Math.abs(x+1140)/1.68),drop=y-level+.005
  const dy=y-level+.228,dz=run*dy/drop
  const n=face*Math.min(1,Math.max(0,(drop-f*dy)/.36))/Math.hypot(dy,dz)
  return [x,y-f*dy+dz*n,z+f*dz+dy*n]
}

// Decoded visual WSP only. The old grassy fan and the fine beige strip
// meet at the same vertices. Lower both before the ordinary west/east
// grading masks, which have a gap at -1164..-1160. No water or road ink.
export function formerShore(x:number,y:number,z:number,kind:number,rgb:number){
  if(x< -1186.43||x> -1117.32||z< -403||z> -374||y>=-2.15)return
  const paving=kind===0&&rgb===0xb5ad99&&x< -1169.8
  if(!paving&&!(kind===4&&rgb===0x99b761||kind===0&&rgb===0xb3ab92))return
  const d=z-limit(waterside,x)
  // The old paving strip under the west approach crosses two mesh bands.
  // Leave the buried edge at its surveyed height under the new turf.
  if(paving)return d>.34&&d<1.63?y:undefined
  if(d<.58||z>limit(wet,x)+.45)return
  return Math.min(y,level-.78)
}
