// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import type {Assets} from '../src/app/assets'
import type {View} from '../src/view/scene'
import type {RoomActor,RoomFrame} from '../src/online/types'
import {RoomStage} from '../src/online/stage'
import {court} from '../src/online/venues'
import {createAvatar} from '../src/view/avatar'
import {BadmintonView} from '../src/view/badminton'
import {maskExterior} from '../src/view/layers'

const body=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const actor=(id:string):RoomActor=>({id,name:'球员',mode:'foot',p:[...court],speed:0,yaw:0})
const invited=():RoomFrame=>({tick:1,actors:[actor('a'),actor('b')],events:[],
  offer:{host:'a',sport:'badminton',format:'versus',ends:90,ready:[],extra:[]}})

test('indoor court / exclude parked vehicles for this draw only, including on a failed draw',()=>{
  const scene=new T.Scene(),bounds=new T.Box3(new T.Vector3(1,2,3),new T.Vector3(19,11,76))
  const vehicle=(x:number,y:number)=>{
    const mesh=new T.Group(),shadow=new T.Mesh()
    scene.add(mesh,shadow)
    mesh.position.set(x,y,12)
    return {mesh,shadow,e:{body:{mode:'dynamic' as const,shape:'box' as const,size:[2,1.7,4] as [number,number,number]}}}
  }
  const lot=vehicle(75,3),edge=vehicle(21,4),inside=vehicle(6,7),below=vehicle(4,-21)
  const stowed=vehicle(85,2),nested=vehicle(96,2)
  stowed.mesh.visible=below.shadow.visible=false
  inside.mesh.add(nested.mesh)
  const fleet=[lot,edge,inside,below,stowed,nested]
  const model=new T.Group(),door=new T.Group()
  scene.add(model,door)
  const room={bounds,fixtures:new Map([
    [model,bounds.clone().translate(new T.Vector3(-90,0,0))],
    [door,bounds.clone().translate(new T.Vector3(18,0,0))]
  ])}
  const seen=()=>fleet.map(b=>[b.mesh.visible,b.shadow.visible])
  const initial=seen()
  assert.throws(()=>{
    const reset=maskExterior(scene,room,fleet)
    try{
      assert.deepEqual([model.visible,door.visible],[false,true])
      assert.deepEqual(seen(),[[false,false],[true,true],[true,true],[false,false],[false,true],[true,true]])
      throw new Error('draw failed')
    }finally{reset()}
  },/draw failed/)
  assert.deepEqual(seen(),initial)
  assert.deepEqual([model.visible,door.visible],[true,true])
  lot.mesh.position.copy(inside.mesh.position)
  const reset=maskExterior(scene,room,fleet)
  assert.equal(lot.mesh.visible,true)
  reset()
  assert.deepEqual(seen(),initial)
})

test('indoor court / stage the seated player once without introducing a duplicate or a floating racket',async()=>{
  const scene=new T.Scene(),player=createAvatar(body)
  const seat={name:'球场边',host:'hall',slot:'bench',height:.45,depth:.42,p:court,yaw:0,stable:true}
  const prepared:T.Group[]=[]
  const practice=new BadmintonView(scene,body,false,court,seat,async objects=>{prepared.push(objects)})
  try{
    practice.approach([court[0],court[1]-4,court[2]])
    assert.equal(prepared.length,0)
    const first=practice.approach(court)
    assert.ok(first)
    assert.equal(practice.approach(court),first)
    await first
    assert.equal(practice.approach(court),undefined)
    assert.equal(prepared.length,1)
    const group=scene.getObjectByName('badminton')!
    assert.equal(group.visible,false)
    assert.equal(group.getObjectByName('singles-mat')?.parent,group)
    const skin=group.getObjectByName('player-skin') as T.SkinnedMesh
    assert.ok(prepared[0].children.some(n=>n instanceof T.SkinnedMesh&&n.material===skin.material))
    practice.update(undefined,{p:court},5,.016,player.root)
    assert.equal(group.visible,true)
    assert.equal(scene.getObjectsByProperty('name','singles-opponent').length,1)
    assert.equal(prepared.length,1)
    practice.update(undefined,{p:[1,0,0]},6,.016,player.root)
    assert.equal(group.visible,false)
  }finally{practice.dispose();player.dispose()}
  assert.equal(scene.children.length,0)
})

