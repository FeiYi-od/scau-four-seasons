// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {DT} from '../src/kernel/protocol'
import {actorSample} from '../src/systems/actor'
import {createAvatar} from '../src/view/avatar'
import {Footing} from '../src/view/avatar/ground'
import {delta} from '../src/kernel/math'
import {Vector3} from 'three'
import {crouchDepth} from '../src/systems/stance'
import {anatomy} from '../src/view/avatar/identity'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const floor=compile([{file:'room',data:{schema:1,id:'room',map:'room',title:'Turns',spawn:'room.start',entities:[
  {id:'room.floor',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[40,.2,40]}},
  {id:'room.start',name:'Start',p:[0,0,0],anchor:{target:[-1,1.6,0]}}
]}}],'room')
await ready()

for(const locomotion of [false,true])test(`weight / ${locomotion?'third person':'base rig'} settles, steps out and reverses without dragging a planted sole`,()=>{
  for(const group of [1,3])for(const scale of [.5,1])for(const [forward,right] of [[1,0],[0,-1],[0,1],[-1,0]]){
    const w=new World(floor),actor=w.actor
    const avatar=createAvatar(bytes),ground=new Footing(w)
    const {footL,footR,kneeL,kneeR}=avatar.rig
    const pads=[footL,footR].map(b=>({b,x:0,z:0,flat:false}))
    const dt=group*DT
    try{
      let previous=actor.p
      const step=()=>{
        w.advance(group)
        const d=delta(actor.p,previous)
        previous=actor.p
        const sample=actorSample(w.state,{velocity:[d[0]/dt,d[1]/dt,d[2]/dt]})
        const yaw=sample.bodyYaw
        avatar.update({...sample,locomotion,yaw,stridePhase:actor.stride,dt,time:w.state.tick*DT,
          ground:ground.frame(actor.p,yaw,d),carry:null,held:null,ride:null})
        const c=Math.cos(yaw),s=Math.sin(yaw)
        let slip=0
        for(const [i,pad] of pads.entries()){
          const sole=avatar.soles[i]
          const x=actor.p[0]+c*sole.x+s*sole.z,z=actor.p[2]-s*sole.x+c*sole.z
          // Compare the actual bearing patch in world space. A heel rolling
          // over a fixed toe is allowed to move the ankle forwards.
          const flat=sole.valid&&sole.clearance<.006&&pad.b.position.y<.11
          if(pad.flat&&flat)slip=Math.max(slip,Math.hypot(x-pad.x,z-pad.z))
          Object.assign(pad,{x,z,flat})
        }
        return slip
      }
      w.request({type:'look',yaw:0,pitch:-.05})
      for(let tick=0;tick<135;tick+=group)step()
      for(const direction of [1,-1]){
        w.request({type:'move',forward:scale*forward*direction,right:scale*right*direction,orient:'travel'})
        let peak=0,total=0,air=0,knee=1,width=0
        for(let tick=0;tick<144;tick+=group){
          const slip=step()
          width=Math.max(width,footL.position.distanceTo(footR.position))
          knee=Math.min(knee,kneeL.position.distanceTo(kneeR.position))
          peak=Math.max(peak,slip);total+=slip
          air=Math.max(air,Math.min(...avatar.soles.map(s=>s.clearance)))
        }
        const info=JSON.stringify({group,scale,forward,right,direction,peak,total,air,knee,width})
        assert(peak<.045&&total<.155,info)
        assert(knee>.166,info)
        if(scale===.5)assert(air<.009&&width<.80,info)
      }
    }finally{avatar.dispose();w.dispose()}
  }
})

test('weight / a locked lateral walk keeps the measured pelvic recoil without turning the player',()=>{
  for(const side of [-1,1]){
    const w=new World(floor),avatar=createAvatar(bytes)
    try{
      w.advance(20)
      const start=w.actor.yaw
      w.request({type:'move',forward:0,right:.5*side})
      const angles:number[]=[]
      for(let i=0;i<214;i++){
        w.step()
        const sample=actorSample(w.state)
        avatar.update({...sample,yaw:sample.bodyYaw,stridePhase:w.actor.stride,dt:DT,
          time:w.state.tick*DT,carry:null,held:null,ride:null})
        if(i>88)angles.push(avatar.rig.hip.rotation.y)
      }
      const span=Math.max(...angles)-Math.min(...angles)
      assert(span>.09&&span<.22,JSON.stringify({side,span}))
      assert.equal(w.actor.facing!.yaw,start)
      assert.equal(w.actor.yaw,start)
    }finally{w.dispose();avatar.dispose()}
  }
})

