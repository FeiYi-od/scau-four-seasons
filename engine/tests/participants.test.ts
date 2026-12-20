// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BackSide,Box3,DirectionalLight,Group,Mesh,MeshBasicMaterial,MeshDepthMaterial,PlaneGeometry,Quaternion,Raycaster,Scene,SkinnedMesh,Uint8BufferAttribute,Vector3,type MeshStandardMaterial} from 'three'
import type {World} from '../src/kernel/world'
import {participantGround} from '../src/view/participantsGround'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,warmParticipantShadows,type Participant} from '../src/view/participants'
import {ToyRack} from '../src/view/participantsToy'
import {pickupAt,releaseAt,returnBallPoint} from '../src/systems/returnBallPath'
import {DT,HZ} from '../src/kernel/protocol'
import {palmOffset} from '../src/view/avatar/palms'
import {palmSockets} from '../src/systems/palmSockets'
import {carryPose} from '../src/systems/toolPose'
import {prop} from '../src/view/props'
import type {Entity,Vec} from '../src/content/schema'
import kit from '../content/packs/campus.kit.json'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const near:Vec=[0,0,-2]
const row:Participant={id:'host',p:[0,0,0],yaw:0,pitch:0,team:'none',velocity:[0,0,0],outfit:'varsity'}
const jade:Participant={...row,id:'jade',outfit:'court',team:'jade',toy:'kit.wave'}
const amber:Participant={...row,id:'amber',outfit:'trail',team:'amber',toy:'kit.toy'}
function setup(compact=false){
  const scene=new Scene(),player=createAvatar(data)
  const view=new ParticipantView(scene,player,compact,undefined,undefined,rackEntities)
  const root=(r=row)=>scene.getObjectByName('participant:'+r.id)!
  const skin=(r=row)=>root(r).getObjectByName('participant-skin') as SkinnedMesh
  const joint=(name:string,r=row)=>skin(r).skeleton.getBoneByName(name)!
  const update=(tick:number,rows:Participant[],observer=near)=>{
    view.update(observer,tick,DT,rows)
    scene.updateMatrixWorld(true)
  }
  return {scene,player,view,root,skin,joint,update,dispose(){view.dispose();player.dispose()}}
}

test('participants / a parked team shares the prepared skin and toys without entering the scene early',()=>{
  const {scene,player,view,skin,root,update,dispose}=setup(true)
  let shells=0,cloth=0
  try{
    update(0,[row])
    const host=root(),prepared:SkinnedMesh[]=[]
    const original=(player.rig.hip.parent as SkinnedMesh).material as MeshStandardMaterial
    let satin:Mesh|undefined
    view.warm([row,jade,amber,jade],(stage,map)=>{
      assert.equal(map,original.map)
      assert(!stage.parent)
      stage.traverse(o=>{
        if(o instanceof SkinnedMesh&&o.name==='participant-skin')prepared.push(o)
      })
      assert.equal(prepared.length,2)
      const group=stage.children.find(o=>o.getObjectByName('Carousel'))!
      satin=group.getObjectByName('Portable.satin') as Mesh
      satin.geometry.addEventListener('dispose',()=>shells++)
      prepared[0].geometry.addEventListener('dispose',()=>cloth++)
    })
    view.warm([jade,amber],()=>assert.fail('duplicate preparation'))
    update(1,[row])
    assert.deepEqual(scene.children,[host])
    update(2,[row,jade])
    assert.equal(root(),host)
    assert.equal(skin(jade),prepared[0])
    assert.equal((root(jade).getObjectByName('Portable.satin') as Mesh).geometry,satin!.geometry)
    assert(!root(amber))
    update(3,[row,jade,amber])
    assert.equal(skin(amber),prepared[1])
    assert.equal(scene.children.length,3)
  }finally{dispose()}
  assert.deepEqual([shells,cloth],[1,1])
  view.warm([row],()=>assert.fail('disposed participant pool'))
})

test('participants / each world supplies its own equipment and an empty stage requires no pack',()=>{
  const a=new ToyRack(rackEntities),wave=structuredClone(rackEntities.get('kit.wave')!)
  wave.view!.color='#17beba'
  const b=new ToyRack(new Map([[wave.id,wave]])),none=new ToyRack()
  try{
    assert.equal(b.pattern('kit.wave').source,wave)
    assert.notEqual(a.pattern('kit.wave').source.view!.color,wave.view!.color)
    assert.equal(b.pattern('kit.wave'),b.pattern('kit.wave'))
    assert.throws(()=>none.get('kit.wave',false),/Missing activity equipment/)
  }finally{a.dispose();b.dispose();none.dispose()}
})

