// SPDX-License-Identifier: MIT
// Motion data and derivatives: HOLD, RAI Institute & Boston Dynamics,
// CC BY 4.0. See docs/hold-motion.md for sources and editing notes.
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {Quaternion,Vector3} from 'three'
import {joints,quantization,readClip,type Joint,type MotionClip,type MotionFrame} from '../../../src/systems/clips'
import {anatomy as size} from '../../../src/view/avatar/identity'
import {loadTake,type Take} from './load'
import {bakeClip} from './bake'

const input=process.argv[2]
if(!input)throw Error('用法：node --import tsx scripts/avatar/clips/hold.ts <HOLD 100_percent_scale 目录>')
const base='https://github.com/rai-opensource/hold/blob/f80b04d384d4ec8922c88deada878c88597a3cf9/data/bvh/100_percent_scale/'
const credit='HOLD (2026), RAI Institute and Boston Dynamics, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Wushan adaptation includes '
async function load(file:string,expected:string){
  const take=await loadTake(join(input,file))
  if(take.sha256!==expected)throw Error('HOLD 源文件校验失败 '+file)
  return {take,file}
}
const walking=await load('Walk_Random_Speed_Transitions_Take_001.bvh','4265003b8f48e10b7394ad5b01b4184db565a50f539bc3bcdc5218d0ffd3279d')
const sprint=await load('S0_sprint_0.bvh','23a53200d847502d1a017384c5a4227c9e82e4614632e9ce4eb3a7be8e3f675b')
const up=new Vector3(0,1,0)
const quarter=Math.PI/2
const round=(n:number)=>Math.round(n*1e5)/1e5
const rot=(angle:number)=>new Quaternion().setFromAxisAngle(up,angle)
const at=(f:MotionFrame,key:Joint)=>new Quaternion().fromArray(f.q,4*joints.indexOf(key)).normalize()
const flip=(q:Quaternion)=>new Quaternion(q.x,-q.y,-q.z,q.w)
const opposite=(k:Joint)=>k.replace(/[LR]$/,c=>c==='L'?'R':'L') as Joint
const ease=(n:number)=>{const u=Math.min(1,Math.max(0,n));return u*u*(3-2*u)}
const encode=(pose:(k:Joint)=>Quaternion)=>joints.flatMap(k=>pose(k).normalize().toArray().map(x=>Math.round(quantization*x)))
function cut({take,file}:{take:Take,file:string},start:number,count:number,label:string,change:string){
  return bakeClip(take,{start:start/30,end:(start+count)/30,fps:30,up:'z',name:file+' / '+label,
    license:'CC-BY-4.0',credit:credit+change,url:base+file})
}
function heading(q:Quaternion){
  const v=new Vector3(1,0,0).applyQuaternion(q)
  return Math.atan2(-v.z,v.x)
}
// Keep the original flight height while rebuilding the leg at a seam.
// Same two sole markers and target lengths as bakeClip.
function floor(f:MotionFrame){
  let min=Infinity
  for(const k of ['L','R'] as const){
    const ankle=new Vector3(k==='L'?-.089:.089,0,0).applyQuaternion(at(f,'hip'))
      .add(new Vector3(0,-size.thigh,0).applyQuaternion(at(f,'thigh'+k as Joint)))
      .add(new Vector3(0,-size.shin,0).applyQuaternion(at(f,'shin'+k as Joint)))
    for(const z of [.054,-.216]){
      min=Math.min(min,ankle.y+new Vector3(0,-size.ankle,z).applyQuaternion(at(f,'foot'+k as Joint)).y)
    }
  }
  return min
}
function cycle(file:typeof walking,start:number,count:number,key:string):MotionClip{
  // Keep four neighbouring samples on either side. Crossfade *two
  // moving poses* across the join, preserving the swing through it.
  const pad=4
  const {clip,report}=cut(file,start-pad,count+2*pad,key,'trimming, 30 Hz retargeting, path alignment and loop blending.')
  const rows=clip.frames
  const row=(i:number)=>rows[i+pad]
  const origin=new Vector3(...row(0).root)
  const span=new Vector3(...row(count).root).sub(origin).setY(0)
  const forward=rot(Math.atan2(span.x,-span.z))
  const length=span.length()*report.resize
  const frames:MotionFrame[]=[]
  for(let i=0;i<=count;i++){
    const j=i<=pad?i+count:i>=count-pad?i-count:i
    const a=row(i),b=row(j)
    const weight=.5*ease(1-Math.min(i,count-i)/pad)
    const q=encode(k=>at(a,k).slerp(at(b,k),weight).premultiply(forward))
    const root=new Vector3(...a.root).sub(origin).applyQuaternion(forward)
    const hip=new Vector3(...a.hip).lerp(new Vector3(...b.hip),weight).applyQuaternion(forward)
    const f:MotionFrame={...a,q,root:[round(root.x),round(root.y),round(root.z)],
      hip:[round(hip.x),0,round(hip.z)],travel:[0,round(-length*i/count)]}
    const lift=(s:MotionFrame)=>Math.max(.003,s.hip[1]+floor(s))
    f.hip[1]=round((1-weight)*lift(a)+weight*lift(b)-floor(f))
    frames.push(f)
  }
  const zero=heading(at(frames[0],'hip'))
  for(const f of frames)f.yaw=round(heading(at(f,'hip'))-zero)
  frames[count]={...structuredClone(frames[0]),travel:frames[count].travel,root:frames[count].root}
  return readClip({...clip,duration:round(count/30),source:{...clip.source,start:start/30},frames})
}
function pivot():MotionClip{
  const {clip}=cut(walking,677,39,'turnL','trimming, 30 Hz retargeting, quarter-turn alignment, symmetric endpoints and corrected foot contacts.')
  const start=clip.frames[0],end=clip.frames.at(-1)!
  const neutral=(k:Joint)=>at(start,k).slerp(flip(at(start,opposite(k))),.5)
  const frames=clip.frames.map((f,i)=>{
    const u=i/(clip.frames.length-1)
    const q=encode(k=>{
      const pose=at(f,k)
      if(u<.5)return pose.slerp(neutral(k),1-ease(i/8))
      const out=rot(quarter).multiply(neutral(k))
      return pose.slerp(out,ease((i-28)/11))
    })
    // The original shuffling contacts stay below the height threshold
    // even when the foot has changed position. Release each swing
    // during the measured toe rotation, preserving the opposite support.
    const contact=i>=11&&i<=22?12:i>=28&&i<=37?3:f.contact
    const next:MotionFrame={...f,contact,q,travel:[0,0],hip:[round(f.hip[0]-end.hip[0]*ease(u)),0,round(f.hip[2]-end.hip[2]*ease(u))]}
    next.hip[1]=round(.003-floor(next))
    next.yaw=i===0?0:u===1?quarter:round(heading(at(next,'hip')))
    return next
  })
  frames.at(-1)!.hip[1]=frames[0].hip[1]
  return readClip({...clip,frames})
}
function reflect(clip:MotionClip):MotionClip{
  const source={...clip.source,name:clip.source.name.replace('turnL','turnR'),credit:clip.source.credit+' Mirrored left to right.'}
  const frames=clip.frames.map((f):MotionFrame=>({...f,
    q:encode(k=>flip(at(f,opposite(k)))),yaw:-f.yaw,contact:((f.contact&3)<<2)|(f.contact>>2),
    curl:[f.curl[1],f.curl[0]],hip:[-f.hip[0],f.hip[1],f.hip[2]],root:[-f.root[0],f.root[1],f.root[2]]}))
  return readClip({...clip,source,frames})
}
const turnL=pivot()
const clips={turnL,turnR:reflect(turnL),walk:cycle(walking,207,32,'walk'),run:cycle(sprint,66,19,'run')}
for(const [key,clip] of Object.entries(clips)){
  const follow=key==='turnL'?clips.turnR:key==='turnR'?clips.turnL:clip
  const a=follow.frames[0],b=clip.frames.at(-1)!
  const gap=Math.max(...joints.map(k=>at(a,k).premultiply(rot(b.yaw)).angleTo(at(b,k))))
  if(clip.frames.some(f=>f.travel[0]!==0||f.travel[1]>0||f.hip[1]+floor(f)<.0028))
    throw Error('行进方向或离地高度错误 '+key)
  if(gap>.0002||a.contact!==b.contact||new Vector3(...a.hip).distanceTo(new Vector3(...b.hip))>.0001)
    throw Error('片段接缝超出限制 '+key)
  console.log(key,clip.duration,clip.frames.length,b.travel,b.yaw,'seam (deg)',gap*180/Math.PI)
}
writeFileSync(new URL('../../../src/systems/clips/hold.generated.json',import.meta.url),JSON.stringify(clips)+'\n')