for(const locomotion of [false,true])test(`weight / ${locomotion?'third person':'base rig'} releases the trailing shoe on crouched turns without crossing feet or skipping support`,()=>{
  // Use the actual movement controller. Mirroring local velocities misses
  // yaw wrapping, action reversals and the short braking sample at zero.
  const route=[
    [0,0,63],[1,0,210],[0,1,210],[-1,0,210],[0,-1,210],
    [.707,.707,210],[.707,-.707,210],[-.707,.707,210],[-.707,-.707,210],
    [0,0,90],[1,0,114],[0,0,66],[0,-1,93],[0,0,60],[-1,0,93],[1,0,108],[0,0,60]
  ]
  const vertical=new Vector3(0,1,0)
  for(const orient of ['view','travel'] as const)for(const group of [1,3])for(const sprint of [false,true]){
    const w=new World(floor),avatar=createAvatar(bytes),ground=new Footing(w),dt=group*DT
    const shoes=[avatar.rig.footL,avatar.rig.footR].map(bone=>({
      bone,toe:new Vector3(),heel:new Vector3(),ankle:new Vector3(),loaded:false
    }))
    let previous=w.actor.p,peak=0,steady=0,air=0,steps=0,miss=0,contact=0,n=0,swing=0
    try{
      w.request({type:'look',yaw:0,pitch:-.05})
      w.advance(18)
      w.request({type:'crouch',low:true})
      w.advance(36)
      for(const [forward,right,ticks] of route){
        w.request({type:'move',forward,right,sprint,orient})
        for(let tick=0;tick<ticks;tick+=group){
          let sound=-1
          for(let j=0;j<group;j++)for(const event of w.step()){
            if(event.type==='actor.footstep')sound=event.data?.foot==='left'?0:1
          }
          const actor=w.actor,d=delta(actor.p,previous)
          previous=actor.p
          const sample=actorSample(w.state,{velocity:[d[0]/dt,d[1]/dt,d[2]/dt]})
          const yaw=sample.bodyYaw
          avatar.update({...sample,locomotion,crouch:crouchDepth(actor),yaw,stridePhase:actor.stride,dt,time:w.state.tick*DT,
            ground:ground.frame(actor.p,yaw,d),carry:null,held:null,ride:null})
          if(sound>=0){steps++;miss=Math.max(miss,avatar.soles[sound].clearance)}
          air=Math.max(air,Math.min(...avatar.soles.map(s=>s.clearance)))
          assert(avatar.rig.footR.position.x-avatar.rig.footL.position.x>.09)
          const offset=new Vector3(...actor.p)
          for(const [i,shoe] of shoes.entries()){
            const {bone}=shoe
            // Measure the first airborne frame too. Projecting a planted
            // toe and abruptly releasing it can hide a jump at lift-off.
            const ankle=bone.position.clone().applyAxisAngle(vertical,yaw).add(offset)
            if(n)swing=Math.max(swing,ankle.distanceTo(shoe.ankle)/dt)
            shoe.ankle.copy(ankle)
            const patch=(z:number)=>new Vector3(0,-anatomy.ankle,z).applyQuaternion(bone.quaternion)
              .add(bone.position).applyAxisAngle(vertical,yaw).add(offset)
            const toe=patch(-.236),heel=patch(.054),loaded=avatar.soles[i].clearance<.005
            if(loaded&&shoe.loaded){
              // Either end may serve as the pivot. Only horizontal
              // displacement of a weighted contact counts as skating.
              const move=(a:Vector3,b:Vector3)=>Math.hypot(a.x-b.x,a.z-b.z)/group
              const slip=Math.min(move(toe,shoe.toe),move(heel,shoe.heel))
              peak=Math.max(peak,slip)
              if(tick>86)steady=Math.max(steady,slip)
              contact++
            }
            Object.assign(shoe,{toe,heel,loaded})
          }
          n++
        }
      }
      const info=JSON.stringify({orient,sprint,group,peak,steady,air,steps,miss,contact,n,swing})
      assert(steps>60&&miss<.004,info)
      assert(steady<.005&&peak<(sprint?.014:.034),info)
      if(locomotion)assert(swing<(sprint?9.5:8.5),info)
      // Do not "improve" slip by hovering over a turn.
      assert(air<(sprint?.03:.016)&&contact/n>(sprint?.56:.82),info)
    }finally{avatar.dispose();w.dispose()}
  }
})