test('participants / distant toys keep the grip, coloured muzzle and openings in a single shared draw',()=>{
  const rack=new ToyRack(rackEntities)
  try{
    for(const id of ['kit.wave','kit.toy','kit.sun'] as const){
      const full=rack.get(id,true),far=rack.get(id,false),again=rack.get(id,false)
      assert.ok(far instanceof Mesh&&again instanceof Mesh)
      assert.equal(far.geometry,again.geometry)
      assert.equal(far.material,again.material)
      assert.equal(far.children.length,0)
      assert.equal(far.castShadow,false)
      assert.ok(far.geometry.index&&far.geometry.index.count/3<=(id==='kit.wave'?1500:720))
      const a=new Box3().setFromObject(full,true),b=new Box3().setFromObject(far,true)
      assert.ok(a.min.distanceTo(b.min)<.002&&a.max.distanceTo(b.max)<.002)
      const hit=(z:number,y:number)=>new Raycaster(new Vector3(.2,y,z),new Vector3(-1,0,0)).intersectObject(far).length>0
      if(id==='kit.wave'){
        assert.ok(hit(-.33,.035)&&hit(.26,.06)&&!hit(.26,0))
      }else assert.ok(hit(-.19,.023)&&!hit(-.01,-.026))
    }
    const a=(rack.get('kit.toy',false) as Mesh).geometry,b=(rack.get('kit.sun',false) as Mesh).geometry
    assert.equal(a.attributes.position,b.attributes.position)
    assert.equal(a.index,b.index)
    assert.notDeepEqual(a.attributes.color.array,b.attributes.color.array)
  }finally{rack.dispose()}
})

test('participants / distant approaches, reversals and a reload keep one hand anchor without tier chatter',()=>{
  for(const compact of [false,true]){
    const {view,root,update,dispose}=setup(compact)
    const gate=compact?7:11,exit=gate+2,actor={...jade,reload:.44}
    try{
      let profile:Mesh|undefined,freed=0
      view.warm([actor],stage=>{
        profile=stage.children.find(o=>o instanceof Mesh) as Mesh
        profile.geometry.addEventListener('dispose',()=>freed++)
      })
      const show=(d:number)=>{update(35,[actor],[d,0,0]);return root(actor).getObjectByName('participant:kit.wave')!}
      const item=show(20),p=item.position.clone(),q=item.quaternion.clone()
      const states=[]
      for(const d of [20,gate+.05,gate-.05,gate+.1,exit-.05,exit+.1,exit-.05,gate+.05,gate-.05]){
        assert.equal(show(d),item)
        assert.equal(item.children.length,1)
        assert.ok(item.position.distanceTo(p)<1e-6&&item.quaternion.angleTo(q)<1e-5)
        const full=!!item.getObjectByName('Carousel')
        states.push(full)
        if(!full)assert.equal((item.children[0] as Mesh).geometry,profile!.geometry)
      }
      assert.deepEqual(states,[false,false,true,true,true,false,false,false,true])
      update(36,[])
      assert.equal(show(exit-.05).getObjectByName('Carousel'),undefined)
      view.dispose()
      assert.equal(freed,1)
    }finally{dispose()}
  }
})

test('participants / shadow preparation keeps lamps and cloth private even on a failed compile',()=>{
  const {scene,view,dispose}=setup(true)
  const sun=new DirectionalLight()
  sun.castShadow=true
  scene.add(sun)
  let freed=0
  try{
    view.warm([jade],(stage,map)=>{
      const skin=stage.getObjectByName('participant-skin') as SkinnedMesh
      const cloth=skin.customDepthMaterial
      assert.ok(cloth instanceof MeshDepthMaterial)
      const {side,map:albedo}=cloth
      assert.throws(()=>warmParticipantShadows(stage,map,scene,pass=>{
        assert.equal(pass.parent,null)
        assert.equal(pass.fog,null)
        const [lamp,body,sleeve,tool]=pass.children
        assert.ok(lamp instanceof DirectionalLight&&lamp!==sun&&lamp.castShadow)
        assert.ok(body instanceof SkinnedMesh&&body.material===cloth&&body.geometry===skin.geometry)
        assert.equal(cloth.side,BackSide)
        assert.equal(cloth.map,map)
        assert.ok(sleeve instanceof SkinnedMesh&&tool instanceof Mesh&&!(tool instanceof SkinnedMesh))
        assert.equal(sleeve.material,tool.material)
        tool.material.addEventListener('dispose',()=>freed++)
        throw Error('compile interrupted')
      }),/compile interrupted/)
      assert.equal(cloth.side,side)
      assert.equal(cloth.map,albedo)
      assert.deepEqual(scene.children,[sun])
    })
  }finally{dispose()}
  assert.equal(freed,1)
})

