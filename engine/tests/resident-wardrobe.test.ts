// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Scene,SkinnedMesh,type MeshStandardMaterial,type Object3D,type WebGLRenderer} from 'three'
import {DT} from '../src/kernel/protocol'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,type Participant} from '../src/view/participants'
import {ResidentView} from '../src/view/residents'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const near=[0,0,-2] as const,far=[0,0,-19] as const
const ning:Participant={id:'town.ning',face:'ning',p:[0,0,0],yaw:0,pitch:0,team:'none',velocity:[0,0,0],outfit:'varsity'}
const he:Participant={...ning,id:'town.he',face:'he',p:[1,0,0]}

function uniform(root:Object3D,track:boolean){
  const visible=(name:string)=>!!root.getObjectByName(name)?.visible
  assert.equal(visible('court-band'),track)
  assert.equal(visible('team-cap'),!track)
  for(const name of ['court-wrap','court-right'])assert(!visible(name),'wristbands must not clip the jacket')
  const skin=(root.getObjectByName('resident-skin')??root.getObjectByName('participant-skin')) as SkinnedMesh
  const material=skin.material as MeshStandardMaterial
  const shader={vertexShader:'',fragmentShader:'',uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  assert.equal(shader.uniforms.collection.value,track?4:2)
  return skin
}

test('residents / keep the same build, face texture and distinct headwear across detail levels',()=>{
  const scene=new Scene(),player=createAvatar(data),view=new ResidentView(scene,player,true,[ning,he])
  try{
    for(const [tick,p] of [near,far,near].entries()){
      view.update(p,tick,DT)
      const a=scene.getObjectByName('resident:'+he.id)!,b=scene.getObjectByName('resident:'+ning.id)!
      const track=uniform(a,true),varsity=uniform(b,false)
      assert.equal(track.geometry,varsity.geometry)
      assert.equal((track.material as MeshStandardMaterial).map,(varsity.material as MeshStandardMaterial).map)
      assert.deepEqual(a.scale,b.scale)
    }
  }finally{view.dispose();player.dispose()}
})

test('participants / reuse one slot for handover and restore the ordinary uniform without leaking trim',()=>{
  const scene=new Scene(),player=createAvatar(data),view=new ParticipantView(scene,player,true)
  try{
    view.update(near,1,DT,[ning])
    const root=scene.getObjectByName('participant:'+ning.id)!,skin=uniform(root,false)
    const scale=root.scale.clone()
    let tick=1
    function check(row:Participant,track:boolean,p:typeof near|typeof far=near){
      view.update(p,++tick,DT,[row])
      assert.equal(scene.getObjectByName('participant:'+row.id),root)
      assert.equal(uniform(root,track),skin)
      assert.deepEqual(root.scale,scale)
    }
    check({...he,receiving:[1,.95,.32],returnBall:.62},true)
    check(he,true,far)
    check(ning,false,far)
    check({...he,camo:true},false)
    check(he,true)
    check(ning,false)
    assert(root.getObjectByName('knit-left')?.visible)
  }finally{view.dispose();player.dispose()}
})
