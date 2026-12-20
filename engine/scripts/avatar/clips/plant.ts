// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import {anatomy as size} from '../../../src/view/avatar/identity'
import {joints,quantization,type MotionFrame,type Joint} from '../../../src/systems/clips'
import {sides} from './names'

const at=(frame:MotionFrame,key:Joint)=>new Quaternion().fromArray(frame.q,joints.indexOf(key)*4).normalize()
function put(frame:MotionFrame,key:Joint,q:Quaternion){
  const i=4*joints.indexOf(key)
  q.normalize().toArray().forEach((x,j)=>frame.q[i+j]=Math.round(x*quantization))
}
const median=(a:number[])=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]
const leg=(q:Quaternion,length:number)=>new Vector3(0,-length,0).applyQuaternion(q)
const Y=new Vector3(0,1,0)
const offset=(j:number,q:Quaternion)=>new Vector3(j?.089:-.089,0,0).applyQuaternion(q)

/** For an explicitly stationary, flat-ground take only. Use the median
 * footprint instead of the first frame (which may be noisy). Reconstruct
 * both hinges with the measured knee poles and the game's segment lengths.
 * Keep the original displacement in frame.root for diagnosis/recovery. */
export function plantBoth(frames:MotionFrame[]){
  const reach=size.thigh+size.shin-.0003
  const anchors=sides.map((s,j)=>{
    const points=frames.map(frame=>new Vector3().fromArray(frame.hip)
      .add(offset(j,at(frame,'hip'))).add(leg(at(frame,`thigh${s}`),size.thigh)).add(leg(at(frame,`shin${s}`),size.shin)))
    const forward=new Vector3()
    for(const frame of frames)forward.add(new Vector3(0,0,-1).applyQuaternion(at(frame,`foot${s}`)))
    const yaw=Math.atan2(-forward.x,-forward.z)
    return {q:new Quaternion().setFromAxisAngle(Y,yaw),
      ankle:new Vector3(median(points.map(p=>p.x)),size.ankle+.003,median(points.map(p=>p.z)))}
  })
  for(const frame of frames){
    const base=at(frame,'hip')
    const hip=new Vector3().fromArray(frame.hip)
    for(const [i,anchor] of anchors.entries()){
      const joint=offset(i,base),d=joint.clone().add(hip).sub(anchor.ankle)
      const limit=reach*reach-d.x*d.x-d.z*d.z
      if(limit<.02)throw Error('站定模式无法到达脚印，请检查位移或改用 measured')
      hip.y=Math.min(hip.y,anchor.ankle.y+Math.sqrt(limit)-joint.y)
    }
    frame.hip[1]=Math.round(hip.y*1e5)/1e5
    frame.travel=[0,0]
    frame.contact=15
    for(const [i,s] of sides.entries()){
      const {ankle,q}=anchors[i]
      const axis=ankle.clone().sub(hip).sub(offset(i,base))
      const span=axis.length()
      if(span<Math.abs(size.thigh-size.shin)+.0001)throw Error('站定模式膝关节无法收拢')
      axis.divideScalar(span)
      const along=(span*span+size.thigh*size.thigh-size.shin*size.shin)/(2*span)
      const up=at(frame,`thigh${s}`),lower=at(frame,`shin${s}`)
      const thigh=leg(up,1),shin=leg(lower,1)
      const bend=thigh.clone().projectOnPlane(axis)
      if(bend.lengthSq()<.0005)bend.set(i?.1:-.1,0,-1).applyQuaternion(base).projectOnPlane(axis)
      const knee=bend.normalize().multiplyScalar(Math.sqrt(Math.max(0,size.thigh*size.thigh-along*along))).addScaledVector(axis,along)
      const finalShin=axis.multiplyScalar(span).sub(knee).normalize()
      put(frame,`thigh${s}`,up.premultiply(new Quaternion().setFromUnitVectors(thigh,knee.normalize())))
      put(frame,`shin${s}`,lower.premultiply(new Quaternion().setFromUnitVectors(shin,finalShin)))
      put(frame,`foot${s}`,q)
    }
  }
}