test('participants / private fingers, player cuts, shared skin, independent mechanisms and lifetime',()=>{
  const {scene,player,view,root,skin,joint,update,dispose}=setup()
  try{
    player.setMask(true);player.setLine(true);player.firstPerson(true)
    const hero=player.rig.hip.parent as SkinnedMesh
    const clone={...amber,id:'peer'}
    const rows=[row,jade,amber,clone]
    const count=hero.geometry.drawRange.count
    update(0,rows)
    assert.equal(scene.children.length,4)
    assert.notEqual(skin().geometry,hero.geometry)
    assert.equal(skin().geometry,skin(amber).geometry)
    assert.equal(skin().geometry.drawRange.count,hero.geometry.index!.count)
    assert.notEqual(skin().material,hero.material)
    assert.equal((skin().material as MeshStandardMaterial).map,(hero.material as MeshStandardMaterial).map)
    for(const r of rows){
      assert.equal(root(r).getObjectByName('wrist-launcher'),undefined)
      assert.equal(joint('phone',r).children.length,0)
      assert.equal(hero.skeleton.bones.length,skin(r).skeleton.bones.length)
      skin(r).skeleton.bones.forEach((bone,i)=>{
        assert.equal(bone.name,hero.skeleton.bones[i].name)
        assert.notEqual(bone,hero.skeleton.bones[i])
        assert.notEqual(skin(r).skeleton.boneInverses[i],hero.skeleton.boneInverses[i])
        assert(bone.matrixWorld.elements.every(Number.isFinite))
      })
    }
    const before=joint('handR',amber)
    const a=root(amber).getObjectByName('SoftSlide')!,b=root(clone).getObjectByName('SoftSlide')!
    const drum=root(jade).getObjectByName('Carousel')!
    assert.notEqual(a,b)
    const caseA=a.getObjectByName('Portable.satin') as Mesh,caseB=b.getObjectByName('Portable.satin') as Mesh
    assert.equal(caseA.geometry,caseB.geometry)
    update(1,[clone,row,{...jade,fire:.05},{...amber,fire:.052}])
    assert.equal(before,joint('handR',amber))
    assert(a.position.z>b.position.z+.008)
    assert(drum.rotation.x>.2)
    assert.equal(hero.geometry.drawRange.count,count)
    let bodyDisposals=0,caseDisposals=0,playerDisposals=0
    hero.geometry.addEventListener('dispose',()=>playerDisposals++)
    skin().geometry.addEventListener('dispose',()=>bodyDisposals++)
    caseA.geometry.addEventListener('dispose',()=>caseDisposals++)
    view.dispose();view.dispose()
    assert.equal(scene.children.length,0)
    assert.deepEqual([bodyDisposals,caseDisposals,playerDisposals],[1,1,0])
  }finally{dispose()}
})

test('participants / pitch, trigger, second grip and reload follow real sockets',()=>{
  const {root,update,joint,dispose}=setup()
  try{
    for(const r of [jade,amber]){
      const e=kit.entities.find(o=>o.id===r.toy) as Entity
      if(e.body?.shape!=='box')throw Error('missing test equipment')
      const sockets=palmSockets('blaster',e.body.size,e.grip!.sockets)
      update(0,[r])
      const mesh=root(r).getObjectByName('participant:'+r.toy)!
      const insert=mesh.getObjectByName('Insert')!,home=insert.position.clone()
      let furthest=0
      for(let n=1;n<=80;n++){
        const reload=n>40?(n-40)/40:undefined
        update(n,[{...r,pitch:.23*Math.sin(n*.15),crouch:Math.sin(n*Math.PI/80),reload}])
        furthest=Math.max(furthest,insert.position.distanceTo(home))
        for(const side of [1,-1]){
          const socket=side<0?sockets.left:sockets.right
          if(!socket||side<0&&reload)continue
          const hand=joint(side<0?'handL':'handR',r)
          const actual=palmOffset(socket.radius??.019,side,socket.shape,new Vector3())
            .applyQuaternion(hand.quaternion).add(hand.position)
          const grip=new Vector3(...socket.p).applyQuaternion(mesh.quaternion).add(mesh.position)
          assert(actual.distanceTo(grip)<.0002)
        }
      }
      assert(furthest>.14)
      assert(insert.position.distanceTo(home)<1e-6)
    }
  }finally{dispose()}
})

