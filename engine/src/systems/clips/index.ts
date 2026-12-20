// SPDX-License-Identifier: MIT
/** Poses live in the player's +Y-up, -Z-forward frame. No animation clock,
 * scene objects or simulation writes are needed to query a clip. */
export const joints=['hip','spine','thorax','neck','head',
  'thighL','shinL','footL','armL','sleeveL','handL',
  'thighR','shinR','footR','armR','sleeveR','handR'] as const
export type Joint=typeof joints[number]
export type Point=[number,number,number]
export type Rotation=[number,number,number,number]
export const contacts={heelL:1,toeL:2,heelR:4,toeR:8} as const
export const quantization=32767
export const maxFrames=18001
export interface ClipSource {
  format:'fbx'|'glb'|'bvh'
  sha256:string
  name:string
  license:string
  credit:string
  url:string
  start:number
}
interface Channels {
  /** Source pelvis displacement in metres. Yaw is unwrapped in radians. */
  root:Point
  yaw:number
  /** Planar travel of the destination, separate from its local hip sway. */
  travel:[number,number]
  hip:Point
  contact:number
  curl:[number,number]
}
export interface MotionFrame extends Channels {
  /** Signed normalized XYZW quaternions, in joints order, in actor space. */
  q:number[]
}
export interface MotionClip {
  schema:'wushan.motion.v1'
  source:ClipSource
  duration:number
  frames:MotionFrame[]
}
export interface ClipSample extends Channels {
  q:Record<Joint,Rotation>
}

function check(condition:unknown,why:string):asserts condition{
  if(!condition)throw Error('动作片段无效 · '+why)
}
const numbers=(a:unknown,n:number,limit:number)=>Array.isArray(a)&&a.length===n&&
  a.every(x=>Number.isFinite(x)&&Math.abs(x)<=limit)

/** Validate once at the content boundary. Paths and credits are observations,
 * never asset requests or executable instructions. */
export function readClip(value:unknown):MotionClip{
  const clip=value as MotionClip
  check(clip?.schema==='wushan.motion.v1','版本')
  const {source:s,frames,duration}=clip
  check(s&&['fbx','glb','bvh'].includes(s.format)&&typeof s.sha256==='string'&&/^[a-f0-9]{64}$/.test(s.sha256),'来源')
  for(const word of [s.name,s.license,s.credit,s.url])
    check(typeof word==='string'&&word.length<1025&&!/[\x00-\x1f]/.test(word),'署名')
  check(s.name.trim()&&s.license.trim()&&Number.isFinite(s.start)&&s.start>=0,'条目')
  check(Array.isArray(frames)&&frames.length>=2&&frames.length<=maxFrames,'帧数')
  check(Number.isFinite(duration)&&duration>0&&duration<=300&&(frames.length-1)/duration<=241,'时长')
  for(const [i,f] of frames.entries()){
    check(f&&numbers(f.root,3,1000)&&numbers(f.travel,2,1000)&&numbers(f.hip,3,20)&&
      Number.isFinite(f.yaw)&&Math.abs(f.yaw)<1000,'位移 '+i)
    check(Number.isInteger(f.contact)&&f.contact>=0&&f.contact<=15&&numbers(f.curl,2,1),'接触 '+i)
    check(numbers(f.q,joints.length*4,quantization),'旋转 '+i)
    for(let k=0;k<f.q.length;k+=4){
      const len=Math.hypot(f.q[k],f.q[k+1],f.q[k+2],f.q[k+3])
      check(Math.abs(len-quantization)<2,'四元数 '+i)
    }
  }
  return clip
}

export function clipSample():ClipSample{
  const q={} as ClipSample['q']
  for(const j of joints)q[j]=[0,0,0,1]
  return {root:[0,0,0],travel:[0,0],hip:[0,0,0],yaw:0,contact:0,curl:[0,0],q}
}

/** Looping is opt-in. Angles use the shortest arc even across antipodes.
 * Root/travel offsets accumulate per lap instead of snapping back to zero.
 * Contact bits are a left-closed step function, never interpolated. */
export function sampleClip(clip:MotionClip,seconds:number,loop=false,out=clipSample()){
  if(!Number.isFinite(seconds))throw Error('动作采样时间无效')
  const frames=clip.frames,last=frames.length-1,end=frames[last]
  const t=seconds/clip.duration
  const lap=loop?Math.floor(t):0
  const frame=Math.min(1,Math.max(0,t-lap))*last
  const i=Math.min(last,Math.floor(frame+1e-8)),u=Math.max(0,frame-i)
  const a=frames[i],b=frames[Math.min(last,i+1)]
  for(let j=0;j<3;j++){
    out.root[j]=a.root[j]+(b.root[j]-a.root[j])*u+end.root[j]*lap
    out.hip[j]=a.hip[j]+(b.hip[j]-a.hip[j])*u
    if(j<2){
      out.travel[j]=a.travel[j]+(b.travel[j]-a.travel[j])*u+end.travel[j]*lap
      out.curl[j]=a.curl[j]+(b.curl[j]-a.curl[j])*u
    }
  }
  out.yaw=a.yaw+(b.yaw-a.yaw)*u+(end.yaw-frames[0].yaw)*lap
  out.contact=a.contact
  for(let n=0;n<joints.length;n++){
    const k=n*4,r=out.q[joints[n]],p=a.q,q=b.q
    const v=p[k]*q[k]+p[k+1]*q[k+1]+p[k+2]*q[k+2]+p[k+3]*q[k+3]<0?-u:u
    let sum=0
    for(let j=0;j<4;j++){
      const x=r[j]=(1-u)*p[k+j]+v*q[k+j]
      sum+=x*x
    }
    const norm=1/Math.sqrt(sum)
    for(let j=0;j<4;j++)r[j]*=norm
  }
  return out
}
