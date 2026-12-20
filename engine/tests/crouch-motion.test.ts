// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Scene,Vector3,type SkinnedMesh} from 'three'
import type {Vec} from '../src/content/schema'
import {DT} from '../src/kernel/protocol'
import {boundPose,feet,flight,land,push} from '../src/systems/community/bound'
import type {Person} from '../src/systems/community/state'
import {palmSockets,type PalmTool} from '../src/systems/palmSockets'
import {footSpeed} from '../src/systems/pace'
import {lowEye} from '../src/systems/stance'
import {openingStride,stride} from '../src/systems/stride'
import {handheldPose} from '../src/systems/toolPose'
import {createAvatar} from '../src/view/avatar'
import {soleHeight} from '../src/view/avatar/ground'
import {anatomy} from '../src/view/avatar/identity'
import {ParticipantView,type Participant} from '../src/view/participants'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const sides=['L','R'] as const
const depth=.93
const half=Math.SQRT1_2
const courses=[[0,-1],[0,1],[1,0],[-1,0],[half,-half],[-half,half],[half,half],[-half,-half]]
const pitch=(from:Vector3,to:Vector3)=>Math.atan2(from.z-to.z,to.y-from.y)
const role:Participant={id:'guard',team:'jade',toy:'kit.wave',outfit:'court',p:[0,0,0],
  velocity:[0,0,0],pitch:-.08,yaw:0,focus:0,floor:()=>0}
function squad(){
  const scene=new Scene(),player=createAvatar(data),view=new ParticipantView(scene,player,true,undefined,undefined,rackEntities)
  let tick=0
  function sample(row:Participant){
    view.update([row.p[0],0,row.p[2]+2],++tick,DT,[row])
    const root=scene.getObjectByName('participant:'+row.id)!
    const skin=root.getObjectByName('participant-skin') as SkinnedMesh
    return {root,joint:(name:string)=>skin.skeleton.getBoneByName(name)!}
  }
  return {sample,dispose(){view.dispose();player.dispose()}}
}

test('cover / sit back over both feet, open the ribs and keep the launcher on the physical height',()=>{
  const actors=squad()
  try{
    for(const toy of ['kit.toy','kit.wave','kit.sun'] as const){
      const row={...role,id:'keeper-'+toy,toy}
      const {root,joint}=actors.sample(row)
      const head=joint('head'),neck=joint('neck'),chest=joint('thorax'),hip=joint('hip')
      const prop=root.getObjectByName('participant:'+toy)!
      const anchors=sides.map(side=>joint('foot'+side).position.clone())
      const start=head.position.y,high=prop.position.y
      for(let i=1;i<78;i++){
        const crouch=Math.min(depth,3.65*DT*Math.min(i,78-i)),last=head.position.y
        actors.sample({...row,crouch})
        assert(Math.abs(head.position.y-last)<.023,toy+' vertical pop')
        assert(Math.abs(prop.position.y-high+.35*crouch)<.003,toy+' sight height')
        for(const [n,k] of sides.entries()){
          const foot=joint('foot'+k),knee=joint('knee'+k)
          assert(foot.position.distanceTo(anchors[n])<.002,toy+' shifted support')
          const shin=knee.position.clone().sub(foot.position)
          assert(shin.angleTo(new Vector3(0,1,0).applyQuaternion(foot.quaternion))<.86,toy+' folded ankle')
          assert(joint('arm'+k).scale.y<1.015,toy+' stretched arm')
        }
        if(crouch!==depth)continue
        assert(Math.abs(head.position.y-start+.35*depth)<.032)
        assert(hip.position.z>.135)
        const ribs=pitch(chest.position,neck.position),waist=pitch(hip.position,chest.position)
        assert(ribs>.18&&ribs<.37&&waist-ribs>.16,toy+' collapsed trunk')
      }
    }
  }finally{actors.dispose()}
})

test('cover / travel and ease out of a cut without carrying a planted sole along the ground',()=>{
  const actors=squad(),speed=footSpeed(false,1)
  try{
    for(const [x,z] of courses){
      const row={...role,id:'guard'+x+','+z,crouch:depth}
      const p:Vec=[0,0,0]
      let phase=openingStride([x,0,z],0),drift=0
      const prior=sides.map(()=>({heel:new Vector3(),toe:new Vector3(),on:false,count:0,load:0}))
      for(let i=0;i<268;i++){
        const rate=speed*Math.min(1,Math.max(0,(i-36)/12))
        const velocity:Vec=[x*rate,0,z*rate]
        phase=stride(phase,rate,velocity,0,depth).phase
        p[0]+=DT*velocity[0];p[2]+=DT*velocity[2]
        const {root,joint}=actors.sample({...row,velocity,p,stride:phase})
        if(i<110)continue
        const feet=sides.map(k=>joint('foot'+k))
        const gaps=feet.map(f=>f.position.y-soleHeight(anatomy.ankle,f.rotation.x))
        for(const [n,f] of feet.entries()){
          const last=prior[n],on=gaps[n]<.008
          if(on&&gaps[1-n]>.012){last.load+=joint('hip').position.x;last.count++}
          const patch=(d:number)=>new Vector3(0,-anatomy.ankle,d).applyQuaternion(f.quaternion)
            .add(f.position).applyQuaternion(root.quaternion).add(root.position)
          const toe=patch(-.236),heel=patch(.054)
          if(last.on&&on){
            const travel=(u:Vector3,v:Vector3)=>Math.hypot(u.x-v.x,u.z-v.z)
            drift=Math.max(drift,Math.min(travel(toe,last.toe),travel(heel,last.heel)))
          }
          last.toe.copy(toe);last.heel.copy(heel);last.on=on
        }
      }
      assert(drift<.011,row.id+' slipped '+drift)
      for(const [n,foot] of prior.entries()){
        assert(foot.count>6&&foot.load*(n?1:-1)/foot.count>.017,row.id+' unloaded support')
      }
    }
  }finally{actors.dispose()}
})