test('participants / walk, run, grounded soles, turn limit and world-clock pause',()=>{
  const {root,skin,joint,update,dispose}=setup()
  try{
    update(0,[row])
    const body=skin(),position=body.geometry.attributes.position,sole:number[]=[]
    for(let i=0;i<position.count;i++)if(position.getY(i)<.04)sole.push(i)
    const point=new Vector3()
    let maxStep=0,minY=Infinity,landed=0
    for(let tick=1;tick<=150;tick++){
      const speed=tick<=90?1.5:4,z=-(1.5*Math.min(tick,90)+Math.max(0,tick-90)*4)/HZ
      update(tick,[{...row,p:[0,0,z],velocity:[0,0,-speed]}],[0,0,z-2])
      let low=Infinity
      for(const i of sole){
        body.applyBoneTransform(i,point.fromBufferAttribute(position,i)).applyMatrix4(body.matrixWorld)
        low=Math.min(low,point.y)
      }
      assert(Number.isFinite(low))
      minY=Math.min(minY,low)
      if(tick<=90&&low<.015)landed++
      maxStep=Math.max(maxStep,joint('footR').position.y)
    }
    assert(minY>-.006,'sole through floor '+minY)
    assert(landed>76,'walk contacts '+landed)
    assert(maxStep>.19)
    update(151,[{...row,yaw:2.8,wave:.7}])
    assert(Math.abs(root().rotation.y)<.08)
    assert(joint('handR').position.y>1.34)
    const frozen=joint('handR').matrixWorld.clone()
    update(151,[{...row,yaw:2.8,wave:1.61}],[.6,0,-1])
    assert(joint('handR').matrixWorld.equals(frozen))
    update(152,[row])
    assert(joint('handR').position.y<1.24)
  }finally{dispose()}
})

test('participants / pickup, two-hand hold and chest pass share the physical ball path',()=>{
  const {update,joint,dispose}=setup()
  try{
    assert.deepEqual(returnBallPoint(pickupAt),[0,.122,-.46])
    assert(new Vector3(...returnBallPoint(releaseAt)).distanceTo(new Vector3(0,1.32,-.695))<1e-6)
    for(const outfit of ['varsity','trail','court'] as const){
      for(let n=0;n<=100;n++){
        const t=n/100
        update(n,[{...row,outfit,returnBall:t}])
        if(t<pickupAt||t>releaseAt)continue
        const centre=new Vector3(...returnBallPoint(t))
        for(const k of ['L','R']){
          const pad=joint('hand'+k).localToWorld(new Vector3(0,-.078,0))
          assert(Math.abs(pad.distanceTo(centre)-.145)<.003)
          assert(pad.y>.108)
        }
      }
    }
  }finally{dispose()}
})

test('participants / capped, pooled, culled and reset on reassignment',()=>{
  for(const compact of [false,true]){
    const {scene,update,root,dispose}=setup(compact)
    try{
      const crowd=Array.from({length:14},(_,i):Participant=>({...row,id:String(i),p:[i*.5,0,0]}))
      update(0,crowd.slice().reverse())
      assert.equal(scene.children.length,compact?6:10)
      const first=root(crowd[0])
      update(1,crowd)
      assert.equal(root(crowd[0]),first)
      update(2,[])
      assert.equal(scene.children.length,0)
      update(3,[jade],[0,0,-23])
      assert(root(jade).getObjectByName('participant:kit.wave'))
      assert.equal(root(jade).getObjectByName('Carousel'),undefined)
      update(4,[row],[0,0,-100])
      assert.equal(scene.children.length,0)
      update(0,[row]);assert.equal(scene.children.length,1)
      assert.equal(root().getObjectByName('participant:kit.wave'),undefined)
    }finally{dispose()}
  }
})

