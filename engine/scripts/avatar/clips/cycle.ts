// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import {joints,quantization,readClip,type MotionClip} from '../../../src/systems/clips'

const up=new Vector3(0,1,0)
const round=(x:number)=>Math.round(x*1e5)/1e5
const rotation=(f:MotionClip['frames'][number],k:number)=>new Quaternion().fromArray(f.q,k).normalize()
function put(f:MotionClip['frames'][number],k:number,q:Quaternion){
  q.normalize().toArray().forEach((v,n)=>f.q[k+n]=Math.round(quantization*v))
}

export function alignCycle(clip:MotionClip,mid:number,loop:boolean){
  const src=clip.frames,last=src.length-1
  // Separate the actual changes in heading from the actor's hip and
  // shoulder lead. Retain the raw heading and travel for matching and QA.
  const average=src.reduce((s,f)=>s+f.yaw,0)/src.length
  const n=2*Math.round(last/2)
  const frames=Array.from({length:n+1},(_,i)=>{
    const t=i/n
    const index=t<=.5?2*t*mid:mid+(2*t-1)*(last-mid)
    const lo=Math.floor(index),a=src[lo],b=src[Math.min(last,lo+1)],u=index-lo
    const f=structuredClone(a)
    f.yaw=round(a.yaw+u*(b.yaw-a.yaw))
    for(const key of ['root','hip','travel'] as const)for(let j=0;j<f[key].length;j++)
      f[key][j]=round(a[key][j]+u*(b[key][j]-a[key][j]))
    const base=loop?average:src[0].yaw+(src[last].yaw-src[0].yaw)*t
    const inverse=new Quaternion().setFromAxisAngle(up,-base)
    f.hip=new Vector3().fromArray(f.hip).applyQuaternion(inverse).toArray().map(round) as typeof f.hip
    for(let k=0;k<joints.length*4;k+=4)put(f,k,rotation(a,k).slerp(rotation(b,k),u).premultiply(inverse))
    return f
  })
  if(loop){
    // Distribute the mismatch about the seam. Never flatten the middle
    // of a swing or interpolate the root displacement backwards.
    const start=frames[0],end=frames[n]
    const width=Math.min(10,Math.floor(n/6))
    const closure=Array.from({length:n+1},(_,i)=>{
      const d=Math.min(i,n-i)
      return d<width?.25*(1+Math.cos(Math.PI*d/width))*(i<=width?1:-1):0
    })
    for(let k=0;k<joints.length*4;k+=4){
      const delta=rotation(end,k).multiply(rotation(start,k).invert())
      for(const [i,f] of frames.entries())if(closure[i]){
        const offset=new Quaternion().slerp(delta,Math.abs(closure[i]))
        put(f,k,rotation(f,k).premultiply(closure[i]>0?offset:offset.invert()))
      }
    }
    for(let j=0;j<3;j++){
      const diff=end.hip[j]-start.hip[j]
      for(const [i,f] of frames.entries())if(closure[i])f.hip[j]=round(f.hip[j]+diff*closure[i])
    }
    end.hip=[...start.hip];end.q=[...start.q];end.contact=start.contact
  }
  return readClip({...clip,frames})
}
