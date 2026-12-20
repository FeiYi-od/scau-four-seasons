// SPDX-License-Identifier: MIT
import type {Portrait} from '../../content/portrait'
import type {Entity,Vec} from '../../content/schema'
import type {World} from '../../kernel/world'
import type {Person} from './state'

// Height edits are centimetres. Positions and Rapier shapes are metres.
// An omitted height keeps the old hit volume, even though the reference
// skeleton used to locate eyes and hands is 1.76 m tall.
const reference=1.76
export const residentRadius=.238,residentAxis=residentRadius+.014
function metres(owner?:{appearance?:Partial<Portrait>}){
  const cm=owner?.appearance?.height
  return typeof cm==='number'&&cm>=145&&cm<=205?cm/100:undefined
}
export function residentHeight(e?:Entity,m?:Person){
  return metres(m)??metres(e?.resident)
}
// During restore the incoming Person is authoritative. The previous
// world's state remains installed until the physics projection is done.
export function stature(w:World,id:string,m=w.state.social?.people[id]){
  return residentHeight(w.defs.get(id),m)
}
export function heightRatio(height?:number){
  return height===undefined?1:height/reference
}
export function residentHalf(height?:number,drop=0){
  const standing=height===undefined ? .607 : (height-residentAxis-residentRadius)*.5
  return standing-drop*heightRatio(height)*.5
}
export function residentPoint(w:World,id:string,p:Vec,y=1.26):Vec{
  return [p[0],p[1]+y*heightRatio(stature(w,id)),p[2]]
}