test('participants / field host waves in matching camo, restores original clothing after reuse',()=>{
  const {root,skin,joint,update,dispose}=setup()
  try{
    const volunteer={...row,camo:true,wave:.68}
    update(0,[row])
    const cap=root().getObjectByName('team-cap') as Mesh
    const shirt=skin().material as MeshStandardMaterial,original=cap.material
    const key=shirt.customProgramCacheKey()
    update(1,[volunteer])
    assert.notEqual(shirt.customProgramCacheKey(),key)
    assert.notEqual(cap.material,original)
    assert.equal(cap.visible,true)
    assert(joint('handR').position.y>1.35)
    assert.equal(root().getObjectByName('knit-left')!.visible,false)
    update(2,[])
    update(3,[{...row,id:'other'}])
    assert.equal(shirt.customProgramCacheKey(),key)
    assert.equal(cap.material,original)
    assert.equal(cap.visible,true)
    assert.equal(root({...row,id:'other'}).getObjectByName('knit-left')!.visible,true)
    update(4,[{...volunteer,outfit:'trail'}])
    assert.equal(root().getObjectByName('team-cap')?.visible,true)
    assert.notEqual(cap.material,original)
    update(5,[{...row,outfit:'trail'}])
    assert.equal(cap.material,original)
    assert.equal(root().getObjectByName('travel')?.visible,true)
  }finally{dispose()}
})

test('participants / accepting during a wave carries the wrist through the turn, without swapping pointing hands',()=>{
  const {update,joint,dispose}=setup()
  try{
    for(const side of [1,-1]){
      const start=side===1?0:420
      for(let i=0;i<99;i++)update(start+i,[{...row,gesture:'invite',wave:i/HZ}])
      const prev=joint('handR').position.clone()
      assert(prev.y>1.43)
      const pick=side>0?'L':'R',other=side>0?'R':'L'
      for(let n=0;n<191;n++){
        const yaw=side*Math.min(1.92,Math.max(0,(n-80)/40)*1.87)
        update(start+99+n,[{...row,gesture:'guide',guideYaw:side*1.87,yaw,wave:n/HZ}])
        const at=joint('handR').position
        assert(prev.distanceTo(at)<.089,side+' right wrist jumped at '+n)
        assert(!joint('fingers'+other).userData.point)
        if(n===69)assert(joint('fingers'+pick).userData.point>.97)
        if(n>174)assert.equal(joint('fingers'+pick).userData.point,0)
        prev.copy(at)
      }
    }
  }finally{dispose()}
})

test('participants / the gaze leads the torso, the toy waits and the sight and head follow a real duck',()=>{
  const {root,joint,update,dispose}=setup()
  try{
    const actor={...jade,focus:0,headYaw:0,crouch:0}
    update(1,[actor])
    const head=joint('head',actor),toy=root(actor).getObjectByName('participant:kit.wave')!
    const start=head.position.y,low=toy.position.y
    for(let i=2;i<=45;i++)update(i,[{...actor,headYaw:.68}])
    assert(Math.abs(root(actor).rotation.y)<1e-7)
    assert(head.rotation.y>.35)
    assert(Math.abs(toy.position.y-low)<.01)
    update(46,[{...actor,focus:1}])
    assert(toy.position.y<low+.014)
    for(let i=47;i<=86;i++)update(i,[{...actor,focus:1}])
    const aimed=toy.position.y
    assert(aimed>low+.055)
    for(let i=87;i<=124;i++)update(i,[{...actor,focus:1,crouch:(i-86)/38}])
    assert(Math.abs(head.position.y-start+.35)<.035,head.position.y-start+' m')
    assert(Math.abs(toy.position.y-aimed+.35)<.003)
    update(125,[{...actor,focus:0,crouch:1,fire:.14}])
    assert(Math.abs(toy.position.y-aimed+.35)<.008)
  }finally{dispose()}
})

const partner:Participant={...jade,toy:'kit.toy',focus:0}
const winger:Participant={...amber,toy:'kit.sun',focus:0}
const centre:Participant={...amber,id:'centre',outfit:'varsity',toy:'kit.wave',focus:0}

test('participants / short kits keep their original paint and share the mould without a second material',()=>{
  const {root,update,dispose}=setup()
  try{
    update(1,[partner,winger])
    const slide=(r:Participant)=>root(r).getObjectByName('SoftSlide')!.getObjectByName('Portable.satin') as Mesh
    const blue=slide(partner),orange=slide(winger)
    assert.equal(blue.material,orange.material)
    assert.equal(blue.geometry.index,orange.geometry.index)
    assert.equal(blue.geometry.attributes.position,orange.geometry.attributes.position)
    assert.notEqual(blue.geometry.attributes.color,orange.geometry.attributes.color)
    const actual=prop(kit.entities.find(k=>k.id===winger.toy) as Entity)
    const sample=actual.getObjectByName('SoftSlide')!.getObjectByName('Portable.satin') as Mesh
    assert.deepEqual(orange.geometry.attributes.color.array,sample.geometry.attributes.color.array)
    actual.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();o.material.dispose()}})
  }finally{dispose()}
})

