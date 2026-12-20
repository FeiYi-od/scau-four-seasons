// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Mesh,Quaternion,Scene,SkinnedMesh,Vector3,type MeshStandardMaterial,type WebGLRenderer} from 'three'
import people from '../content/packs/campus.people.json'
import kit from '../content/packs/campus.kit.json'
import type {Entity} from '../src/content/schema'
import {DT,HZ} from '../src/kernel/protocol'
import {teamAt} from '../src/systems/community/squads'
import {palmSockets} from '../src/systems/palmSockets'
import {carryPose} from '../src/systems/toolPose'
import {createAvatar} from '../src/view/avatar'
import {palmOffset} from '../src/view/avatar/palms'
import {ParticipantView,type Participant} from '../src/view/participants'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const court=people.actions.find(e=>e.id==='town.round')!.scrimmage!
const roster=[...court.roster,...court.extra!.roster]
function athlete(id:string):Participant{
  const {face,outfit,kit:toy}=people.entities.find(e=>e.id===id)!.resident!
  return {id,face,outfit:outfit as Participant['outfit'],toy:toy as Participant['toy'],team:teamAt(roster.indexOf(id)+1),
    p:[0,0,0],velocity:[0,0,0],yaw:0,pitch:0,focus:0}
}
const bo=athlete('town.bo'),shi=athlete('town.shi'),peng=athlete('town.peng'),rain=athlete('town.rain')
function setup(){
  const scene=new Scene(),player=createAvatar(data),view=new ParticipantView(scene,player,true,undefined,undefined,rackEntities)
  let tick=0
  const root=(r:Participant)=>scene.getObjectByName('participant:'+r.id)!
  function step(distance:number,...rows:Participant[]){
    view.update([0,0,-distance],++tick,DT,rows)
    return root(rows[0])
  }
  return {view,root,step,dispose(){view.dispose();player.dispose()}}
}

test('field / jackets, spectacles and towelling stay with the right athlete when a slot changes hands',()=>{
  const {step,dispose}=setup()
  try{
    const root=step(2,bo),frames=root.getObjectByName('reading-glasses') as Mesh
    const visible=(name:string)=>!!root.getObjectByName(name)?.visible
    const skin=root.getObjectByName('participant-skin') as SkinnedMesh
    const mat=skin.material as MeshStandardMaterial
    const shader={vertexShader:'',fragmentShader:'',uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0]
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    const outfit=()=>[shader.uniforms.collection.value,shader.uniforms.sport.value]
    assert.equal(frames.parent!.name,'head')
    assert.ok(frames.visible&&!visible('team-cap'))
    assert.deepEqual(outfit(),[4,0])
    step(19,bo)
    assert.ok(!frames.visible)
    assert.equal(step(19,shi),root)
    const band=root.getObjectByName('court-band') as Mesh
    const trim=band.material as MeshStandardMaterial
    assert.ok(band.visible&&!visible('court-right'))
    assert.equal(trim.color.getHex(),0xff933e)
    assert.deepEqual(outfit(),[0,0])
    // The wristbands hidden on the distant player are reused for the next one.
    assert.equal(step(2,rain),root)
    assert.ok(band.visible&&visible('court-right')&&visible('court-wrap'))
    assert.equal(trim.color.getHex(),0xffffff)
    assert.deepEqual(outfit(),[0,1])
    step(2,peng)
    assert.ok(!frames.visible&&!band.visible&&visible('team-cap'))
    assert.deepEqual(outfit(),[2,0])
    step(2,bo)
    assert.ok(frames.visible&&!visible('team-cap'))
    assert.equal(root.getObjectByName('participant-skin'),skin)
  }finally{dispose()}
})

test('field / long cases use both team finishes at both distances without duplicating the mould',()=>{
  const {step,root,view,dispose}=setup()
  try{
    const actors=[bo,peng,shi],prepared=new Set<Mesh['geometry']>()
    view.warm(actors,stage=>stage.traverse(o=>{if(o instanceof Mesh)prepared.add(o.geometry)}))
    for(const d of [2,20,2]){
      step(d,...actors)
      const [blue,red,again]=actors.map(r=>{
        const item=root(r).getObjectByName('participant:kit.wave')!
        return (d===2?item.getObjectByName('Portable.gloss'):item.children[0]) as Mesh
      })
      assert.equal(red.geometry,again.geometry)
      assert.ok(prepared.has(red.geometry)&&prepared.has(blue.geometry))
      assert.equal(blue.material,red.material)
      assert.equal(blue.geometry.index,red.geometry.index)
      const a=blue.geometry.attributes,b=red.geometry.attributes
      assert.equal(a.position,b.position)
      assert.equal(a.normal,b.normal)
      let changed=0
      for(let i=0;i<a.color.count;i++){
        if(a.color.getX(i)===b.color.getX(i))continue
        assert.ok(a.color.getZ(i)>a.color.getX(i)&&b.color.getX(i)>b.color.getZ(i))
        changed++
      }
      assert.ok(changed>100)
      if(d===2){
        const rounds=(r:Participant)=>root(r).getObjectByName('StoredRounds') as Mesh
        assert.equal(rounds(bo).geometry,rounds(peng).geometry)
      }
    }
  }finally{dispose()}
})

test('field / across-body carry keeps both contacts, comes up smoothly and fires down the physical sight',()=>{
  const {step,dispose}=setup()
  try{
    const e=kit.entities.find(r=>r.id===bo.toy) as Entity
    if(e.body?.shape!=='box')throw Error('missing long kit')
    const sockets=palmSockets('blaster',e.body.size,e.grip!.sockets)
    for(const d of [2,18]){
      let previous:Quaternion|undefined
      for(let i=0;i<112;i++){
        const focus=i>=6&&i<64?1:0,fire=i>=44?(i-44)/HZ:undefined
        const bound=i<6?{tuck:.62,squat:0,lead:1 as const,height:.15}:undefined
        const r={...bo,pitch:.09,crouch:.2,focus,fire,bound}
        const root=step(d,r),item=root.getObjectByName('participant:kit.wave')!
        const skin=root.getObjectByName('participant-skin') as SkinnedMesh
        const axis=new Vector3(0,0,-1).applyQuaternion(item.quaternion)
        if(i===0||i===111)assert.ok(Math.abs(axis.x)>.57&&axis.y<-.35)
        if(previous)assert.ok(previous.angleTo(item.quaternion)<(d===2?.09:.145))
        previous=item.quaternion.clone()
        if(i===44){
          const real=carryPose(e,'right',false,r.pitch,0,1,0)
          real.p[1]-=.35*r.crouch
          assert.ok(item.position.distanceTo(new Vector3(...real.p))<1e-6)
          assert.ok(item.quaternion.angleTo(new Quaternion(...real.q))<1e-6)
        }
        for(const s of [-1,1]){
          const side=s<0?'L':'R',socket=s<0?sockets.left!:sockets.right!
          const hand=skin.skeleton.getBoneByName('hand'+side)!
          const palm=palmOffset(socket.radius??.019,s,socket.shape,new Vector3())
            .applyQuaternion(hand.quaternion).add(hand.position)
          const target=new Vector3(...socket.p).applyQuaternion(item.quaternion).add(item.position)
          assert.ok(palm.distanceTo(target)<.0002)
          assert.ok(skin.skeleton.getBoneByName('arm'+side)!.scale.y<1.01)
        }
      }
    }
  }finally{dispose()}
})
