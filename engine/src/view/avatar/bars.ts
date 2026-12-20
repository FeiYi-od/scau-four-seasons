// SPDX-License-Identifier: MIT
import {Mesh,Vector3,type Object3D} from 'three'
import {bladePose} from '../vehicle/blades'
import type {Point} from './geometry'

/** Grip tangent and control positions in the unturned fork frame. The
 * endpoints supplied by the rider still own the reach and steering. */
export interface BarShape {
  radius:number
  rise:number
  sweep:number
  y:number
  z:number
  lever?:{height:number;reach:number;travel:number}
}

type Profile={geometry:Mesh['geometry'];source:object;version:number;at:Vector3;pivot?:Point;value?:BarShape}
const profiles=new WeakMap<Mesh,Profile>()

/** Measure through the authored contact rather than relying on vehicle
 * identity, material colours or mesh vertex IDs. Composite/absent forks
 * fall back to the two authored grip centres. */
export function barShape(fork:Object3D|undefined,grip:Point){
  if(!(fork instanceof Mesh))return
  const g=fork.geometry,source=g.getAttribute('position'),ix=g.index
  const pose=bladePose(source)
  const position=pose?.rest??source
  if(!position||!position.count||position.itemSize!==3)return
  const pivot=pose?.pivot??fork.material?.userData?.leverPivot as Point|undefined
  const prev=profiles.get(fork),origin=fork.position
  if(prev&&prev.geometry===g&&prev.source===position&&prev.version===position.version&&prev.pivot===pivot&&
    prev.at.x===grip[0]-origin.x&&prev.at.y===grip[1]-origin.y&&prev.at.z===grip[2]-origin.z)return prev.value
  const at=new Vector3(...grip).sub(origin)
  const profile:Profile={geometry:g,source:position,version:position.version,at,pivot}
  profiles.set(fork,profile)
  const span=.014
  const sections=Array.from({length:2},()=>({
    grip:{lo:Infinity,hi:-Infinity,back:-Infinity,front:Infinity},
    blade:{lo:Infinity,hi:-Infinity,back:-Infinity,front:Infinity}
  }))
  // Triangle/plane intersections also work on a grip modelled as one
  // long open shell without a single vertex at either measuring station.
  const count=ix?.count??position.count
  for(let i=0;i+2<count;i+=3){
    let a=ix?ix.getX(i+2):i+2,x=position.getX(a)-at.x
    for(let j=0;j<3;j++){
      const b=ix?ix.getX(i+j):i+j,y=position.getX(b)-at.x
      if(x!==y&&Math.min(x,y)<=span&&Math.max(x,y)>=-span){
        for(let k=0;k<2;k++){
          const t=((k?span:-span)-x)/(y-x)
          if(t<0||t>1)continue
          const h=(1-t)*position.getY(a)+t*position.getY(b)-at.y
          const z=(1-t)*position.getZ(a)+t*position.getZ(b)-at.z
          const bin=h*h+z*z<.038**2?sections[k].grip:
            z<-.046&&z>-.11&&Math.abs(h)<.052?sections[k].blade:null
          if(!bin)continue
          bin.lo=Math.min(bin.lo,h);bin.hi=Math.max(bin.hi,h)
          bin.front=Math.min(bin.front,z);bin.back=Math.max(bin.back,z)
        }
      }
      a=b;x=y
    }
  }
  const [l,r]=sections
  function centres(a:typeof l.grip,b:typeof l.grip){
    return {y:(b.lo+b.hi+a.lo+a.hi)*.25,z:(b.back+b.front+a.back+a.front)*.25,
      sweep:(b.front+b.back-a.front-a.back)/(4*span),rise:(b.lo+b.hi-a.lo-a.hi)/(4*span)}
  }
  const c=centres(l.grip,r.grip)
  const radius=(r.grip.hi-r.grip.lo+l.grip.hi-l.grip.lo)*.25
  if(!(radius>.011&&radius<.029&&Math.abs(c.z)<.01&&Math.abs(c.y)<.008&&
    Math.abs(c.sweep)<.91&&Math.abs(c.rise)<.32))return
  const bar:BarShape={...c,radius}
  const blade=centres(l.blade,r.blade)
  if(Math.abs(blade.sweep)<.9&&Math.abs(blade.rise)<.58&&blade.z<-.046){
    // Intersect the blade with the plane of the two pulling fingers,
    // measured along the swept grip, not the axle.
    const axis=new Vector3(1,c.rise,c.sweep).normalize()
    const forward=new Vector3(c.sweep,0,-1).normalize()
    const up=new Vector3().crossVectors(axis,forward)
    const p=new Vector3(0,blade.y-c.y,blade.z-c.z)
    const dir=new Vector3(1,blade.rise,blade.sweep),along=axis.dot(dir)
    if(along>.45){
      p.addScaledVector(dir,(-.018-p.dot(axis))/along)
      const height=p.dot(up),reach=p.dot(forward)
      let travel=0
      if(pivot){
        // Follow the shader's actual XZ hinge. Resample the same plane
        // after the lever slides laterally underneath the fingers.
        const hinge=new Vector3(pivot[0]-at.x,0,pivot[1]-at.z-c.z)
        const yAxis=new Vector3(0,1,0)
        p.sub(hinge).applyAxisAngle(yAxis,-pivot[2]).add(hinge)
        dir.applyAxisAngle(yAxis,-pivot[2])
        p.addScaledVector(dir,(-.018-p.dot(axis))/axis.dot(dir))
        travel=Math.max(0,reach-p.dot(forward))
      }
      if(reach>.042&&reach<.102&&Math.abs(height)<.052&&travel<.032)bar.lever={height,reach,travel}
    }
  }
  profile.value=bar
  return bar
}
