// SPDX-License-Identifier: MIT
import {Euler,Quaternion,Vector3} from 'three'
import {joints,quantization,type Joint,type MotionClip,type MotionFrame} from './index'
import type {Locomotion} from './locomotion'

type Measures={thigh:number;shin:number;ankle:number}
type Side='L'|'R'
const sides=['L','R'] as const
const up=new Vector3(0,1,0)
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,x))
const smooth=(x:number)=>{const u=clamp(x,0,1);return u*u*(3-2*u)}
const rot=(f:MotionFrame,j:Joint)=>new Quaternion().fromArray(f.q,joints.indexOf(j)*4).normalize()
function write(f:MotionFrame,j:Joint,q:Quaternion){
  const k=joints.indexOf(j)*4
  q.normalize().toArray().forEach((x,i)=>{f.q[k+i]=Math.round(quantization*x)})
}
const axis=(q:Quaternion,d=1)=>new Vector3(0,-d,0).applyQuaternion(q)
const yaw=(angle:number)=>new Quaternion().setFromAxisAngle(up,angle)

/** Work in the current heading, so a quarter turn doesn't look like a
 * 90 degree spine twist. Keep the actor's original timing and head gaze. */
function upperBody(f:MotionFrame,key:Locomotion){
  const running=key==='run',low=key==='crouch',turn=key==='pivot'
  const align=yaw(turn?f.yaw:0),inv=align.clone().invert()
  const chest=rot(f,'thorax').premultiply(inv)
  const angles=new Euler().setFromQuaternion(chest,'YXZ')
  const limit=running?.34:.28
  const lean=low?.53:running?.302:.116
  const relief=Math.max(0,-angles.x-lean)*.91
  angles.y=limit*Math.tanh(angles.y/limit)
  angles.x+=relief
  const target=new Quaternion().setFromEuler(angles)
  const delta=target.clone().multiply(chest.invert())
  const spine=rot(f,'spine').premultiply(inv)
  write(f,'spine',align.clone().multiply(new Quaternion().slerp(delta,.7)).multiply(spine))
  write(f,'thorax',target.premultiply(align))
  write(f,'neck',target.clone().slerp(rot(f,'head'),.52))
  // Retain wrist roll from the source. Move the elbow closer to the
  // ribs and let the relaxed forearm sweep inward on the forward beat.
  for(const s of sides){
    const sign=s==='L'?-1:1
    const upper=rot(f,`arm${s}`).premultiply(inv)
    const lower=rot(f,`sleeve${s}`).premultiply(inv)
    const u=axis(upper),v=axis(lower)
    const flex=Math.atan2(-u.z,-u.y)
    const fore=Math.atan2(-v.z,-v.y)
    const swing=running?clamp((flex+1.2)/1.22,0,1):0
    const angle=running?flex*.89+.18:low?flex+.14: flex*.94+.034
    const elbow=low?.25:running?.19:.139
    const lateral=sign*clamp(elbow*.75+u.x*sign*.25,.076,low?.33:.27)
    const lowerAngle=running?fore*.67+.54+.21*swing:low?fore+.25:fore*.86
    const inward=running?-.065-.245*swing:low?-.11:.006
    const cross=sign*clamp((inward*.65+v.x*sign*.35),-.48,.135)
    const direction=(a:number,x:number)=>{
      const r=Math.sqrt(1-x*x)
      return new Vector3(x,-r*Math.cos(a),-r*Math.sin(a))
    }
    const lift=new Quaternion().setFromUnitVectors(u,direction(angle,lateral))
    const bend=new Quaternion().setFromUnitVectors(v,direction(lowerAngle,cross))
    write(f,`arm${s}`,upper.premultiply(lift).premultiply(align))
    write(f,`sleeve${s}`,lower.premultiply(bend).premultiply(align))
    write(f,`hand${s}`,rot(f,`hand${s}`).premultiply(inv).premultiply(bend).premultiply(align))
    const i=s==='L'?0:1
    f.curl[i]=clamp(f.curl[i],running?.42:.19,running?.66:.34)
  }
}

function leg(f:MotionFrame,s:Side,m:Measures){
  const thigh=rot(f,`thigh${s}`),shin=rot(f,`shin${s}`),shoe=rot(f,`foot${s}`)
  const top=new Vector3(s==='L'?-.089:.089,0,0).applyQuaternion(rot(f,'hip')).add(new Vector3(...f.hip))
  const femur=axis(thigh,m.thigh),calf=axis(shin,m.shin)
  const ankle=top.clone().add(femur).add(calf)
  const marks=[.054,-.216].map(z=>new Vector3(0,-m.ankle,z).applyQuaternion(shoe).add(ankle))
  return {thigh,shin,top,femur,calf,ankle,marks}
}

/** Build a contact curve in unwrapped travel space, including contact
 * across the last-to-first frame. No previous-frame state is required.
 * A heel rolling onto the toe can release one landmark independently. */
