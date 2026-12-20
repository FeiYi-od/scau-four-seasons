// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler} from 'three'
import {cadence} from '../src/systems/stride'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {sampleAim,type AimInput} from '../src/view/avatar/aim'
import {clips} from '../src/view/avatar/capture'
import {Gait} from '../src/view/avatar/gait'

const source=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('the lumbar spine and neck retain their own timing between the pelvis, shoulders and gaze',()=>{
  const avatar=createAvatar(source)
  const joints=['hip','spine','thorax','neck','head'] as const
  const axis=new Euler(0,0,0,'YXZ')
  const count=120
  let time=0
  try{
    for(const [speed,clip] of [[1.46,1],[2.92,2],[5.7,3]]){
      const dt=1/(count*cadence(speed,0))
      const terms=joints.map(()=>({c:0,s:0}))
      for(let i=0;i<count*3;i++){
        const phase=i%count/count
        avatar.update({dt,time:time+=dt,speed,strafe:0,grounded:true,vertical:0,
          action:'free',charge:0,release:0,steer:0,pitch:-.052,carry:null,held:null,ride:null,
          stridePhase:phase,ground:{height:()=>0,rise:0,motion:{x:0,z:-speed*dt,yaw:0,reset:false}}})
        if(i<2*count)continue
        for(const [j,name] of joints.entries()){
          const yaw=axis.setFromQuaternion(avatar.rig[name].quaternion,'YXZ').y
          terms[j].c+=2*yaw*Math.cos(2*Math.PI*phase)/count
          terms[j].s+=2*yaw*Math.sin(2*Math.PI*phase)/count
        }
      }
      // Compare sine and cosine together. A full-width but mistimed
      // rotation is just as detectable here as a rigid spine.
      for(const [j,channel] of [7,14,5,17,8].entries()){
        const {c,s}=terms[j],gain=j===4?.7:1
        const k=channel*7,row=clips[clip]
        const error=Math.hypot(c-row[k+1]*gain*.001,s-row[k+2]*gain*.001)
        assert(error<.022,JSON.stringify({joint:joints[j],speed,c,s,error}))
      }
      assert(Math.hypot(terms[1].c-terms[2].c,terms[1].s-terms[2].s)>.042)
    }
  }finally{avatar.dispose()}
})

test('a moving glance preserves momentum across the rear meridian and an interrupted turn',()=>{
  const cue:AimInput={dt:1/90,time:0,yaw:Math.PI-.01,looking:0,pitch:0,support:'free',walking:true}
  const idle=sampleAim(cue)
  const step={...cue,looking:1.19,yaw:-Math.PI+.01}
  const first=sampleAim(step,idle)
  // Compare motion in the room. The shoulders also inherit most of the
  // body's 20 mrad change of basis before the head starts to accelerate.
  const turn=first.head+.02
  assert(turn>0&&turn<.03&&first.eyeX>turn)
  assert.deepEqual(sampleAim({...step,dt:0},first),first)
  let view=first
  for(let i=0;i<5;i++)view=sampleAim(step,view)
  assert(view.head>view.shoulders+.2)
  const reverse={...step,looking:-.86}
  let next=sampleAim(reverse,view)
  assert(next.eyeX<view.eyeX&&next.head>view.head,'eyes reverse while the head is still turning')
  for(let i=0;i<90;i++){
    const old=next
    next=sampleAim(reverse,next)
    assert(Math.abs(next.head-old.head)<=8.1*cue.dt+1e-9)
    assert(Math.abs(next.head-next.shoulders)<=1.08)
  }
  assert(Math.abs(next.head+.86*.865)<1e-5)
  for(const support of ['ride','sit','carry','phone'] as const){
    const f={...step,support}
    assert.deepEqual(sampleAim(f,view),sampleAim({...f,walking:false},view))
  }
})

test('the torso loads the actual bend, independently of the camera and render rate',()=>{
  function bend(speed:number,rate:number,hz:number,straight=false){
    const gait=new Gait(),dt=1/hz
    const frame:AvatarFrame={dt,time:0,speed,strafe:0,grounded:true,vertical:0,
      action:'free',charge:0,release:0,steer:0,pitch:0,carry:null,held:null,ride:null}
    for(let i=0;i<=hz/2;i++){
      const yaw=rate*i*dt
      frame.time=i*dt
      if(straight){
        frame.speed=speed*Math.cos(yaw)
        frame.strafe=speed*Math.sin(yaw)
      }
      gait.advance(frame,dt,true,yaw)
    }
    const bank=gait.bank
    gait.advance(frame,0,true,rate*.5)
    assert.equal(gait.bank,bank)
    gait.advance(frame,dt,true,rate*.5+1.2)
    assert.equal(gait.bank,0)
    return bank
  }
  const walk=bend(1.46,4,90),run=bend(2.92,4,90)
  assert(walk>0&&walk<.065&&run>2*walk&&run<.2)
  assert(Math.abs(run+bend(2.92,-4,90))<1e-6)
  assert(Math.abs(run-bend(2.92,4,30))<.01)
  assert(Math.abs(bend(2.92,4,90,true))<1e-6,'a straight path under a rotating body has no lateral acceleration')
})

test('a quick rear diagonal keeps the loaded-foot rhythm while the arms change sides',()=>{
  const avatar=createAvatar(source)
  const {hip,neck,head,armR,armL,handR,handL}=avatar.rig
  const count=72
  let time=0
  try{
    for(const angle of [110,-110,122,-122,135,-135]){
      const rad=angle*Math.PI/180,side=Math.sign(angle)
      const speed=2.92*Math.cos(rad),strafe=2.92*Math.sin(rad)
      const dt=1/(count*cadence(2.92,strafe/2.92))
      let load=0,wrist=0,shoulder=0
      const reach:number[]=[]
      for(let i=0;i<count*3;i++){
        const phase=i%count/count
        avatar.update({dt,time:time+=dt,speed,strafe,grounded:true,vertical:0,
          action:'free',charge:0,release:0,steer:0,pitch:0,carry:null,held:null,ride:null,
          stridePhase:phase,ground:{height:()=>0,rise:0,motion:{x:strafe*dt,z:-speed*dt,yaw:0,reset:false}}})
        if(i<2*count)continue
        // Positive X goes right, phase zero is a left contact. Sample
        // the transfer relative to the pelvis, independently of root sway.
        load-=2*(neck.position.x-hip.position.x)*Math.sin(2*Math.PI*phase)/count
        wrist+=side*(handR.position.y-handL.position.y)/count
        shoulder+=side*(armR.position.y-armL.position.y)/count
        reach.push(handL.position.z-handR.position.z)
        assert(Math.abs(head.rotation.y)<.16,'the shuffle must not steer the gaze')
      }
      const report=JSON.stringify({angle,load,wrist,shoulder})
      assert(load>.008&&load<.033,report)
      assert(wrist>.015&&wrist<.055,report)
      assert(shoulder>.009&&shoulder<.036,report)
      assert(Math.max(...reach)-Math.min(...reach)>.24,report)
    }
  }finally{avatar.dispose()}
})
