// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Scene,SkinnedMesh,Vector3,type MeshStandardMaterial} from 'three'
import {createAvatar} from '../src/view/avatar'
import {ResidentView,type Resident} from '../src/view/residents'
import {DT,HZ} from '../src/kernel/protocol'
import type {Vec} from '../src/content/schema'
import {anatomy} from '../src/view/avatar/identity'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const rows=[
  {id:'one',outfit:'court',p:[0,0,0],yaw:0},
  {id:'two',outfit:'varsity',p:[1,.06,0],yaw:.31},
  {id:'three',outfit:'trail',p:[-1,0,0],yaw:-.25}
] as const satisfies readonly Resident[]
const near=[0,0,-2] as const
function fixture(compact=false,count=3){
  const scene=new Scene(),player=createAvatar(data)
  const view=new ResidentView(scene,player,compact,rows.slice(0,count))
  const root=(id:string)=>scene.getObjectByName('resident:'+id)!
  const body=(id='one')=>root(id).getObjectByName('resident-skin') as SkinnedMesh
  const joint=(name:string,id='one')=>body(id).skeleton.getBoneByName(name)!
  return {scene,view,player,root,body,joint,dispose(){view.dispose();player.dispose()}}
}

test('residents / one full skin independent of player cuts, props, materials, bones and disposal',()=>{
  const {player,view,body,scene,root,dispose}=fixture()
  try{
    player.setOutfit('weave');player.setLine(true);player.setMask(true);player.firstPerson(true)
    const hero=player.rig.hip.parent as SkinnedMesh
    const range=hero.geometry.drawRange.count
    assert(range<hero.geometry.index!.count)
    player.rig.handR.position.set(17,3,1)
    view.update(near,0,0)
    scene.updateMatrixWorld(true)
    const skin=body()
    assert.notEqual(skin.geometry,hero.geometry)
    assert.notEqual(skin.geometry.index!.array,hero.geometry.index!.array)
    assert.equal(skin.geometry.drawRange.count,hero.geometry.index!.count)
    assert.equal(skin.geometry,body('two').geometry)
    assert.equal(skin.geometry,body('three').geometry)
    assert.equal(new Set(rows.map(r=>root(r.id).scale.y)).size,3)
    assert(root('one').getObjectByName('court-band')?.visible)
    assert(root('two').getObjectByName('team-cap')?.visible)
    assert(root('three').getObjectByName('reading-glasses')?.visible)
    assert(root('three').getObjectByName('travel')?.visible)
    for(const r of rows){
      const mesh=body(r.id)
      assert.deepEqual(root(r.id).position.toArray(),r.p)
      assert.equal(root(r.id).rotation.y,r.yaw)
      assert.equal(root(r.id).getObjectByName('wrist-launcher'),undefined)
      assert.equal(root(r.id).getObjectByName('phone')!.children.length,0)
      assert.notEqual(mesh.material,hero.material)
      assert.notEqual(mesh.customDepthMaterial,hero.customDepthMaterial)
      assert.equal((mesh.material as MeshStandardMaterial).map,(hero.material as MeshStandardMaterial).map)
      mesh.skeleton.bones.forEach((bone,i)=>{
        assert.notEqual(bone,hero.skeleton.bones[i])
        assert.notEqual(mesh.skeleton.boneInverses[i],hero.skeleton.boneInverses[i])
        assert(bone.matrixWorld.elements.every(Number.isFinite),bone.name)
      })
      mesh.computeBoundingBox()
      assert(Math.abs(mesh.boundingBox!.min.y)<.001)
      assert(mesh.boundingBox!.max.y>1.7)
    }
    assert.notEqual(body('two').skeleton.bones[2],skin.skeleton.bones[2])
    assert.notEqual(body('two').material,skin.material)
    assert.equal(hero.geometry.drawRange.count,range)
    assert.deepEqual(player.rig.handR.position.toArray(),[17,3,1])
    player.firstPerson(false);player.setMask(false);player.setModel('kite')
    assert.equal(skin.geometry.drawRange.count,hero.geometry.index!.count)
    let released=0,shared=0
    skin.geometry.addEventListener('dispose',()=>released++)
    skin.skeleton.computeBoneTexture()
    skin.skeleton.boneTexture!.addEventListener('dispose',()=>released++)
    ;(skin.material as MeshStandardMaterial).addEventListener('dispose',()=>released++)
    ;(hero.material as MeshStandardMaterial).map!.addEventListener('dispose',()=>shared++)
    hero.geometry.addEventListener('dispose',()=>shared++)
    view.dispose();view.dispose();view.update(near,1,DT)
    assert.equal(released,3);assert.equal(shared,0);assert.equal(scene.children.length,0)
  }finally{dispose()}
})

