// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Quaternion,Vector3} from 'three'
import {readClip,sampleClip} from '../src/systems/clips'
import cut from '../src/systems/clips/100style/cut.json'
import type {AvatarFrame} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'
import {MotionSkeleton} from '../src/view/avatar/motionSkeleton'
import {RecordedMotion} from '../src/view/avatar/recordedMotion'
import {StandingMotion,standingClips} from '../src/view/avatar/standingMotion'

const base:AvatarFrame={dt:1/60,time:0,speed:0,strafe:0,grounded:true,vertical:0,locomotion:true,
  ride:null,steer:0,pitch:0,held:null,charge:0,release:0,carry:null,action:'free'}

test('running shoes keep their heading through vertical and report captured knee flexion',t=>{
  const clip=standingClips.find(c=>c.source.name==='run')!
  const skeleton=new MotionSkeleton([clip]),motion=new StandingMotion()
  t.after(()=>skeleton.dispose())
  const previous=[0,0],pastVertical=[false,false]
  const dt=clip.duration/180
  for(let n=0;n<=180;n++){
    skeleton.sample(clip,n*dt)
    motion.update(skeleton,{...base,speed:5.7,dt,time:n*dt},n/180,dt,1,0,1,n===0)
    for(const [i,k] of (['L','R'] as const).entries()){
      const foot=motion.feet[i],q=motion.q
      const thigh=new Vector3(0,-1,0).applyQuaternion(q[`thigh${k}`])
      const shin=new Vector3(0,-1,0).applyQuaternion(q[`shin${k}`])
      assert(Math.abs(foot.bend-thigh.angleTo(shin))<1e-6)
      const tip=new Vector3(0,0,-1).applyQuaternion(q[`foot${k}`])
      if(tip.y<-.85&&tip.z>0){
        pastVertical[i]=true
        assert(foot.pitch< -1.25)
      }
      if(n)assert(Math.abs(foot.yaw-previous[i])<.06,`heading jump on ${k} at sample ${n}`)
      previous[i]=foot.yaw
    }
  }
  assert.deepEqual(pastVertical,[true,true])
})

const wrist=(arm:Quaternion,sleeve:Quaternion)=>new Vector3(0,-anatomy.arm,0).applyQuaternion(arm)
  .add(new Vector3(0,-anatomy.sleeve,0).applyQuaternion(sleeve))

test('fast moving cuts soften the wrist swing without delaying either leg or carrying through reset',()=>{
  const clip=readClip(cut)
  const angle=clip.frames.at(-1)!.yaw-clip.frames[0].yaw
  for(const fps of [30,60,120]){
    const motion=new RecordedMotion(),dt=1/fps,yaw=6.9*dt*Math.sign(angle)
    const ground={rise:0,height:()=>0,motion:{x:0,z:-1.46*dt,yaw,reset:false}}
    const frame={...base,dt,speed:1.46,ground}
    const previous=[new Vector3(),new Vector3()],peak=[0,0]
    for(let n=1;n*Math.abs(yaw)<1.49;n++){
      motion.update({...frame,time:n*dt},n*dt,dt,0,1,1,false)
      const raw=sampleClip(clip,n*yaw/angle*clip.duration,false).q
      for(const k of ['thighL','thighR','shinL','shinR','footL','footR'] as const){
        assert(motion.q[k].angleTo(new Quaternion().fromArray(raw[k]))<1e-6)
      }
      const hands=[wrist(new Quaternion().fromArray(raw.armR),new Quaternion().fromArray(raw.sleeveR)),
        wrist(motion.q.armR,motion.q.sleeveR)]
      for(const [i,p] of hands.entries()){
        if(n>1)peak[i]=Math.max(peak[i],p.distanceTo(previous[i]))
        previous[i].copy(p)
      }
    }
    assert(peak[1]<.65*peak[0]&&peak[1]>.2*peak[0],`wrist peaks at ${fps} Hz: ${peak}`)
    motion.update(base,0,dt,0,0,1,true)
    motion.update(frame,dt,dt,0,1,1,false)
    const first=sampleClip(clip,yaw/angle*clip.duration,false).q
    assert(motion.q.armR.angleTo(new Quaternion().fromArray(first.armR))<1e-6)
  }
})