test('indoor court / only confirmed participants warm up, cancellation and exit release their own kit',async()=>{
  const scene=new T.Scene(),player=createAvatar(body),camera=new T.PerspectiveCamera()
  const warmed:T.Group[]=[],skin=player.rig.hip.parent as T.SkinnedMesh
  const owner=skin.material as T.MeshStandardMaterial
  const key=owner.customProgramCacheKey(),map=owner.map!
  let releases=0
  map.addEventListener('dispose',()=>releases++)
  const release:(()=>void)[]=[]
  const view={scene,camera,player,w:{state:{},actor:{}},bindings:new Map(),
    warmPrograms:(group:T.Group)=>{warmed.push(group);return new Promise<void>(resolve=>release.push(resolve))}} as unknown as View
  const stage=new RoomStage(view,{body} as Assets)
  const proposal=invited()
  let kitFreed=0,clothFreed=0
  try{
    stage.push(proposal,'a',10)
    proposal.offer!.guest='b'
    stage.push(proposal,'spectator',50)
    assert.equal(warmed.length,0)
    stage.push(proposal,'a',90)
    stage.push(proposal,'a',130)
    assert.equal(warmed.length,1)
    const listen=(n:number)=>{
      const kit=warmed[n].getObjectByName('shared-sports')!
      assert.equal(kit.parent,null)
      const shirt=warmed[n].children.find(x=>x instanceof T.SkinnedMesh) as T.SkinnedMesh
      const mat=shirt.material as T.MeshStandardMaterial
      assert.notEqual(mat,owner)
      assert.equal(mat.map,map)
      assert.equal(mat.customProgramCacheKey(),'wushan-kit|room-shuttle-shirt')
      assert.equal(owner.customProgramCacheKey(),key)
      mat.addEventListener('dispose',()=>clothFreed++)
      const panel=kit.getObjectByName('singles-mat') as T.Mesh
      panel.geometry.addEventListener('dispose',()=>kitFreed++)
      return kit
    }
    listen(0)
    const cancelled=stage.courtWarming
    assert.ok(cancelled)
    assert.equal(scene.getObjectByName('shared-sports'),undefined)
    stage.push({...proposal,tick:12,offer:undefined},'a',200)
    assert.equal(stage.courtWarming,undefined)
    assert.deepEqual([kitFreed,clothFreed,releases],[1,1,0])
    stage.push({...proposal,tick:16},'a',260)
    const fresh=stage.courtWarming
    assert.ok(fresh)
    release[0]();await cancelled
    assert.equal(stage.courtWarming,fresh)
    release[1]();await fresh
    assert.equal(stage.courtWarming,undefined)
    const held=listen(1)
    const game:RoomFrame={...proposal,tick:20,offer:undefined,
      game:{sport:'badminton',players:['a','b'],phase:'ready',score:[0,0],time:90,
        ball:court,velocity:[0,0,0],serve:0,hint:'',hits:0}}
    stage.push(game,'a',320)
    assert.equal(scene.getObjectByName('shared-sports'),held)
    const mat=new T.Mesh(),net=new T.Mesh(),other=new T.Mesh(),dark=new T.Mesh()
    dark.visible=false
    const courts=new Map([['sport.bird.4',[mat,net,dark]],['sport.bird.3',[other]]])
    const mask=stage.mask([],courts)
    assert.deepEqual([mat.visible,net.visible,dark.visible,other.visible],[false,false,false,true])
    mask?.()
    assert.deepEqual([mat.visible,net.visible,dark.visible,other.visible],[true,true,false,true])
    stage.push({...proposal,tick:32,offer:undefined},'a',520)
    assert.equal(stage.mask([],courts),undefined)
    stage.push({...proposal,tick:40},'a',620)
    assert.equal(warmed.length,2)
  }finally{
    stage.dispose()
    assert.deepEqual([kitFreed,clothFreed,releases],[2,2,0])
    player.dispose()
  }
})
