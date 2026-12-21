// SPDX-License-Identifier: MIT
// Shared by the renderer and the headless art index. Don't load the campus
// paths, survey or terrain here. All input comes from the current world.
import type * as T from 'three'
import type {TreeRoot} from '../forest'
import {groveRoot} from '../botany/forms'
import {color,random,Shape,type GroundsBox,type XYZ} from './shape'

const TAU=2*Math.PI
type Rand=()=>number

const leafTints=[0xaac468,0x779557,0xa2b768,0x88ab65,0x9bb765,0x699765,0x91b367,0x81a865,0x729665]
export const wash=(base:T.Color,gain:number)=>base.clone().multiplyScalar(gain)

/** Different sunward and shaded sprays give the impression of transmission
 * without adding many blended surfaces to the transparent pass. */
export function tuft(batch:Shape,rng:Rand,o:XYZ,width:number,height:number,tint:T.Color,n:number){
  const theta=rng()*TAU
  for(let j=0;j<n;j++){
    const a=theta+j*2.4
    const g=width*(.063+.137*rng()),dy=height*(.25*rng()-.08)
    const u=o[0]+g*Math.sin(a),v=o[2]+g*Math.cos(a)
    batch.frond([u,o[1]+dy,v],width*(.94+.2*rng()),height*(.96+.28*rng()),a,
      (rng()-.27)*1.81,wash(tint,.82+.34*rng()),(rng()*4)|0)
  }
}

// Aerial and ground views must start with the same planted instances.
export function planGrove(boxes:GroundsBox[]){
  const rng=random(817951)
  const roots:TreeRoot[]=[]
  const undergrowth=new Shape()
  for(const {id,center:[x,y,z],size:[,height]} of boxes){
    if(!id.startsWith('grove-'))continue
    const planted=groveRoot(Number(id.slice(6)),y,height)
    const r=(z>490?3.73:4.69)+.68*(rng()-.5)
    const h=(z>490?9.9:11.8)+2.7*(rng()-.5)
    roots.push([x,planted.y,z,r,h,planted.code])
    if(z>490){
      for(let k=0;k<15;k++){
        const t=k/15*TAU
        const u=x+Math.sin(t)*.62,v=z+Math.cos(t)*.54
        tuft(undergrowth,rng,[u,.573,v],.59,.43,color(leafTints[k%3]),2)
      }
    }
  }
  return {roots,undergrowth,rng}
}
