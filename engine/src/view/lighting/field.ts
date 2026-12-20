// SPDX-License-Identifier: MIT
// X and Z form a horizontal slice. Height advances one XZ slice at a time.
import type {Shadows} from './imprint'
import type {Vec} from '../../content/schema'

export type Grid={min:Vec;size:Vec;pitch:Vec}
export type LightPage=Grid&{url:string;contact?:Shadows}
export const lightCells=({size:[w,h,d]}:Grid)=>w*h*d
export const maxLightCells=5*1024*1024
export function checkLightPage(g:Grid,bytes:number){
  if(g.min.length!==3||g.pitch.length!==3||g.size.length!==3||
    !g.min.every(Number.isFinite)||!g.pitch.every(n=>Number.isFinite(n)&&n>0)||
    !g.size.every(n=>Number.isInteger(n)&&n>=3&&n<=256)||
    lightCells(g)>maxLightCells||bytes!==2*lightCells(g))throw Error('invalid-skylight-volume')
}
