// SPDX-License-Identifier: MIT
import type R from '@dimforge/rapier3d-compat'
import {Quaternion,Vector3} from 'three'
import type {P} from './ground'

// Rapier has already reserved a pose for the end of the campus tick.
// All panels on a vehicle follow the same rigid transform.
export type RotationPath={from:Quaternion,to:Quaternion,omega:Vector3,angle:number}
export function rotationPath(q:R.Rotation,next:R.Rotation):RotationPath|undefined{
 const sign=q.x*next.x+q.y*next.y+q.z*next.z+q.w*next.w<0?-1:1
 if(Math.abs(q.x-sign*next.x)+Math.abs(q.y-sign*next.y)+Math.abs(q.z-sign*next.z)+
    Math.abs(q.w-sign*next.w)<1e-5)return
 const from=new Quaternion(q.x,q.y,q.z,q.w).normalize()
 const to=new Quaternion(sign*next.x,sign*next.y,sign*next.z,sign*next.w).normalize()
 const dq=to.clone().multiply(from.clone().conjugate())
 const axis=new Vector3(dq.x,dq.y,dq.z),angle=2*Math.atan2(axis.length(),dq.w)
 if(angle<1e-5)return
 return {from,to,angle,omega:axis.setLength(angle)}
}
export function rotationAt(path:RotationPath,t:number){
 return t<=0?path.from:t>=1?path.to:path.from.clone().slerp(path.to,t)
}

// Conservative advancement for the short arc of a sliding chassis.
// The separating plane can close by the projected translation plus at
// most radius * swept angle. Refine on real surfaces, never apply a force
// just because the two possible travel envelopes intersect.
export function turningCast(path:RotationPath,r:number,panel:R.Shape,at:P,d:P,
                            shape:R.Shape,p:P,q:R.Rotation,v:P,skin:number,
                            limit:number,start:number,span:number){
 const angular=path.angle*r*span
 const bound=Math.hypot(d.x-v.x,d.y-v.y,d.z-v.z)+angular
 if(bound<1e-8)return
 const source=new Vector3(),target=new Vector3()
 let t=0
 for(let j=0;j<24&&t<=limit;j++){
   source.copy(at).addScaledVector(d,t)
   target.copy(p).addScaledVector(v,t)
   const face=rotationAt(path,start+span*t)
   const h=panel.contactShape(source,face,shape,target,q,skin+bound*(limit-t)+.0002)
   if(!h)return
   const n=h.normal1
   if(h.distance<=skin+.00015){
     const arm=new Vector3().subVectors(h.point1,source)
     const motion=new Vector3().crossVectors(path.omega,arm).multiplyScalar(span).add(d)
     if(n.x*n.x+n.z*n.z<.01||n.x*(motion.x-v.x)+n.z*(motion.z-v.z)<=1e-7)return
     return {normal1:n,witness1:h.point1,motion,time_of_impact:t}
   }
   const closing=n.x*(d.x-v.x)+n.y*(d.y-v.y)+n.z*(d.z-v.z)+angular
   if(closing<1e-8)return
   t+=(h.distance-skin)/closing
 }
}
