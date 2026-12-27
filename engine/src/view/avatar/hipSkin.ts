// SPDX-License-Identifier: MIT
import type {BufferAttribute,BufferGeometry,InterleavedBufferAttribute,Vector3} from 'three'
import {anatomy} from './identity'
import {parts,type Part} from './model'

const ids=Object.fromEntries(parts.map((p,i)=>[p,i])) as Record<Part,number>
const trunk=parts.map(p=>/^(thigh|hip|spine|shin|thorax)/.test(p))
function ramp(a:number,b:number,x:number){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Below the crotch the two inner surfaces can be only millimetres apart.
// Ease their crossover along the leg before the panels join. A narrowing
// horizontal blend alone pulls a whole row across on the longest stride.
export function oppositeLeg(x:number,y:number){
  return .5*ramp(-.305,-.12,y)*(1-ramp(0,.124,Math.abs(x)))
}
export function legSupport(y:number,z:number){
  // The front crease rides higher when the knee comes up. Let the
  // underside of the thigh turn with the femur as it settles on a seat.
  const rise=.026*ramp(.004,-.108,z)+.014*ramp(.008,.093,z)
  return 1-ramp(-.268,.018,y-rise)
}

type Channel=BufferAttribute|InterleavedBufferAttribute

/** Merge coincident influences before truncating the fade into the
 * neighbouring joint. The renderer expects four normalized weights. */
export function blendSkin(j:Channel,w:Channel,i:number,mix:Float64Array,keep:number){
  if(keep>0)for(let a=0;a<4;a++)mix[j.getComponent(i,a)]+=w.getComponent(i,a)*keep
  let sum=0
  for(let a=0;a<4;a++){
    let best=0
    for(let k=1;k<mix.length;k++)if(mix[k]>mix[best])best=k
    j.setComponent(i,a,best);w.setComponent(i,a,mix[best])
    sum+=mix[best];mix[best]=0
  }
  for(let a=0;a<4;a++)w.setComponent(i,a,w.getComponent(i,a)/sum)
}

/** The controller puts the pelvis midway between the two hip sockets.
 * The source rig's Hips bone can sit much higher. Use the sockets as
 * the shared pivot and resolve the extra height along the spine. */
export function fitPelvis(points:Map<Part,Vector3>){
  const left=points.get('thighL'),right=points.get('thighR'),neck=points.get('neck')
  if(!left||!right||!neck)return
  const base=left.clone().lerp(right,.5)
  if(base.y<.73||base.y>1.07||left.x>=right.x||neck.y-base.y<.32)return
  points.set('hip',base)
  points.set('spine',base.clone())
  points.set('thorax',base.clone().lerp(neck,anatomy.thorax/anatomy.neck))
  left.copy(base);left.x-=.089
  right.copy(base);right.x+=.089
  return base
}

/** Blend the trouser and jacket transitions once on a private copy of
 * each mesh. Separate cuts must see the same weight at a shared point,
 * including duplicated UV vertices. Never diffuse a sleeve into a hip.
 * Distances are metres on the controller's normalized 1.76 m form. */
export function fitHipSkin(g:BufferGeometry,base:Vector3){
  const p=g.getAttribute('position'),j=g.getAttribute('skinIndex'),w=g.getAttribute('skinWeight')
  const mix=new Float64Array(parts.length)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)-base.x,y=p.getY(i)-base.y
    if(y<=-.30||y>=.28||Math.abs(x)>=.228)continue
    let support=0
    for(let a=0;a<4;a++)if(trunk[j.getComponent(i,a)])support+=w.getComponent(i,a)
    if(support<.9)continue
    const factor=ramp(-.30,-.25,y)*(1-ramp(.185,.28,y))*(1-ramp(.195,.228,Math.abs(x)))
    const inner=oppositeLeg(x,y),across=x<0?inner:1-inner
    const legs=legSupport(y,p.getZ(i)-base.z)
    const upper=ramp(.075,.244,y),chest=ramp(.169,.285,y)
    mix.fill(0)
    mix[ids.hip]=factor*(1-legs)*(1-upper)
    mix[ids.spine]=factor*(1-legs)*upper*(1-chest)
    mix[ids.thorax]=factor*(1-legs)*upper*chest
    mix[ids.thighL]=factor*legs*(1-across)
    mix[ids.thighR]=factor*legs*across
    blendSkin(j,w,i,mix,1-factor)
  }
}
