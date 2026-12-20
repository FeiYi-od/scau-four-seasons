// SPDX-License-Identifier: MIT
import type {BufferGeometry,Vector3} from 'three'
import {anatomy} from './identity'
import {parts,type Part} from './model'

const ids=Object.fromEntries(parts.map((p,i)=>[p,i])) as Record<Part,number>
const trunk=parts.map(p=>/^(thigh|hip|spine|shin|thorax)/.test(p))
function ramp(a:number,b:number,x:number){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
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
    const factor=ramp(-.30,-.216,y)*(1-ramp(.185,.28,y))*(1-ramp(.195,.228,Math.abs(x)))
    // Narrow the influence of the opposite leg toward the inseam.
    const half=.007+.075*ramp(-.207,-.058,y)
    const across=ramp(-half,half,x)
    const middle=1-.24*ramp(-.24,-.097,y)
    const legs=(1-ramp(-.225,.024,y))*(middle+(1-middle)*ramp(.002,half,Math.abs(x)))
    const upper=ramp(.075,.244,y),chest=ramp(.169,.285,y)
    mix.fill(0)
    mix[ids.hip]=factor*(1-legs)*(1-upper)
    mix[ids.spine]=factor*(1-legs)*upper*(1-chest)
    mix[ids.thorax]=factor*(1-legs)*upper*chest
    mix[ids.thighL]=factor*legs*(1-across)
    mix[ids.thighR]=factor*legs*across
    if(factor<1)for(let a=0;a<4;a++)mix[j.getComponent(i,a)]+=w.getComponent(i,a)*(1-factor)
    // Keep a standard four-channel skin. No allocations or per-frame work.
    let sum=0
    for(let a=0;a<4;a++){
      let best=0
      for(let k=1;k<mix.length;k++)if(mix[k]>mix[best])best=k
      j.setComponent(i,a,best);w.setComponent(i,a,mix[best])
      sum+=mix[best];mix[best]=0
    }
    for(let a=0;a<4;a++)w.setComponent(i,a,w.getComponent(i,a)/sum)
  }
}
