// SPDX-License-Identifier: MIT
// The motion data is CC BY 4.0. See docs/style100-motion.md.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {Quaternion,Vector3} from 'three'
import {joints,quantization,readClip,type Joint,type MotionFrame,type Point} from '../../../src/systems/clips'
import {anatomy} from '../../../src/view/avatar/identity'
import {loadTake} from './load'
import {bakeClip} from './bake'

const dir=process.argv[2]
if(!dir)throw Error('用法：node --import tsx scripts/avatar/clips/atelierStyle100.ts <BVH 目录>')
const credit='100STYLE Dataset (2022), Ian Mason, Sebastian Starke & Taku Komura. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · Wushan edits: trimmed, resampled, retargeted, realigned, gaze and foot contact adjusted and loop blended.'
const url='https://zenodo.org/records/8127870'
const y=new Vector3(0,1,0),x=new Vector3(1,0,0)
const round=(v:number)=>Math.round(v*1e5)/1e5
const point=(v:Vector3):Point=>[round(v.x),round(v.y),round(v.z)]
const rot=(f:MotionFrame,j:Joint)=>new Quaternion().fromArray(f.q,joints.indexOf(j)*4).normalize()
const mean=(a:number[])=>a.reduce((s,v)=>s+v,0)/a.length
const fps=30,pad=6
function patches(f:MotionFrame){
  const soles=[]
  for(const side of ['L','R'] as const){
    const ankle=new Vector3(side==='L'?-.089:.089,0,0).applyQuaternion(rot(f,'hip'))
    ankle.add(new Vector3(0,-anatomy.thigh,0).applyQuaternion(rot(f,`thigh${side}`)))
    ankle.add(new Vector3(0,-anatomy.shin,0).applyQuaternion(rot(f,`shin${side}`)))
    for(const z of [.054,-.216])
      soles.push(new Vector3(0,-anatomy.ankle,z).applyQuaternion(rot(f,`foot${side}`)).add(ankle))
  }
  return soles
}
const ground=(f:MotionFrame)=>.003-Math.min(...patches(f).map(p=>p.y))

// Project the residual support drift onto a small periodic hip offset.
// Penalize large offsets and rapid changes, especially during flight.
// The measured stride, root, vertical motion and all joint angles stay fixed.
function stabilize(frames:MotionFrame[]){
  const n=frames.length-1
  const feet=frames.map(f=>{
    const hip=new Vector3().fromArray(f.hip)
    hip.z+=f.travel[1]
    return patches(f).map(p=>p.add(hip))
  })
  const edges=frames.slice(0,n).map((f,i)=>{
    const next=frames[i+1],delta=new Vector3()
    let weight=.16
    for(const [j,p] of feet[i].entries()){
      if(!(f.contact&next.contact&(1<<j)))continue
      const q=feet[i+1][j]
      const w=Math.max(0,1-Math.max(p.y,q.y)/.035)
      delta.addScaledVector(p.clone().sub(q),w)
      weight+=w
    }
    return {delta,weight}
  })
  // Gauss-Seidel on a cyclic tridiagonal system. Each edge minimizes
  // contact velocity between two samples, including the wraparound edge.
  const offsets=edges.map(()=>new Vector3())
  for(let pass=0;pass<100;pass++)for(let i=0;i<n;i++){
    const prev=(i+n-1)%n,next=(i+1)%n,a=edges[prev],b=edges[i]
    offsets[i].copy(offsets[prev]).multiplyScalar(a.weight).addScaledVector(offsets[next],b.weight)
      .add(a.delta).sub(b.delta).multiplyScalar(1/(a.weight+b.weight+.04)).setY(0)
  }
  const center=offsets.reduce((s,v)=>s.add(v),new Vector3()).divideScalar(n)
  for(const [i,f] of frames.entries()){
    const d=offsets[i%n].clone().sub(center)
    if(d.length()>.03)throw Error('足底修正量过大')
    f.hip[0]=round(f.hip[0]+d.x)
    f.hip[2]=round(f.hip[2]+d.z)
  }
}