test('participants / only the teammate answers, looks to the player and keeps the other hand downrange on firing',()=>{
  const {joint,root,update,dispose}=setup(true)
  const actors=[partner,winger,centre]
  const tool=(r:Participant)=>root(r).getObjectByName('participant:'+r.toy)!
  try{
    const observer:Vec=[-1,0,-2]
    const last=new Vector3()
    for(let i=0;i<116;i++){
      update(i,actors.map(a=>({...a,wave:i/HZ,headYaw:-.1})),observer)
      const hand=joint('handL',partner)
      if(i)assert(last.distanceTo(hand.position)<.051)
      last.copy(hand.position)
      if(i===44){
        assert(hand.position.y>1.45)
        assert(new Vector3(1,0,0).applyQuaternion(hand.quaternion).z<-.8)
        assert(joint('head',partner).rotation.y>.27)
        for(const actor of [winger,centre])assert(joint('handL',actor).position.y<1.2)
        for(const actor of actors)assert(new Vector3(0,0,-1).applyQuaternion(tool(actor).quaternion).y<-.35)
      }
    }
    assert(last.y<1.1)
    for(let i=116;i<161;i++){
      update(i,actors.map(a=>({...a,focus:1,pitch:.11,headYaw:.68})))
      for(const a of actors)for(const k of ['armL','armR'])assert(joint(k,a).scale.y<1.01)
    }
    const pad=palmOffset(.02,-1,'support',new Vector3())
      .applyQuaternion(joint('handL',partner).quaternion).add(joint('handL',partner).position)
    assert(pad.distanceTo(new Vector3(-.022,-.132,.065).applyQuaternion(tool(partner).quaternion).add(tool(partner).position))<.001)
    assert(joint('handL',winger).position.distanceTo(tool(winger).position)>.32)
    update(161,actors.map(a=>({...a,fire:0,crouch:.45,pitch:-.12})))
    for(const actor of actors){
      const e=kit.entities.find(k=>k.id===actor.toy) as Entity
      const frame=carryPose(e,'right',false,-.12,0,1,0)
      frame.p[1]-=.45*.35
      assert(tool(actor).position.distanceTo(new Vector3(...frame.p))<1e-6)
      assert(tool(actor).quaternion.angleTo(new Quaternion(...frame.q))<1e-6)
    }
  }finally{dispose()}
})

test('participants / footprints follow the lawn, cache the local plane and never lift a deck or the shot origin',()=>{
  const {scene,update,root,joint,dispose}=setup()
  const area=new Group(),geometry=new PlaneGeometry(5,5).rotateX(-Math.PI/2)
  const ink=new Uint8BufferAttribute(Array.from({length:4},()=>[0,0,0,4]).flat(),4,true)
  geometry.setAttribute('ink',ink)
  const tile=new Mesh(geometry,new MeshBasicMaterial())
  tile.name='campus.0.6.-3.3991';tile.position.y=.164
  area.name='五山 · 地形与分区';area.add(tile);scene.add(area)
  scene.updateMatrixWorld(true)
  let count=0,id='surface.ground.25.-9'
  const state={tick:0},cast=tile.raycast.bind(tile)
  tile.raycast=(ray,hits)=>{count++;cast(ray,hits)}
  const floor=participantGround({state,physics:{support:()=>({id,y:0})}} as unknown as World,scene)
  try{
    for(let n=0;n<28;n++){
      state.tick=n
      update(n,[{...partner,floor}])
    }
    assert.equal(count,1)
    const foot=joint('footL',partner),head=joint('head',partner)
    const tool=root(partner).getObjectByName('participant:kit.toy')!
    const at=tool.position.clone(),top=head.position.y
    assert(foot.position.y>.26)
    assert.equal(root(partner).position.y,0)
    id='surface.qilin-qilin37-floor.25.-10'
    update(++state.tick,[{...partner,floor}])
    assert(foot.position.y<.114)
    assert.equal(count,1)
    assert(Math.abs(head.position.y-top)<.01)
    assert(at.distanceTo(tool.position)<1e-6)
    id='surface.ground.25.-9'
    for(let i=0;i<ink.count;i++)ink.setW(i,0)
    state.tick+=HZ
    assert.equal(floor([0,0,0]),0)
    assert.equal(floor([.1,0,.2]),0)
    assert.equal(count,2)
  }finally{tile.material.dispose();geometry.dispose();area.removeFromParent();dispose()}
})
