// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'
import {DT} from '../src/kernel/protocol'
import {openingStride,stride} from '../src/systems/stride'
import {footSpeed} from '../src/systems/pace'
import {lowEye} from '../src/systems/stance'
import {handheldPose} from '../src/systems/toolPose'
import {palmSockets,type PalmTool} from '../src/systems/palmSockets'

const skin=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const sides=['L','R'] as const
const low:AvatarFrame={dt:DT,time:0,crouch:1,speed:0,strafe:0,grounded:true,vertical:0,action:'free',
  pitch:-.1,charge:0,steer:0,release:0,held:null,carry:null,ride:null,ground:{height:()=>0,rise:0}}

// Use the simulation's actual stride clock and speed bands, including the
// first loaded step after a stationary squat. Check the whole support arc.
test('a crouched step stays above the floor without snapping a knee across its hinge',()=>{
  for(const [right,forward,run] of [[0,1,false],[0,-1,false],[1,0,false],[-.6,-.8,false],[.6,.8,false],[0,1,true]] as const){
    const a=createAvatar(skin),rig=a.rig
    const speed=footSpeed(run,1)
    const prior=[new Vector3(),new Vector3()]
    let phase=openingStride([right,0,-forward],0)
    const supports=[0,0]
    try{
      for(let t=-60;t<220;t++){
        const v=Math.min(speed,Math.max(0,t+1)*.217),x=v*right,z=-v*forward
        phase=stride(phase,v,[x,0,z],0).phase
        a.update({...low,speed:-z,strafe:x,stridePhase:phase,time:(60+t)*DT})
        const info=JSON.stringify({right,forward,run,t,phase})
        if(!run)assert(Math.min(...a.soles.map(s=>s.clearance))<.018,info)
        for(const [j,side] of sides.entries()){
          const hip=rig[`thigh${side}`].position,knee=rig[`knee${side}`].position,foot=rig[`foot${side}`]
          if(a.soles[j].clearance<.005&&t>70)supports[j]++
          assert(Math.abs(hip.distanceTo(knee)-anatomy.thigh)<.003,info)
          assert(Math.abs(knee.distanceTo(foot.position)-anatomy.shin)<.003,info)
          assert(knee.y>.247&&knee.y>foot.position.y+.075,info)
          const tibia=knee.clone().sub(foot.position)
          const soleNormal=new Vector3(0,1,0).applyQuaternion(foot.quaternion)
          assert(tibia.angleTo(soleNormal)<1.03,info)
          if(t>=0)assert(prior[j].distanceTo(knee)<.084,info)
          prior[j].copy(knee)
        }
      }
      assert(supports.every(n=>n>32))
    }finally{a.dispose()}
  }
})

test('a low walk rolls heel to toe without dragging a weighted patch',()=>{
  for(const direction of [-1,1]){
    const a=createAvatar(skin),speed=direction*footSpeed(false,1)
    const from=sides.map(()=>({heel:new Vector3(),toe:new Vector3(),planted:false}))
    let samples=0
    try{
      for(let t=0;t<268;t++){
        a.update({...low,speed,time:t*DT})
        for(const [i,s] of sides.entries()){
          const bone=a.rig[`foot${s}`],prev=from[i]
          const patch=(z:number)=>new Vector3(0,-anatomy.ankle,z).applyQuaternion(bone.quaternion).add(bone.position)
          const toe=patch(-.236),heel=patch(.054)
          const planted=a.soles[i].clearance<.004
          if(t>89&&planted&&prev.planted){
            const travel=(now:Vector3,then:Vector3)=>Math.hypot(now.x-then.x,now.z-then.z-speed*DT)
            assert(Math.min(travel(toe,prev.toe),travel(heel,prev.heel))<.009,'drift '+direction+' '+s+' '+t)
            samples++
          }
          prev.toe.copy(toe);prev.heel.copy(heel);prev.planted=planted
        }
      }
      assert(samples>140)
    }finally{a.dispose()}
  }
})