async function cycle(name:string,hash:string,first:number,n:number,lift:number){
  const take=await loadTake(join(dir,name))
  if(take.sha256!==hash)throw Error('100STYLE 源文件版本不符 '+name)
  // Read both sides of the cut. Blend matching phases of adjacent steps
  // rather than easing the feet to a stop at the end of each loop.
  const start=first*.016667,duration=n/fps
  const {clip,report}=bakeClip(take,{start:start-pad/fps,end:start+duration+pad/fps,
    name,fps,metres:.01,credit,url,license:'CC-BY-4.0'})
  const row=(i:number)=>clip.frames[i+pad]
  const origin=new Vector3().fromArray(row(0).root)
  const delta=new Vector3().fromArray(row(n).root).sub(origin)
  const basis=new Quaternion().setFromAxisAngle(y,Math.atan2(delta.x,-delta.z))
  const stride=Math.hypot(delta.x,delta.z)*report.resize
  const residual=(i:number)=>new Vector3().fromArray(row(i).root).sub(origin)
    .addScaledVector(delta,-i/n).applyQuaternion(basis)
  const air=(f:MotionFrame)=>f.contact?0:Math.max(0,f.hip[1]-ground(f))
  const samples=Array.from({length:n},(_,i)=>{
    const k=i>n/2?i-n:i
    const u=Math.min(1,Math.max(0,(k+pad)/(2*pad)))
    const blend=u*u*(3-2*u)
    const left=k>pad?i:k+n,right=k < -pad ? i : k
    const a=row(left),b=row(right)
    const root=residual(left).lerp(residual(right),blend)
    const q=joints.flatMap(key=>{
      const r=rot(a,key).slerp(rot(b,key),blend).premultiply(basis)
      if(key==='head'||key==='neck')r.multiply(new Quaternion().setFromAxisAngle(x,
        lift*Math.PI/180*(key==='head'?1:.46)))
      return r.normalize().toArray().map(v=>Math.round(v*quantization))
    })
    const f:MotionFrame={root:[0,0,0],hip:[0,0,0],travel:[0,round(-stride*i/n)],
      contact:row(i).contact,curl:[...row(i).curl],q,yaw:0}
    const side=x.clone().applyQuaternion(rot(f,'hip'))
    f.yaw=round(Math.atan2(-side.z,side.x))
    f.hip[1]=round(ground(f)+(f.contact?0:air(a)*(1-blend)+air(b)*blend))
    return {f,root}
  })
  // Travel is linear. Relative pelvic motion, including lateral sway
  // and fore/aft acceleration, stays in the actor's local frame.
  const center=new Vector3(mean(samples.map(s=>s.root.x)),0,mean(samples.map(s=>s.root.z)))
  const frames=samples.map(({f,root},i)=>{
    f.hip[0]=round((root.x-center.x)*report.resize)
    f.hip[2]=round((root.z-center.z)*report.resize)
    f.root=point(root.clone().sub(samples[0].root).addScaledVector(
      new Vector3(0,0,-stride/report.resize),i/n))
    return f
  })
  const end=structuredClone(frames[0])
  end.root=[0,0,round(-stride/report.resize)]
  end.travel=[0,round(-stride)]
  frames.push(end)
  stabilize(frames)
  const result=readClip({...clip,source:{...clip.source,start:+start.toFixed(6)},duration,frames})
  for(const field of ['hip','q','yaw','contact','curl'] as const)
    assert.deepEqual(end[field],frames[0][field],name+' · '+field)
  for(const [i,f] of frames.entries()){
    assert.equal(f.travel[0],0)
    if(i)assert(f.travel[1]<frames[i-1].travel[1])
    assert(f.hip[1]>=ground(f)-.00001)
    if(i)for(const key of joints)
      assert(rot(f,key).angleTo(rot(frames[i-1],key))<Math.PI/9,name+' · '+key+' · '+i)
  }
  console.log(name,first,n,'ticks',round(stride),'m',round(stride/duration),'m/s',
    'support',frames.map(f=>f.contact.toString(16)).join(''))
  return result
}

const clips={
  walk:await cycle('Neutral_FW.bvh','2f28800baa299547c42c257d1c926172542a1e69b46a3d3e6aa0aded0e9b40f6',572,40,15),
  crouch:await cycle('Crouched_FW.bvh','e4242640c94810a6c5f1df0d0d0bb78c8ffaed4bb79a7569ba3391e57a34ac8a',5170,35,24),
  run:await cycle('Neutral_FR.bvh','f46ca526027a3654c8939a0123413f6008906fb32125d5e885eafcaa830831cb',498,24,23),
}
const output=new URL('../../../src/systems/clips/style100.generated.json',import.meta.url)
const data=JSON.stringify(clips)+'\n'
if(process.argv.includes('--check')){
  if(readFileSync(output,'utf8')!==data)throw Error('100STYLE 重新编译结果和仓内片段不一致')
}else writeFileSync(output,data)
