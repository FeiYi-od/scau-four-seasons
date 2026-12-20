// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Scene,SkinnedMesh,Vector3,type MeshStandardMaterial,type WebGLRenderer} from 'three'
import {clamp,forward,wave} from '../src/kernel/math'
import {DT,HZ} from '../src/kernel/protocol'
import {createAvatar} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'
import {ParticipantView,type Participant} from '../src/view/participants'
import {ResidentView} from '../src/view/residents'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const speaker:Participant={id:'host',p:[0,0,0],yaw:0,pitch:0,velocity:[0,0,0],team:'none',outfit:'varsity',observing:true}
const near=[0,0,-1.65] as const
function setup(){
  const scene=new Scene(),player=createAvatar(data),view=new ParticipantView(scene,player,true)
  view.update(near,0,DT,[speaker])
  const root=scene.getObjectByName('participant:host')!
  const skin=root.getObjectByName('participant-skin') as SkinnedMesh
  const material=skin.material as MeshStandardMaterial
  const shader={vertexShader:'',fragmentShader:'',uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  return {view,root,joint:(key:string)=>skin.skeleton.getBoneByName(key)!,eyes:shader.uniforms.gaze.value as Vector3,
    dispose(){view.dispose();player.dispose()}}
}

test('dialogue / carry the raised palm through quick replies and give a reused slot back its own pose',()=>{
  const {view,joint,dispose}=setup()
  try{
    for(const first of ['speak','invite'] as const){
      const old=['L','R'].map(k=>joint('hand'+k).position.clone())
      let raised=false,lowered=false,mouth=0
      for(let n=1;n<=328;n++){
        const start=n<92?1:n<244?92:244
        view.update(near,n,DT,[{...speaker,wave:(n-start)/HZ,gesture:n<92?first:'speak'}])
        for(const [i,k] of ['L','R'].entries()){
          const arm=joint('arm'+k),fore=joint('sleeve'+k),hand=joint('hand'+k)
          if(n>1)assert(hand.position.distanceTo(old[i])<.045,first+' snapped at '+n)
          assert(Math.abs(arm.position.distanceTo(fore.position)-anatomy.arm*arm.scale.y)<1e-6)
          assert(Math.abs(hand.position.distanceTo(fore.position)-anatomy.sleeve*fore.scale.y)<1e-6)
          assert(hand.position.distanceTo(joint('wrist'+k).position)<1e-6)
          old[i].copy(hand.position)
        }
        const open=joint('head').userData.expression.w
        assert(Math.abs(open-mouth)<.16,'jaw snapped at '+n)
        mouth=open
        if(n===91)raised=joint('handR').position.y>(first==='invite'?1.4:1.04)
        if(n>100&&joint('handR').position.y<.98)lowered=true
      }
      assert(raised&&lowered)
    }
    view.update(near,329,DT,[{...speaker,wave:0,gesture:'speak'}])
    view.update(near,330,DT,[{...speaker,id:'someone-else'}])
    assert(joint('handR').position.y<.96)
    assert.equal(joint('head').userData.expression.w,0)
  }finally{dispose()}
})

test('dialogue / the gaze reaches the listener from either shoulder and still dips to inspect a photograph',()=>{
  const {view,root,joint,eyes,dispose}=setup()
  try{
    const face=()=>new Vector3(0,0,-1).applyQuaternion(joint('head').quaternion)
    for(const s of [-1,1]){
      const target=s*2.44,observer=forward(target).map(n=>n*1.65) as [number,number,number]
      for(let i=1;i<=108;i++){
        const yaw=s*Math.min(Math.abs(target),2.65*i*DT)
        const age=i<57?i:i-57
        view.update(observer,i,DT,[{...speaker,gesture:'speak',wave:age*DT,yaw,headYaw:clamp(target-yaw,-.72,.72)}])
        if(i<48)continue
        const d=face(),actual=root.rotation.y+Math.atan2(-d.x,-d.z)+eyes.x
        assert(Math.abs(wave(actual-target))<.15,'missed listener at '+i)
      }
    }
    view.update(near,201,DT,[{...speaker,gesture:'speak',wave:.94,pitch:-.25}])
    assert(face().y<-.13)
  }finally{dispose()}
})

test('dialogue / an anchored speaker articulates a new line without waiting to disconnect',()=>{
  const scene=new Scene(),player=createAvatar(data)
  const view=new ResidentView(scene,player,true,[{...speaker,outfit:'trail'}])
  const state={host:{p:[0,0,0] as [number,number,number],v:[0,0,0] as [number,number,number],yaw:0,wave:0}}
  try{
    let lip=0
    for(let i=0;i<610;i++){
      if(i===281)state.host.wave=i
      view.update(near,i,DT,speaker.id,state)
      if(i>412)lip=Math.max(lip,scene.getObjectByName('head')!.userData.expression.w)
    }
    assert(lip>.7)
  }finally{view.dispose();player.dispose()}
})

test('dialogue / a turning guide keeps pointing through the rear meridian',()=>{
  const {view,joint,dispose}=setup()
  try{
    const palm=joint('handL').position.clone()
    for(let i=1;i<112;i++){
      const guide=i>=21,yaw=-Math.min(2.44,2.65*i*DT)
      view.update(near,i,DT,[{...speaker,yaw,gesture:guide?'guide':'speak',wave:(guide?i-21:i)*DT,guideYaw:1.21}])
      const hand=joint('handL').position
      assert(hand.distanceTo(palm)<.085,'arm reversed at '+i)
      if(i===70)assert(joint('fingersL').userData.point>.95)
      palm.copy(hand)
    }
  }finally{dispose()}
})
