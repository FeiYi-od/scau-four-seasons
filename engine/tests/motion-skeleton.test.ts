// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {joints,readClip,sampleClip} from '../src/systems/clips'
import jabData from '../src/systems/clips/combat/punch-jab.json'
import kickData from '../src/systems/clips/combat/kick-front.json'
import {MotionSkeleton} from '../src/view/avatar/motionSkeleton'
import {createAvatar} from '../src/view/avatar'
import {solveElbow} from '../src/vendor/kinema/ik'
import {FootPlant} from '../src/view/avatar/footPlant'
import {HEIGHT} from '../src/kernel/protocol'
import {lowHeight} from '../src/systems/stance'
import {crouchLift} from '../src/view/avatar/crouch'
import type {SkinnedMesh} from 'three'

test('cut / a supporting sole pivots about its contact and a reset releases the old patch',()=>{
  const hold=new FootPlant(),feet=[new Vector3(-.115,.105,0),new Vector3(.115,.17,.12)]
  const step={x:.007,z:-.009,yaw:.052,reset:false}
  const direction=new Vector3(0,1,0)
  hold.solve(step,1/60,.105,feet,[0,0],[0,0],0)
  const expected=feet[0].clone().add(new Vector3(0,0,-.092)).applyAxisAngle(direction,-step.yaw)
    .sub(new Vector3(step.x,0,step.z))
  feet[0].x-=.03
  hold.solve(step,1/60,.105,feet,[0,0],[.018,0],0)
  const actual=feet[0].clone().add(new Vector3(0,0,-.092).applyAxisAngle(direction,.018))
  assert(actual.distanceTo(expected)<1e-5)
  feet[0].set(-.15,.105,.16)
  hold.solve({...step,reset:true},1/60,.105,feet,[0,0],[0,0],0)
  assert.deepEqual(feet[0].toArray(),[-.15,.105,.16])
})

test('crouch / after braking the back knee drops, wrists follow forearms and the crown clears the available space',()=>{
  const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  for(const room of [0,.5,1]){
    const avatar=createAvatar(data),r=avatar.rig
    const mesh=avatar.root.getObjectByName('player-skin') as SkinnedMesh
    const pos=mesh.geometry.attributes.position
    const crown=Array.from({length:pos.count},(_,i)=>i).filter(i=>pos.getY(i)>1.58&&i%4===0)
    assert(crown.length>0)
    const v=new Vector3(),last=r.head.position.clone()
    try{
      for(let tick=0;tick<202;tick++){
        const phase=Math.max(0,Math.min(1,(tick-75)/30,(201-tick)/32))
        const low=phase*phase*(3-2*phase)
        const speed=tick<39?1.46:tick>=122&&tick<151?.76:0
        const motion={x:0,z:-speed/90,yaw:0,reset:tick===0}
        avatar.update({dt:1/90,time:tick/90,speed,strafe:0,locomotion:true,action:'free',held:null,ride:null,carry:null,
          charge:0,release:0,steer:0,grounded:true,vertical:0,pitch:-.105,crouch:low,crouchRoom:room,
          ground:{rise:0,height:()=>0,motion}})
        if(tick>70)assert(last.distanceTo(r.head.position)<.051,'head skipped a frame '+tick)
        last.copy(r.head.position)
        if(tick===120){
          assert(avatar.soles.every(s=>s.valid&&s.clearance<.007))
          if(room===1){
            assert(r.footR.position.z-r.footL.position.z>.28)
            assert(r.kneeL.position.y-r.kneeR.position.y>.115)
            assert(r.kneeR.position.y-r.footR.position.y>.068)
          }
        }
        if(low>.23){
          avatar.root.updateMatrixWorld(true)
          const ceiling=HEIGHT-(HEIGHT-lowHeight-room*crouchLift)*low
          for(const i of crown){
            const y=mesh.applyBoneTransform(i,v.fromBufferAttribute(pos,i)).y
            assert(y<ceiling+.004,'crown '+[tick,room,y,ceiling])
          }
        }
        if(low===1&&room===1)for(const side of ['L','R'] as const){
          const hand=r[`hand${side}`],axis=v.set(0,-1,0).applyQuaternion(hand.quaternion)
          const arm=hand.position.clone().sub(r[`elbow${side}`].position)
          assert(axis.angleTo(arm)<.43,'wrist '+[tick,side])
        }
      }
    }finally{avatar.dispose()}
  }
})

