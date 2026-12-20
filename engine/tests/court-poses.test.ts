// SPDX-License-Identifier: MIT
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Scene,Vector3,type MeshStandardMaterial,type SkinnedMesh} from 'three'
import {DT,HZ} from '../src/kernel/protocol'
import {pickupAt,releaseAt,returnBallPoint} from '../src/systems/returnBallPath'
import {createAvatar} from '../src/view/avatar'
import {anatomy as size} from '../src/view/avatar/identity'
import type {CourtCue} from '../src/view/courtPose'
import {ParticipantView,type Participant} from '../src/view/participants'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const athlete:Participant={id:'coach',p:[0,0,0],velocity:[0,0,0],outfit:'court',team:'none',
  yaw:0,pitch:0,observing:false,headYaw:0}
function setup(t:TestContext,compact=false){
  const scene=new Scene(),player=createAvatar(data)
  const view=new ParticipantView(scene,player,compact)
  t.after(()=>{view.dispose();player.dispose()})
  let tick=0
  const row=(actor:Participant,steps=1)=>{
    view.update([2,0,-1],tick+=steps,steps*DT,[actor])
    return scene.getObjectByName('participant:'+actor.id)!
  }
  const root=row(athlete)
  const bone=(id:string)=>(root.getObjectByName('participant-skin') as SkinnedMesh).skeleton.getBoneByName(id)!
  const at=(id:string)=>bone(id).position.clone()
  const dir=(id:string)=>new Vector3(0,-1,0).applyQuaternion(bone(id).quaternion)
  const palm=()=>new Vector3(-1,0,0).applyQuaternion(bone('handR').quaternion)
  const cue=(kind:CourtCue['kind'],age:number,steps=1)=>row({...athlete,coach:{kind,age}},steps)
  return {at,dir,palm,root,row,bone,cue}
}

test('court / set the elbow over planted feet, extend and snap the shooting wrist after the guide hand releases',t=>{
  const {cue,at,dir,palm,root}=setup(t)
  const right=at('footR'),left=at('footL'),hip=at('hip')
  let hand=at('handR')
  for(let n=0;n<=230;n++){
    cue('demo',n/HZ)
    assert.deepEqual(root.position.toArray(),athlete.p)
    assert(at('footR').distanceTo(right)<.002&&at('footL').distanceTo(left)<.002)
    assert(hand.distanceTo(at('handR'))<.043)
    hand=at('handR')
    for(const k of ['L','R']){
      const elbow=at('sleeve'+k)
      assert(Math.abs(elbow.distanceTo(at('arm'+k))-size.arm)<.003)
      assert(Math.abs(elbow.distanceTo(at('hand'+k))-size.sleeve)<.003)
      assert(dir('wrist'+k).angleTo(dir('sleeve'+k))<.001)
      assert(dir('hand'+k).angleTo(dir('sleeve'+k))<1.31)
    }
    if(n===75)assert(hip.y-at('hip').y>.1)
    if(n===90){
      assert(dir('sleeveR').y>.96&&palm().y>.36&&palm().z<-.75)
      assert(hand.y>1.46&&hand.distanceTo(at('handL'))>.24)
    }
    if(n===111)assert(hand.y>1.83&&dir('handR').y>.78&&hand.x-at('handL').x>.33)
    if(n===140){
      assert(hand.y>1.83&&dir('armR').angleTo(dir('sleeveR'))<.23)
      assert(dir('tipsR').y<-.32&&dir('tipsR').z<-.73&&palm().y<-.9)
      assert(hand.y-at('handL').y>.38)
    }
  }
  assert(hand.y<.94&&at('handL').y<.94)
})

test('court / a live shot interrupts any phase without rolling a wrist backwards or swinging through the head',t=>{
  const {cue,at,dir,row,bone}=setup(t,true)
  for(let start=30;start<220;start+=5){
    cue('demo',start/HZ,HZ)
    let hand=at('handR')
    for(let n=0;n<=56;n++){
      row({...athlete,pitch:.61,headYaw:.53,coach:{kind:'watch',age:n/HZ}})
      assert(dir('handR').angleTo(dir('sleeveR'))<1.31)
      assert(hand.distanceTo(at('handR'))<.074)
      hand=at('handR')
      assert(hand.z<.11&&hand.distanceTo(at('head'))>.19)
    }
    assert(hand.y<1.02&&hand.z<-.14)
    const sight=new Vector3(0,0,-1).applyQuaternion(bone('head').quaternion)
    assert(sight.x<-.33&&sight.y>.32)
  }
})

test('court / an open greeting, a nod with a fist, a palm-up retry and the original two-hand return',t=>{
  const {cue,at,dir,palm,row,bone}=setup(t)
  cue('greet',.61,HZ)
  assert(at('handR').y>1.42&&palm().z<-.9&&dir('handR').y>.78)
  cue('made',.47,HZ)
  assert(at('handR').y>1.25&&dir('handR').angleTo(dir('fingersR'))>.8&&dir('head').z>.12)
  cue('retry',.79,HZ)
  assert(at('handR').z<-.33&&palm().y>.65&&dir('handR').angleTo(dir('fingersR'))<.3)
  cue('retry',1.62,HZ)
  assert(at('handR').y<.95)
  for(const pass of [pickupAt,.48,.61,releaseAt]){
    row({...athlete,returnBall:pass,coach:{kind:'demo',age:1.43}})
    const centre=new Vector3(...returnBallPoint(pass))
    for(const k of ['L','R']){
      const pad=bone('hand'+k).localToWorld(new Vector3(0,-.078,0))
      assert(Math.abs(pad.distanceTo(centre)-.145)<.003)
    }
  }
})

test('court / the existing headband and cuffs use one private tint that resets on pool reassignment',t=>{
  const {root,row,cue}=setup(t)
  const trim=(name:string)=>(root.getObjectByName(name) as Mesh).material as MeshStandardMaterial
  const band=trim('court-band'),before=band.color.getHex()
  const pieces:Mesh[]=[]
  root.traverse(o=>{if(o instanceof Mesh)pieces.push(o)})
  cue('idle',0)
  assert.equal(trim('court-right'),band)
  assert.equal(trim('court-wrap'),band)
  assert.notEqual(band.color.getHex(),before)
  assert.equal(row({...athlete,id:'next'}),root)
  assert.equal(trim('court-band'),band)
  assert.equal(band.color.getHex(),before)
  root.traverse(o=>{if(o instanceof Mesh)assert(pieces.includes(o))})
})
