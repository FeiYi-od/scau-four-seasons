// SPDX-License-Identifier: MIT
import {Quaternion,Vector3,type BufferGeometry,type Matrix4} from 'three'
import {blendSkin} from './hipSkin'
import {parts} from './model'

function smooth(x:number){
  const t=Math.min(1,Math.max(0,x))
  return t*t*(3-2*t)
}

/** Fit the existing half-angle knee driver once in the garment's bind
 * pose. The campus GLBs name the joint at the knee "shin" and do not
 * supply a separate pivot for this driver. Neither foot nor hip moves. */
export function fitTrouserKnees(g:BufferGeometry,bind:Matrix4[]){
  const {position:p,skinIndex:j,skinWeight:w}=g.attributes
  const mix=new Float64Array(parts.length),local=new Vector3()
  for(const side of ['L','R'] as const){
    const thigh=parts.indexOf(`thigh${side}`),knee=parts.indexOf(`knee${side}`),shin=parts.indexOf(`shin${side}`)
    const hip=new Vector3(),pivot=new Vector3(),upper=new Quaternion(),lower=new Quaternion()
    const a=new Vector3(),b=new Vector3()
    bind[thigh].clone().invert().decompose(hip,upper,a)
    bind[shin].clone().invert().decompose(pivot,lower,b)
    if(hip.y-pivot.y<.28||hip.y-pivot.y>.5)continue
    const frame=bind[knee].compose(pivot,upper.slerp(lower,.5),a.lerp(b,.5)).invert()
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getY(i)-pivot.y)>.26||(p.getX(i)<0)!==(side==='L'))continue
      local.fromBufferAttribute(p,i).applyMatrix4(frame)
      const y=local.y,distance=Math.abs(y)
      if(distance>=.216||Math.abs(local.x)>.115)continue
      // Measure along the actual leg, so UV duplicates and oblique seams
      // follow the same curve. Keep the front rounded over the kneecap.
      const rear=smooth((local.z+.056)/.118)
      // The patella sits above the pivot. Return the front to the shin
      // sooner below it so the upper calf does not swell in a raised leg.
      const front=(1-rear)*smooth(distance/(y<0?.094:.134))
      // A short blend on the inside makes two rows of cloth pass each
      // other in a deep bend. Distribute compression over a longer arc.
      // The signed difference between thigh and shin crosses zero
      // smoothly. Their sum stays >= |difference|, so all weights are
      // non-negative and the middle bone preserves the knee's volume.
      const u=y/.216
      const delta=u*(1.32-.32*u*u)
      const total=Math.sqrt(delta*delta+.58**2*(1-delta*delta))
      const up=(y>0?front:0)+rear*.5*(total+delta)
      const down=(y<0?front:0)+rear*.5*(total-delta)
      const middle=Math.max(0,1-up-down)
      if(distance<=.08){
        j.setXYZW(i,thigh,knee,shin,0)
        w.setXYZW(i,up,middle,down,0)
      }else{
        // The two blends overlap at the top of the thigh. Preserve the
        // inseam and pelvis weights there, or they will snap back in a
        // single row just beyond the knee's influence.
        const keep=smooth((distance-.178)/.038)
        const retain=smooth((distance-.08)/.054)*(1-keep)
        let leg=1-keep
        mix.fill(0)
        for(let k=0;k<4;k++){
          const id=j.getComponent(i,k)
          if(id===thigh||id===shin||id===knee)continue
          const weight=w.getComponent(i,k)*retain
          mix[id]+=weight
          leg-=weight
        }
        mix[thigh]=up*leg;mix[knee]=middle*leg;mix[shin]=down*leg
        blendSkin(j,w,i,mix,keep)
      }
    }
  }
}
