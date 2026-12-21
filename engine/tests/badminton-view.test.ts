// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import type {Vec} from '../src/content/schema'
import {DT} from '../src/kernel/protocol'
import {createBadminton,badmintonStart,stepBadminton,swingBadminton} from '../src/systems/badminton'
import {badmintonCue} from '../src/systems/badmintonSound'
import {createAvatar} from '../src/view/avatar'
import {badmintonPose} from '../src/view/avatar/badminton'
import {BadmintonCamera} from '../src/view/badmintonCamera'
import {BadmintonView} from '../src/view/badminton'

const center:Vec=[13,1.73,-34]

test('a carried racket closes the fingers across a walk, a quiet stance and release',()=>{
  const model=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  const human=createAvatar(model)
  try{
    for(const speed of [0,1.87,3.88,0]){
      const pose=(right:number)=>{
        for(let i=0;i<12;i++)human.update({dt:DT,time:1+i*DT,action:'free',propGrip:{right,clearance:.11},
          yaw:0,speed,strafe:0,grounded:true,vertical:0,charge:0,release:0,steer:0,pitch:.08,carry:null,ride:null,held:null})
        const {handR,handL,tipsR,tipsL}=human.rig
        return [handR.quaternion.angleTo(tipsR.quaternion),handL.quaternion.angleTo(tipsL.quaternion)]
      }
      const closed=pose(1)
      assert(closed[0]>1.65,'a loaded palm must stay closed while walking')
      assert(closed[1]<1.62,'do not mirror the racket hand')
      const released=pose(0)
      assert(released[0]<closed[0]-.33,'fingers relax after putting the racket back')
    }
  }finally{human.dispose()}
})

test('real wrist rig meets the cork on both sides, including an overhead return and a low counter',()=>{
  const model=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  const b=createBadminton(center,0),a={...badmintonStart(center),v:[0,0,0] as Vec}
  const scene=new T.Scene(),human=createAvatar(model),match=new BadmintonView(scene,model,false)
  scene.add(human.root)
  human.root.position.fromArray(a.p)
  human.root.rotation.y=a.yaw
  const contacts:string[]=[]
  try{
    match.update(undefined,a,0,DT,human.root)
    assert(!scene.getObjectByName('badminton'),'Equipment should be built only when requested')
    for(let t=0;t<500&&b.phase!=='point';t++){
      if(t===26)swingBadminton(b,a,t,'clear')
      else if(b.ready&&b.phase==='flight')swingBadminton(b,a,t,'smash')
      const events=stepBadminton(b,a,t)
      human.update({dt:DT,time:t*DT,action:'free',badminton:badmintonPose(b,'player',t),
        yaw:a.yaw,speed:0,strafe:0,grounded:true,vertical:0,
        charge:0,release:0,steer:0,pitch:a.pitch,carry:null,ride:null,held:null})
      match.update(b,a,t,DT,human.root)
      if(t===25){
        const fingers=human.rig.tipsL.getWorldPosition(new T.Vector3())
        const skirt=new T.Vector3(...b.shuttle.p).add(new T.Vector3(-.027,.068,-.032))
        assert(fingers.distanceTo(skirt)<.025,'Fingers should touch the edge of the feather skirt')
      }
      for(const e of events){
        if(e.type!=='badminton.hit')continue
        const tools=scene.getObjectsByProperty('name','singles-racket')
        assert.equal(tools.length,2)
        const tool=tools[e.side==='player'?0:1]
        const carrier=e.side==='player'?human.root:scene.getObjectByName('singles-opponent')!
        const palm=carrier.getObjectByName('handR')!.localToWorld(new T.Vector3(-.028,-.073,0))
        assert(tool.getWorldPosition(new T.Vector3()).distanceTo(palm)<.002,'the handle belongs in the closed palm')
        const delta=tool.worldToLocal(new T.Vector3(...e.p)).sub(new T.Vector3(0,.476,0))
        assert(Math.abs(delta.z)<.022&&delta.length()<.075,
          e.side+' '+e.shot+' missed the string bed by '+delta.length()+' m')
        contacts.push(e.side+' '+e.shot)
      }
    }
    assert.deepEqual(contacts.slice(0,4),['player clear','opponent clear','player smash','opponent drop'])
    const kit=scene.getObjectByName('badminton')!
    match.update(undefined,a,501,DT,human.root)
    assert(!kit.visible,'No lingering equipment after the match')
    match.update(b,a,502,DT,human.root)
    assert.equal(scene.getObjectByName('badminton'),kit,'Reopening must reuse the same kit')
  }finally{match.dispose();human.dispose()}
  assert(!scene.getObjectByName('badminton'))
})

test('tracking lens preserves eye position and manual aiming, and releases on exit',()=>{
  const camera=new T.PerspectiveCamera(56,1.6),lens=new BadmintonCamera()
  const b=createBadminton(center,0),a=badmintonStart(center)
  const eye=new T.Vector3(...a.p).add(new T.Vector3(-5,3.3,.23))
  camera.position.copy(eye)
  const apply=(active:boolean)=>{
    camera.rotation.set(-.3,a.yaw,0,'YXZ')
    return lens.frame(camera,56,active?b:undefined,a,false,DT)
  }
  b.phase='flight';b.shuttle.p=[center[0],center[1]+6.7,center[2]]
  for(let i=0;i<45;i++)apply(true)
  assert(camera.rotation.x>-.19&&apply(true)>60)
  assert(camera.position.equals(eye))
  assert.deepEqual(a,badmintonStart(center))
  for(let i=0;i<180;i++)apply(false)
  assert.equal(apply(false),56)
  assert.equal(camera.rotation.y,a.yaw)
  a.yaw+=Math.PI
  assert.equal(apply(true),56)
})

test('shuttle and string cues keep contact direction, speed and seeded tuning on replay',()=>{
  const w={eye:[0,1.62,0] as Vec,actor:{yaw:-Math.PI/2}}
  const hit={id:8,tick:4,type:'badminton.hit',subject:'player',origin:'physics' as const}
  const sound=(z:number,speed:number,shot:string)=>badmintonCue(w,{...hit,data:{p:[1.2,1.4,z],speed,shot,side:'player'}})!
  const hard=sound(1,34,'smash'),soft=sound(-1,7,'drop')
  assert(hard.pan>0&&soft.pan<0&&hard.distance===soft.distance)
  assert(hard.parts.some(p=>p.kind==='noise')&&hard.parts.some(p=>p.kind==='tone'))
  assert(hard.parts[2].level>soft.parts[2].level*1.7)
  assert.deepEqual(hard,sound(1,34,'smash'))
  assert.equal(badmintonCue(w,{...hit,data:{p:[0,NaN,0]}}),undefined)
  assert.equal(badmintonCue(w,{...hit,type:'badminton.point',data:{p:[1,1,0]}}),undefined)
})
