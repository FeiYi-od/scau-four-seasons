// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Scene,SkinnedMesh,Vector3} from 'three'
import kit from '../content/packs/campus.kit.json'
import type {Entity,Vec} from '../src/content/schema'
import {wave} from '../src/kernel/math'
import {DT} from '../src/kernel/protocol'
import {stride} from '../src/systems/stride'
import {carryPose} from '../src/systems/toolPose'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,type Participant} from '../src/view/participants'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const up=new Vector3(0,1,0)
const tools=['kit.wave','kit.toy','kit.sun'] as const
function stage(){
  const scene=new Scene(),player=createAvatar(data),view=new ParticipantView(scene,player,true,undefined,undefined,rackEntities)
  const row:Participant={id:'tester',team:'amber',toy:tools[0],outfit:'court',
    p:[0,0,0],pitch:-.13,yaw:0,velocity:[0,0,0],focus:0}
  function sample(tick:number,r:Participant,distance:number,step=1){
    view.update([r.p[0],r.p[1],r.p[2]+distance],tick,step*DT,[r])
    const body=scene.getObjectByName('participant:'+r.id)!
    const item=body.getObjectByName('participant:'+r.toy)!
    const rig=(body.getObjectByName('participant-skin') as SkinnedMesh).skeleton
    return {item,body,bone:(name:string)=>rig.getBoneByName(name)!}
  }
  return {sample,row,close(){view.dispose();player.dispose()}}
}

test('field motion / turn into the run, watch the target, then plant and raise both hands on the actual sight',()=>{
  const {sample,row,close}=stage()
  try{
    for(const step of [1,3])for(const toy of tools)for(const side of [-1,1]){
      let last=0,phase=.25
      const p:Vec=[0,0,0],d=step===1?17:2,move:Vec=[side*2.63,0,0]
      for(let t=0;t<=153;t++){
        const running=t>=6&&t<105,sight=t>=111,fire=t>=136?(t-136)*DT:undefined
        const velocity:Vec=running?move:[0,0,0]
        if(running){p[0]+=velocity[0]*DT;phase=stride(phase,2.63,velocity,0).phase}
        if(t%step)continue
        const yaw=side*Math.min(.46,Math.max(0,t-111)*.039)
        const r={...row,p,yaw,toy,velocity,stride:phase,focus:sight?1:.48,fire}
        const {body,item,bone}=sample(t,r,d,step)
        assert.equal(body.position.x,p[0])
        assert.ok(Math.abs(wave(body.rotation.y-last))<6.2*step*DT)
        last=body.rotation.y
        for(const k of ['armL','armR'])assert.ok(bone(k).scale.y<1.01)
        if(t>56&&t<102){
          assert.ok(side*last<-.83,'pelvis should open into the travel direction')
          assert.ok(Math.abs(wave(last+bone('head').rotation.y))<.26,'look where the target was seen')
          assert.ok(new Vector3(0,0,-1).applyQuaternion(item.quaternion).y<-.45,'carry below sight')
          assert.ok(bone('head').position.y-item.position.y>.31)
        }
        if(t>=136){
          const e=kit.entities.find(a=>a.id===toy) as Entity
          const real=carryPose(e,'right',false,r.pitch,fire!,1,0)
          const pose=new Quaternion().setFromAxisAngle(up,yaw)
          assert.ok(item.position.clone().applyQuaternion(body.quaternion)
            .distanceTo(new Vector3(...real.p).applyQuaternion(pose))<1e-6)
          assert.ok(body.quaternion.clone().multiply(item.quaternion)
            .angleTo(pose.multiply(new Quaternion(...real.q)))<1e-6)
        }
      }
    }
  }finally{close()}
})

test('field motion / a distant stationary turn does not skip the release or drag the head down at the last contact',()=>{
  const {sample,row,close}=stage()
  try{
    let y=0
    for(let t=0;t<107;t++){
      const yaw=wave(2.3+Math.min(38,t)*.06+(t>=66?.006:0))
      const r={...row,yaw,stride:.892,focus:t<27?.48:1,fire:t>=66?(t-66)*DT:undefined}
      const {body,bone,item}=sample(t,r,17)
      const current=bone('head').position.y
      if(t)assert.ok(Math.abs(current-y)<.024,'vertical pop at '+t)
      if(t===66){
        const e=kit.entities.find(a=>a.id===r.toy) as Entity
        const expected=carryPose(e,'right',false,r.pitch,0,1,0)
        assert.ok(Math.abs(wave(body.rotation.y-yaw))<1e-6)
        assert.ok(item.position.distanceTo(new Vector3(...expected.p))<1e-6)
      }
      y=current
    }
  }finally{close()}
})

test('field motion / revisiting a detail after recoil reuses the model without drifting the moving parts',()=>{
  const {sample,row,close}=stage()
  try{
    const item=sample(0,row,2).item,model=item.children[0]
    const button=item.getObjectByName('ToyButton')!,rest=button.position.clone()
    for(let i=1;i<35;i+=3){
      sample(i,{...row,fire:.03},2)
      assert.ok(button.position.distanceTo(rest)>.002)
      sample(i+1,row,19)
      assert.notEqual(item.children[0],model)
      sample(i+2,row,2)
      assert.equal(item.children[0],model)
      assert.ok(button.position.distanceTo(rest)<1e-7)
    }
  }finally{close()}
})