test('crouch / when travel stops against a wall, pivot on a loaded foot and finish the turn before settling',()=>{
  const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  for(const group of [1,2,3])for(const side of [-1,1]){
    const avatar=createAvatar(data),r=avatar.rig,dt=group/90
    const phase=(n:number)=>Math.max(0,Math.min(1,(n-96)/36))
    const face=(x:number)=>side*Math.PI*.5*x*x*(3-2*x)
    let high=0,angle=0,spread=0,turned=false,extension=0
    const free=[0,0]
    try{
      for(let tick=0;tick<=220;tick+=group){
        const speed=tick<96?.76:0
        const yaw=face(phase(tick)),delta=yaw-face(phase(tick-group))
        const motion={x:0,z:-speed*dt,yaw:delta,reset:tick===0}
        avatar.update({dt,time:tick/90,speed,strafe:0,yaw,locomotion:true,action:'free',held:null,ride:null,carry:null,
          steer:0,charge:0,release:0,pitch:0,vertical:0,grounded:true,crouch:1,crouchRoom:1,
          turnRate:delta/dt,turnPhase:0,stridePhase:(.52+(Math.min(tick,96)-96)*1.2/90+2)%1,
          ground:{height:()=>0,rise:0,motion}})
        if(tick<96)continue
        const [left,right]=avatar.soles
        high=Math.max(high,Math.min(left.clearance,right.clearance))
        spread=Math.max(spread,r.footL.position.distanceTo(r.footR.position))
        extension=Math.max(extension,r.thighL.scale.y,r.thighR.scale.y)
        if(tick>98&&tick<174){
          for(const [i,bone] of [r.footL,r.footR].entries()){
            const axis=new Vector3(0,0,-1).applyQuaternion(bone.quaternion)
            angle=Math.max(angle,Math.abs(Math.atan2(axis.x,-axis.z)))
            if(avatar.soles[i].clearance>.012){
              free[i]++
              if(tick<=132)turned=true
            }
          }
        }
      }
      const info=JSON.stringify({group,side,high,angle,spread,extension,turned,free})
      assert(high<.01&&angle<.62&&spread<.58&&extension<1.001,info)
      assert(turned&&free.every(n=>n>0),info)
      assert(r.kneeL.position.y>r.kneeR.position.y+.11,info)
    }finally{avatar.dispose()}
  }
})

const jab=readClip(jabData),kick=readClip(kickData)
test('motion skeleton / parent-local tracks preserve the source orientations after interruptions and seeks',()=>{
  const pose=new MotionSkeleton([jab,kick])
  try{
    assert.equal(pose.bones.handL.parent,pose.bones.sleeveL)
    assert.equal(pose.bones.sleeveL.parent,pose.bones.armL)
    assert.equal(pose.bones.footR.parent,pose.bones.shinR)
    assert.equal(pose.skeleton.bones.length,17)
    for(const clip of [kick,jab,kick])for(const i of [1,5,16,12,0,clip.frames.length-1,11]){
      const t=clip.duration*i/(clip.frames.length-1),frame=sampleClip(clip,t)
      pose.sample(clip,t)
      for(const key of joints){
        const actual=pose.rotation(key,new Quaternion())
        const expected=new Quaternion(...frame.q[key])
        assert(actual.angleTo(expected)<.0001,clip.source.name+' '+key+' frame '+i)
      }
    }
  }finally{pose.dispose()}
})
test('Kinema IK / both bend directions, end of reach and a folded limb preserve upper and lower lengths',()=>{
  const root=new Vector3(0,1.4,0)
  for(const dir of [-1,1])for(const depth of [.04,.18,.38,.52]){
    const end=new Vector3(0,1.4,-depth)
    const mid=solveElbow(root,end,.279,.246,new Vector3(dir,-1,.2),new Vector3())
    assert(mid.x*dir>0)
    assert(Math.abs(root.distanceTo(mid)-.279)<1e-6)
    assert(Math.abs(mid.distanceTo(end)-.246)<1e-6)
  }
})
test('motion skeleton / walk, crouch, aim, circle and sprint stay finite with smooth head and arm transitions',()=>{
  const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  const avatar=createAvatar(bytes)
  const previous=new Map<string,Vector3>()
  const base={grounded:true,vertical:0,pitch:0,steer:0,ride:null,action:'free',held:null,charge:0,release:0,carry:null,locomotion:true,ground:{height:()=>0,rise:0}} as const
  let time=0,from=[0,0,0,0],high=0,low=0
  try{
    for(const dest of [[0,0,0,0],[1.46,0,0,0],[2.92,0,0,0],[5.7,0,0,0],[0,0,0,0],[0,0,1,0],[.75,0,1,0],[0,0,0,0],[0,0,0,1],[0,1.46,0,1],[-1.46,0,0,1],[0,-1.46,0,1]]){
      for(let i=1;i<=60;i++){
        const [speed,strafe,crouch,guard]=dest.map((x,k)=>from[k]+(x-from[k])*Math.min(1,i/20))
        avatar.update({...base,dt:1/60,time,speed,strafe,crouch,guard})
        const rig=avatar.rig
        for(const key of ['hip','handL','handR','footL','footR','kneeL','kneeR','head','elbowL','elbowR'] as const){
          const b=rig[key],p=previous.get(key)
          assert(Number.isFinite(b.position.lengthSq())&&Math.abs(b.quaternion.length()-1)<1e-4)
          const bound=key==='head'?.065:key.startsWith('hand')?.105:.165
          if(p)assert(p.distanceTo(b.position)<bound,JSON.stringify({time,key,delta:p.distanceTo(b.position)}))
          previous.set(key,b.position.clone())
        }
        if(!speed&&!strafe&&i===60){
          if(guard)assert(rig.handL.position.y>1.19&&rig.handR.position.y>1.19)
          else if(crouch===1)low=rig.head.position.y
          else high=rig.head.position.y
        }
        time+=1/60
      }
      from=dest
    }
    assert(high-low>.38&&high-low<.64)
  }finally{avatar.dispose()}
})
