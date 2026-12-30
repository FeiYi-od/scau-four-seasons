// SPDX-License-Identifier: MIT
import {SAND_PIT} from './sand'

// The approach and rubber return are rigid. Dimensions and local heights
// are shared by the shoe probes, the mesh and the grass exclusion.
const {cx,cz,width,length,yaw,baseY}=SAND_PIT
const w=width/2,l=length/2,c=Math.cos(yaw),s=Math.sin(yaw)
const left=-w-.84,right=w+.52,rimX=.17,rimZ=.14,front=-l-rimZ,back=l+rimZ
const start=front-16,end=back+.36,deck=-.059
const lipY=.003,capY=.009,capAt=.045,slopeAt=.26
export const sandRim={left,right,front,back,start,end,deck,rimX,rimZ,lipY,capY,capAt,slopeAt} as const

export function onJumpStrip(x:number,z:number,pad=0){
  const a=x-cx,b=z-cz
  if(Math.abs(a)>4+pad||Math.abs(b)>22+pad)return false
  // Include the exact perimeter after a local -> campus -> local rotation.
  const u=c*a-s*b,v=s*a+c*b,margin=pad+1e-9
  return u>=left-margin&&u<=right+margin&&v>=start-margin&&v<=end+margin
}

/** Follow the nested rectangular rings through their corner diagonals.
 * The central cut-out belongs exclusively to the deformable bed. */
export function sandRimHeight(x:number,z:number){
  if(!onJumpStrip(x,z))return
  const a=x-cx,b=z-cz
  const r=Math.max((Math.abs(c*a-s*b)-w)/rimX,(Math.abs(s*a+c*b)-l)/rimZ)
  if(r<=0)return
  if(r<capAt)return baseY+lipY+(capY-lipY)*r/capAt
  if(r<=slopeAt)return baseY+capY
  if(r<1)return baseY+capY+(deck-capY)*(r-slopeAt)/(1-slopeAt)
  return baseY+deck
}