test('low grips let the crossing hand turn around the ball and the spare hand clear the knee',()=>{
  const a=createAvatar(skin),r=a.rig
  let tick=0
  try{
    for(const hand of sides)for(const mode of ['ball','toy'] as const){
      const sign=hand==='L'?-1:1
      const hold=handheldPose('blaster',-.14,1,1,1)
      hold.p[0]*=sign
      const tool:PalmTool={kind:'blaster',primarySide:sign<0?'left':'right',...hold,...palmSockets('blaster',[.108,.238,.414])}
      for(let t=0;t<170;t++){
        const ball=mode==='ball'
        a.firstPerson(t>85)
        a.update({...low,crouchRoom:0,time:tick++*DT,action:'carry',speed:1.21,
          held:ball?{id:'ball',round:true,halfWidth:.122,mass:.61}:{id:'toy',round:false,halfWidth:.054,mass:.39},
          tool:ball?undefined:tool,carry:ball?[sign*.21,.63,-.43]:hold.p})
        if(t<56)continue
        const spare=sign===1?'L':'R'
        const palm=r[`hand${spare}`],elbow=r[`elbow${spare}`].position,knee=r[`knee${spare}`].position
        const info=mode+' '+hand+' '+t
        assert(Math.abs(r.head.position.y+.082-lowEye)<.063,info)
        if(ball){
          const forearm=palm.position.clone().sub(elbow)
          const along=new Vector3(0,-1,0).applyQuaternion(palm.quaternion)
          assert(forearm.angleTo(along)<.92,info)
        }else{
          assert(palm.position.y>knee.y+.082,info)
          assert(knee.distanceTo(elbow)>.128,info)
        }
      }
    }
  }finally{a.dispose()}
})

// Exercise the controller's low contact clock. A short-looking step with
// an unchanged clock slides on the floor, and an inverted counter-swing
// sends the wrist and ankle on the same side forwards together.
test('a low walk shifts weight over the supporting leg without crossing shoes or matching hand and foot',()=>{
  for(const [right,forward] of [[0,1],[0,-1],[1,0],[-1,0],[.6,.8],[-.6,-.8]]){
    const a=createAvatar(skin),r=a.rig
    const speed=footSpeed(false,1),x=speed*right,z=-speed*forward
    const planted=sides.map(()=>({heel:new Vector3(),toe:new Vector3(),on:false}))
    let phase=openingStride([right,0,-forward],0),hands=0,feet=0,cross=0,slip=0
    const weight=[0,0],count=[0,0]
    try{
      for(let tick=0;tick<240;tick++){
        phase=stride(phase,speed,[x*DT,0,z*DT],0,1).phase
        a.update({...low,crouchRoom:0,time:tick*DT,speed:-z,strafe:x,stridePhase:phase})
        if(tick<70)continue
        assert(r.hip.position.y>.51&&r.hip.position.y<.59)
        assert(Math.abs(r.head.position.y+.082-lowEye)<.045)
        assert(r.footR.position.x-r.footL.position.x>.095)
        const hand=r.handR.position.z-r.handL.position.z,foot=r.footR.position.z-r.footL.position.z
        hands+=hand*hand;feet+=foot*foot;cross+=hand*foot
        for(const [i,k] of sides.entries()){
          const b=r[`foot${k}`],p=planted[i],on=a.soles[i].clearance<.005
          if(on&&a.soles[1-i].clearance>.008){weight[i]+=r.hip.position.x;count[i]++}
          const point=(d:number)=>new Vector3(0,-anatomy.ankle,d).applyQuaternion(b.quaternion).add(b.position)
          const toe=point(-.236),heel=point(.054)
          if(p.on&&on){
            const drift=(u:Vector3,v:Vector3)=>Math.hypot(u.x-v.x+x*DT,u.z-v.z+z*DT)
            slip=Math.max(slip,Math.min(drift(toe,p.toe),drift(heel,p.heel)))
          }
          p.toe.copy(toe);p.heel.copy(heel);p.on=on
        }
      }
      assert(weight[0]/count[0]<-.015&&weight[1]/count[1]>.015)
      if(!right)assert(cross/Math.sqrt(hands*feet)<-.8)
      assert(slip<.009,JSON.stringify({right,forward,slip}))
    }finally{a.dispose()}
  }
})