for(const crouchRoom of [0,1])test('low walk / '+(crouchRoom?'open':'under cover')+' keeps the elbow off the returning knee',()=>{
  const actor=createAvatar(data),r=actor.rig
  const speed=footSpeed(false,1),pitchAngle=-.1
  let tick=0
  try{
    for(const side of [0,-1,1]){
      const pose=handheldPose('blaster',pitchAngle,1,1,1)
      pose.p[0]*=side
      const tool:PalmTool={kind:'blaster',primarySide:side<0?'left':'right',...pose,...palmSockets('blaster',[.108,.238,.414])}
      for(const [x,z] of courses){
        let phase=openingStride([x,0,z],0),rest=0
        for(let i=0;i<218;i++){
          const rate=speed*Math.max(0,Math.min(1,(i-60)/12,(198-i)/12))
          phase=stride(phase,rate,[x*rate,0,z*rate],0,1).phase
          actor.update({time:tick++*DT,dt:DT,crouch:1,crouchRoom,speed:-z*rate,strafe:x*rate,stridePhase:phase,
            grounded:true,vertical:0,action:side?'carry':'free',pitch:pitchAngle,charge:0,steer:0,release:0,
            held:side?{id:'toy',round:false,halfWidth:.054,mass:.39}:null,tool:side?tool:undefined,
            carry:side?pose.p:null,ride:null,ground:{height:()=>0,rise:0}})
          if(i===59)rest=r.hip.position.y
          if(i<120||i>186)continue
          const spine=pitch(r.spine.position,r.thorax.position),ribs=pitch(r.thorax.position,r.neck.position)
          assert(spine-ribs>.18&&ribs<.77)
          assert(Math.abs(r.head.position.y+.082-lowEye-.13*crouchRoom)<.019)
          // Open stance starts higher, so the stride needs less extra lift.
          assert(r.hip.position.y-rest>(crouchRoom?.021:.036))
          const k=side<0?'R':'L',knee=r[`knee${k}`].position
          assert(knee.distanceTo(r[`elbow${k}`].position)>.138,JSON.stringify({side,x,z,i}))
          assert(knee.distanceTo(r[`hand${k}`].position)>.138)
        }
      }
    }
  }finally{actor.dispose()}
})

test('cover / a low round dodge unloads the feet and returns to the same stance',()=>{
  const actors=squad()
  try{
    for(const lead of [-1,1] as const){
      const m:Person={p:[0,0,0],v:[0,0,0],pitch:0,yaw:0,intent:'cover',reason:'dodge',
        since:0,step:0,restUntil:0,chats:0,jump:{at:0,lead,cause:1}}
      const row={...role,id:'dodge'+lead}
      const {joint}=actors.sample(row)
      const start=joint('head').position.y
      const marks=sides.map(k=>joint('foot'+k).position.clone())
      for(let t=0;t<=push+flight+land;t++){
        const travel=feet(m,t),bound=boundPose(m,t)
        const {root}=actors.sample({...row,p:travel,bound})
        assert.equal(root.position.y,travel[1])
        if(t===push+flight/2){
          for(const side of sides){
            const foot=joint('foot'+side)
            assert(foot.position.y-soleHeight(anatomy.ankle,foot.rotation.x)>.04)
          }
        }
      }
      assert(Math.abs(joint('head').position.y-start)<.008)
      for(const [n,k] of sides.entries())assert(joint('foot'+k).position.distanceTo(marks[n])<.003)
    }
  }finally{actors.dispose()}
})

test('cover / settle into clearance without moving the sights or bowing both knees outside the shoes',()=>{
  const actors=squad()
  try{
    for(const toy of ['kit.toy','kit.wave','kit.sun'] as const){
      const row={...role,id:'clearance-'+toy,toy,crouch:1,focus:1}
      const {root,joint}=actors.sample(row)
      for(let t=0;t<90;t++)actors.sample(row)
      const feet=sides.map(k=>joint('foot'+k).position.clone())
      const hip=joint('hip').position,open=hip.y
      const item=root.getObjectByName('participant:'+toy)!
      const line=item.position.clone()
      assert(open>.58&&open<.62)
      for(let tick=0;tick<=72;tick++){
        const crouchRoom=(1+Math.cos(tick*Math.PI/36))*.5,prev=hip.y
        actors.sample({...row,crouchRoom})
        assert(Math.abs(hip.y-prev)<.008)
        assert(Math.abs(hip.y-open+.13*(1-crouchRoom))<.007)
        assert(item.position.distanceTo(line)<.005)
        for(const [i,k] of sides.entries()){
          const foot=joint('foot'+k).position,knee=joint('knee'+k).position
          assert(foot.distanceTo(feet[i])<.002)
          assert(Math.abs(knee.x-foot.x)<.066)
          assert(joint('arm'+k).scale.y<1.02)
        }
      }
    }
  }finally{actors.dispose()}
})