function pin(frames:MotionFrame[],s:Side,metres:number,loop:boolean,m:Measures){
  const legs=frames.map(f=>leg(f,s,m))
  const last=frames.length-1
  const step=metres/last
  const result=legs.map(()=>new Vector3())
  const weights=legs.map(()=>0)
  const n=loop?last:last+1
  const index=(i:number)=>(i%n+n)%n
  for(let mark=0;mark<2;mark++){
    const bit=(s==='L'?1:4)<<mark
    const planted=(i:number)=>!!(frames[index(i)].contact&bit)&&legs[index(i)].marks[mark].y<.036
    const point=(i:number)=>legs[index(i)].marks[mark].clone().addScaledVector(new Vector3(0,0,-1),i*step)
    for(let i=0;i<n;i++){
      if(!planted(i))continue
      let lo=i,hi=i
      while((loop||lo>0)&&i-lo<n/2&&planted(lo-1))lo--
      while((loop||hi+1<n)&&hi-i<n/2&&planted(hi+1))hi++
      if(lo===hi)continue
      const mean=new Vector3()
      let total=0
      for(let j=lo;j<=hi;j++){
        const p=point(j),w=1-smooth((p.y-.007)/.028)
        mean.addScaledVector(p,w);total+=w
      }
      if(total<.001)continue
      const p=point(i),w=1-smooth((p.y-.007)/.028)
      const shift=mean.divideScalar(total).sub(p).setY(0)
      result[i].addScaledVector(shift,w)
      weights[i]+=w
    }
  }
  for(let i=0;i<n;i++)if(weights[i])result[i].divideScalar(weights[i]).clampLength(0,.062)
  // Release the correction during the swing, not on the precise tick
  // a foot leaves the ground. That keeps toe-off velocity continuous.
  for(let i=0;i<n;i++)if(!weights[i]){
    let sum=0
    for(const sign of [-1,1])for(let d=1;d<=4;d++){
      const j=i+sign*d
      if(!loop&&(j<0||j>=n))break
      if(!weights[index(j)])continue
      const w=smooth(1-d/5)
      result[i].addScaledVector(result[index(j)],w);sum+=w;break
    }
    if(sum>1)result[i].divideScalar(sum)
  }
  if(loop)result[last].copy(result[0])
  for(const [i,b] of legs.entries()){
    const correction=result[i]
    if(!loop)correction.multiplyScalar(smooth(Math.min(i,last-i)/5))
    // Do not let a passing toe skim through the planted foot's ground
    // plane. A contact on the other side distinguishes swing from flight.
    const foot=s==='L'?3:12
    if(loop&&frames[i].contact&&!(frames[i].contact&foot)){
      let gap=5
      for(let d=1;d<5;d++)if((frames[index(i-d)].contact|frames[index(i+d)].contact)&foot){
        gap=d;break
      }
      const floor=Math.min(b.marks[0].y,b.marks[1].y)
      correction.y=smooth(gap/5)*Math.max(0,.035-floor)
    }
    if(correction.lengthSq()<1e-12)continue
    const aim=b.ankle.clone().add(correction).sub(b.top)
    const reach=Math.min(aim.length(),m.thigh+m.shin-.00001)
    const plane=b.femur.clone().cross(b.calf)
    if(plane.lengthSq()<1e-10||reach<Math.abs(m.thigh-m.shin)+.001)continue
    const dir=aim.normalize()
    const k=(reach*reach+m.thigh*m.thigh-m.shin*m.shin)/(2*reach)
    const knee=dir.clone().cross(plane).setLength(Math.sqrt(Math.max(0,m.thigh*m.thigh-k*k))).addScaledVector(dir,k)
    const ankle=dir.multiplyScalar(reach).sub(knee)
    const thigh=new Quaternion().setFromUnitVectors(b.femur.normalize(),knee.normalize())
    const shin=new Quaternion().setFromUnitVectors(b.calf.normalize(),ankle.normalize())
    write(frames[i],`thigh${s}`,b.thigh.premultiply(thigh))
    write(frames[i],`shin${s}`,b.shin.premultiply(shin))
  }
}

/** One private conversion per loaded clip, never mutates the shared
 * authoring data. Result is still an ordinary validated motion clip. */
const fitted=new WeakMap<MotionClip,Map<string,MotionClip>>()
export function fitStep(clip:MotionClip,key:Locomotion,m:Measures){
  const variants=fitted.get(clip)??new Map<string,MotionClip>()
  const signature=[key,m.thigh,m.shin,m.ankle].join('/')
  const hit=variants.get(signature)
  if(hit)return hit
  const frames=clip.frames.map((f):MotionFrame=>({...f,hip:[...f.hip],curl:[...f.curl],q:f.q.slice()}))
  for(const f of frames)upperBody(f,key)
  for(const s of sides)pin(frames,s,-frames.at(-1)!.travel[1],key!=='pivot',m)
  for(const f of frames){
    let bottom=Infinity
    for(const s of sides)for(const p of leg(f,s,m).marks)bottom=Math.min(bottom,p.y)
    if(bottom<.003||f.contact&&bottom<.03)f.hip[1]+=.003-bottom
  }
  const result={...clip,frames}
  variants.set(signature,result)
  fitted.set(clip,variants)
  return result
}
