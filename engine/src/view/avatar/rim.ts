// SPDX-License-Identifier: MIT
import {Mesh,Quaternion,Vector3 as V,type BufferGeometry,type Object3D} from 'three'
import type {Point} from './geometry'

type Profile={radius:number;tube:number}
export type Rim=Profile&{centre:V;normal:V;turn:number;yoke?:boolean}
const profiles=new WeakMap<BufferGeometry,{axis:V;size:number;profile:Profile}>()

// Front/back section of the actual ring, with the hub, spokes, buttons
// and decorative stripe rejected by their limited angular coverage.
function measure(mesh:Object3D,axis:V,size:number):Profile{
  const part=mesh.getObjectByName('steering')
  if(!(part instanceof Mesh))return {radius:size,tube:.018}
  const g=part.geometry as BufferGeometry,prior=profiles.get(g)
  if(prior&&prior.axis.equals(axis)&&prior.size===size)return prior.profile
  const profile={radius:size,tube:.018}
  const p=g.attributes.position
  if(!p)return profile
  const x=new V(1,0,0).projectOnPlane(axis).normalize()
  const y=axis.clone().cross(x)
  const v=new V()
  const bins=Array.from({length:24},()=>({outer:0,low:Infinity,high:-Infinity}))
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    const d=v.dot(axis),u=v.dot(x),h=v.dot(y),r=Math.hypot(u,h)
    if(Math.abs(d)>.036||r<size*.824||r>size*1.18)continue
    const k=Math.floor((Math.atan2(h,u)/Math.PI+1)*12)%24
    const slice=bins[k]
    slice.outer=Math.max(slice.outer,r)
    slice.low=Math.min(slice.low,d)
    slice.high=Math.max(slice.high,d)
  }
  const ring=bins.filter(b=>b.outer&&b.high-b.low>.014)
  if(ring.length>=19){
    const median=(values:number[])=>values.sort((a,b)=>a-b)[values.length>>1]
    const tube=median(ring.map(b=>(b.high-b.low)*.5))
    const radius=median(ring.map(b=>b.outer))-tube
    if(Math.abs(radius-size)<.019&&tube>.011&&tube<.026)Object.assign(profile,{radius,tube})
  }
  profiles.set(g,{axis:axis.clone(),size,profile})
  return profile
}

export function cabinRim(mesh:Object3D,inverse:Quaternion,axis:V,centre:Point,size:number,turn:number,
  yoke?:{tube:number;depth:number}):Rim{
  const normal=axis.clone().applyQuaternion(mesh.quaternion).applyQuaternion(inverse).normalize()
  if(yoke)return {yoke:true,radius:size,tube:yoke.tube,centre:new V(...centre).addScaledVector(normal,yoke.depth),turn,normal}
  return {...measure(mesh,axis,size),centre:new V(...centre),turn,normal}
}

/** The ring's tangent runs through the curled fingers. The thumb is on
 * the upper edge. Release the fingers only for boarding and exiting. */
export function rimWrist(w:Rim,s:number,target:V,handle:V,dorsal:V,approach=0){
  const release=approach
  const out=target.sub(w.centre).projectOnPlane(w.normal).normalize()
  // Roll about the tangent as the upper wrist rises over the wheel.
  // The lower elbow opens without tipping the heel of the hand away.
  const arc=s*w.turn
  const incline=.204+.46*arc,c=Math.cos(incline),a=Math.sin(incline)
  handle.copy(w.normal).multiplyScalar(-c).addScaledVector(out,a).normalize()
  dorsal.copy(out).multiplyScalar(c).addScaledVector(w.normal,a).normalize().multiplyScalar(s)
  const skew=(w.yoke?.474:.865)-.19*Math.max(0,-arc)**2
  handle.applyAxisAngle(dorsal,skew)
  // At the outermost finger the rim bends away from the straight
  // contact row. Project the sagitta across the new palm inclination.
  const bend=w.yoke?0:.044**2/(2*Math.max(w.radius,.1))
  const shift=bend*(a-Math.sin(.407))
  target.multiplyScalar(w.radius+.057*release).add(w.centre).addScaledVector(w.normal,shift+(-.004+.023*release)*release)
    .addScaledVector(dorsal,s*(w.tube+.009)).addScaledVector(handle,-.071)
  // Let the forearm rise alongside the wheel, then unwind the finger
  // row around the palm, retaining a small bias towards the pinky.
  return {release,skew:skew-.118}
}