test('residents / planted idle, limited gaze, one continuous wave, nod, pause and rewind',()=>{
  const {view,joint,dispose}=fixture()
  try{
    view.update(near,0,DT)
    const sole=joint('footL').position.clone()
    const ys:number[]=[],xs:number[]=[]
    const direction=()=>new Vector3(0,0,-1).applyQuaternion(joint('head').quaternion)
    for(let tick=1;tick<=4*HZ;tick++){
      view.update(near,tick,DT)
      assert(joint('footL').position.equals(sole))
      ys.push(joint('thorax').position.y)
    }
    const span=(values:number[])=>Math.max(...values)-Math.min(...values)
    assert(span(ys)>.006&&span(ys)<.012)
    const start=4*HZ
    for(let i=0;i<=3*HZ;i++){
      view.update([1.35,0,-1.2],start+i,DT,'one')
      const hand=joint('handR').position,elbow=joint('elbowR').position
      assert(Math.abs(elbow.distanceTo(joint('armR').position)-anatomy.arm)<1e-6)
      assert(Math.abs(hand.distanceTo(elbow)-anatomy.sleeve)<1e-6)
      if(i>55&&i<100){
        assert(hand.y>1.39)
        xs.push(joint('tipsR').position.x)
        assert(joint('tipsR').position.distanceTo(joint('indexPadR').position)<1e-5)
        assert(direction().x>.53)
      }
      if(i===78){
        const held=joint('tipsR').position.clone()
        view.update([-1,0,-1],start+i,.08,'one')
        assert(joint('tipsR').position.equals(held))
      }
      if(i>170)assert(hand.y<.93)
    }
    assert(span(xs)>.07)
    const front=joint('head','two').rotation.x
    for(let i=1;i<28;i++)view.update(near,7*HZ+i,DT,'two')
    assert(joint('head','two').rotation.x<front-.16)
    const last=joint('head').quaternion.clone()
    for(let i=0;i<200;i++){
      const a=i*.032
      view.update([Math.sin(a),0,-Math.cos(a)],8*HZ+i,DT)
      const now=joint('head').quaternion
      assert(last.angleTo(now)<.105)
      last.copy(now)
    }
    view.update(near,0,0)
    assert(joint('handR').position.y<.93)
    assert(Math.abs(direction().x)<.01)
  }finally{dispose()}
})

test('residents / distance hysteresis detaches the entire subtree and reuses its resources',()=>{
  for(const compact of [false,true]){
    const {view,root,scene,body,dispose}=fixture(compact,1)
    try{
      const range=compact?32:52
      view.update([0,0,range+1],0,DT)
      assert.equal(scene.children.length,0)
      view.update(near,1,DT)
      const mounted=root('one')
      assert(body().castShadow)
      view.update([0,0,range+3],2,DT)
      assert.equal(root('one'),mounted)
      assert(!body().castShadow)
      view.update([0,0,range+5],3,DT)
      assert.equal(scene.children.length,0)
      view.update([0,0,range+1],4,DT)
      assert.equal(scene.children.length,0)
      view.update(near,5,DT)
      assert.equal(root('one'),mounted)
      assert(body().castShadow)
    }finally{dispose()}
  }
})

test('residents / stationary hosts step aside with their physics body, stride and return without a second model',()=>{
  const {view,root,joint,dispose}=fixture(false,1)
  const p:[number,number,number]=[0,0,0],v:[number,number,number]=[0,0,0]
  const people={one:{p,v,yaw:0}}
  try{
    view.update(near,0,0,null,people)
    const original=root('one'),left=joint('footL').position.clone()
    let rise=0
    for(let tick=1;tick<=240;tick++){
      v[0]=tick<=31?1.7:tick>90&&tick<=121?-1.7:0
      p[0]+=v[0]*DT
      view.update(near,tick,DT,null,people)
      assert.equal(root('one'),original)
      assert.deepEqual(original.position.toArray(),p)
      for(const k of ['footL','footR']){
        const part=joint(k)
        assert(Number.isFinite(part.position.z))
        rise=Math.max(rise,part.position.y-anatomy.ankle)
      }
    }
    assert(rise>.012)
    assert(joint('footL').position.distanceTo(left)<.003)
    p[0]=.82
    view.update(near,4,0,null,people)
    assert.equal(original.position.x,.82)
    assert(joint('footL').position.distanceTo(left)<.003)
  }finally{dispose()}
})

test('residents / head orientation follows awareness even if the observer walks past behind a wall',()=>{
  const {joint,view,dispose}=fixture(false,1)
  try{
    const motion={p:[0,0,0] as Vec,v:[0,0,0] as Vec,yaw:0,headYaw:0}
    for(let i=1;i<=40;i++)view.update([1.4,0,-1],i,DT,null,{one:motion})
    const face=()=>new Vector3(0,0,-1).applyQuaternion(joint('head').quaternion).x
    assert(Math.abs(face())<.02)
    motion.headYaw=.64
    for(let i=41;i<=90;i++)view.update([1.4,0,-1],i,DT,null,{one:motion})
    assert(face()<-.4)
    motion.headYaw=0
    for(let i=91;i<=150;i++)view.update([-1.4,0,-1],i,DT,null,{one:motion})
    assert(Math.abs(face())<.02)
  }finally{dispose()}
})
