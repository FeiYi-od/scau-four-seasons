// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,Mesh,Quaternion,SkinnedMesh,Vector3} from 'three'
import cart from '../content/packs/campus.cart.json'
import {PackSchema} from '../src/content/schema'
import type {Vehicle} from '../src/kernel/protocol'
import {cabinWheels} from '../src/systems/cabin'
import {stride} from '../src/systems/stride'
import {prop} from '../src/view/props'
import {cartContact,mountCart} from '../src/view/vehicle/cart'
import {createAvatar} from '../src/view/avatar'

const entity=PackSchema.parse(cart).entities!.find(e=>e.id==='fleet.cart')!,spec=entity.ride!
const keys=['FL','FR','RL','RR'] as const
test('cart / original outline, shared assemblies and independent caster pivots',()=>{
  const mesh=prop(entity),box=new Box3().setFromObject(mesh,true)
  // Reference export from Campus-Cart at a917ce3 after the metre conversion
  // and origin shift. Keep the four authored caster angles for inspection.
  assert(box.min.distanceTo(new Vector3(-.2216714,0,-.3710901))<.0002)
  assert(box.max.distanceTo(new Vector3(.2286382,.94045,.4186862))<.0002)
  const parts:Mesh[]=[]
  mesh.traverse(m=>{if(m instanceof Mesh)parts.push(m)})
  assert.equal(parts.length,10)
  assert.equal(new Set(parts.map(m=>m.geometry)).size,4)
  assert.equal(new Set(parts.map(m=>m.material)).size,1)
  const pose=mountCart(mesh,spec)
  const v:Vehicle={speed:2,odometer:0,wheelTravel:2,frontTravel:2,support:0,pitch:0,roll:0,
    side:0,steer:.7,steerRate:0,yaw:0,lastBell:0,corners:[1.8,2.2,-.8,.9],springs:[0,.019,.023,.006]}
  pose(v)
  const expected=cabinWheels(spec,v)
  for(const [i,key] of keys.entries()){
    const {steer,travel}=expected[key],pivot=mesh.getObjectByName('Swivel.'+key)!,hub=mesh.getObjectByName('Hub.'+key)!
    const track=i<2?spec.cart!.track:spec.cart!.rearTrack
    const base=new Vector3((i%2?1:-1)*track/2,v.springs![i],(i<2?-1:1)*spec.wheelbase/2)
    const axle=new Vector3(0,spec.wheelRadius,spec.cart!.trail).applyAxisAngle(new Vector3(0,1,0),steer).add(base)
    assert(pivot.position.distanceTo(base)<1e-6)
    assert(hub.getWorldPosition(new Vector3()).distanceTo(axle)<1e-6)
    assert(Math.abs(hub.rotation.x+travel/spec.wheelRadius)<1e-6)
  }
})

test('cart / both palms and every finger stay on the rail while walking, turning and reversing on slopes',()=>{
  const a=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  try{
    const mesh=prop(entity)
    const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=skin.geometry.attributes
    // Use the same six actual contact patches as the bike grip test.
    const hand:[number,number,number][]=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ray=z+.069*(y-.752)
      if(y>.88||sleeve.getX(i)<.95)continue
      const pad=y>.825?5:y>.79&&Math.abs(x)<.276&&z<-.004?0:ray<.0055?1:ray<.03317?2:ray<.0563?3:4
      hand.push([i,x<0?-1:1,pad])
    }
    mesh.position.set(-14,2.5,38)
    let phase=.25,tick=0,yaw=1.7
    const v=new Vector3(),shoe:number[]=[]
    const advance=(pitch:number,speed:number,strafe:number,progress?:number)=>{
      tick++;yaw+=strafe/80
      mesh.rotation.set(pitch,yaw,.4*pitch,'YXZ')
      a.root.rotation.set(0,yaw,0)
      a.root.position.set(0,0,spec.seat[2]).applyQuaternion(mesh.quaternion).add(mesh.position)
      const cart=progress===undefined?undefined:cartContact(mesh,a.root,spec.grip,progress)
      phase=stride(phase,Math.hypot(speed,strafe),[strafe,0,-speed],0).phase
      a.update({action:'free',time:tick/90,dt:1/90,speed,strafe,yaw,looking:strafe*.37,grounded:true,vertical:0,
        pitch:-.12,charge:0,release:0,steer:0,carry:null,held:null,ride:null,cart,stridePhase:phase,ground:{rise:0,height:()=>0}})
      a.root.updateMatrixWorld(true)
      return cart
    }
    for(let i=0;i<=30;i++)advance(0,0,0,i/30)
    for(const [pitch,speed,strafe] of [[0,0,0],[0,1.35,0],[0,3.3,-1.1],[.14,1.3,1.1],[-.18,-1.2,0],[0,0,0]]){
      for(let t=0;t<154;t++){
        const grip=advance(pitch,speed,strafe,1)!
        if(t<55||t%5)continue
        if(speed===1.35)shoe.push(a.rig.footL.position.z)
        const q=new Quaternion(...grip.orientation).invert()
        for(const side of [-1,1]){
          const k=side<0?'L':'R',wrist=a.rig[`hand${k}`]
          const forearm=wrist.position.clone().sub(a.rig[`elbow${k}`].position)
          assert(forearm.angleTo(new Vector3(0,-1,0).applyQuaternion(wrist.quaternion))<.23,'wrist not aligned with the push')
          const cuff=a.rig[`wrist${k}`]
          assert(cuff.quaternion.angleTo(a.rig[`sleeve${k}`].quaternion)<.9,'pronation concentrated at the cuff')
          assert(a.rig[`arm${k}`].scale.y<1.01)
          const centre=new Vector3(...grip.centre),gaps=Array(6).fill(Infinity)
          for(const [idx,s,pad] of hand)if(s===side){
            skin.applyBoneTransform(idx,v.fromBufferAttribute(p,idx)).sub(centre).applyQuaternion(q)
            gaps[pad]=Math.min(gaps[pad],Math.hypot(v.y,v.z)-grip.radius)
          }
          for(const gap of gaps)assert(Math.abs(gap)<.005,'lost finger contact at '+gap)
        }
      }
    }
    assert(Math.max(...shoe)-Math.min(...shoe)>.36,'legs did not walk')
    const wrist=a.rig.handR.position,last=wrist.clone()
    advance(0,0,0)
    assert(wrist.distanceTo(last)<.02,'snap on release')
    for(let i=0;i<36;i++)advance(0,0,0)
    assert(wrist.distanceTo(last)>.2,'still gripping after release')
  }finally{a.dispose()}
})

test('cart / turning steps plant clear of both rear casters and their uprights',()=>{
  const a=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  const mesh=prop(entity),skin=a.root.getObjectByName('player-skin') as SkinnedMesh
  const p=skin.geometry.attributes.position,v=new Vector3(),shoe:number[]=[]
  for(let i=0;i<p.count;i++)if(p.getY(i)<.19)shoe.push(i)
  const track=spec.cart!.rearTrack/2,pivot=spec.wheelbase/2
  const fork=mesh.getObjectByName('Swivel.RR')!
  fork.rotation.y=0
  const box=new Box3().setFromObject(fork,true)
  let phase=.25,tick=0,yaw=0,nearest=Infinity
  try{
    // Travel speed and wheel angles from a partial turn on the plaza.
    // The operator takes a wider arc than the rear axle does.
    for(const [speed,steer] of [[1.55,-.104],[1.55,.104],[2.28,-.122],[4.8,.131]]){
      const rate=speed*Math.tan(steer)/spec.wheelbase,strafe=(spec.seat[2]-pivot)*rate
      for(let t=0;t<128;t++){
        tick++;yaw+=rate/90
        mesh.rotation.set(0,yaw,0)
        a.root.rotation.copy(mesh.rotation)
        a.root.position.set(0,0,spec.seat[2]).applyQuaternion(mesh.quaternion)
        phase=stride(phase,Math.hypot(speed,strafe),[strafe,0,-speed],0).phase
        a.update({action:'free',time:tick/90,dt:1/90,speed,strafe,yaw,looking:0,grounded:true,vertical:0,
          pitch:-.12,charge:0,release:0,steer,carry:null,held:null,ride:null,cart:cartContact(mesh,a.root,spec.grip,1),
          stridePhase:phase,ground:{rise:0,height:()=>0}})
        if(t%3)continue
        a.root.updateMatrixWorld(true)
        for(const idx of shoe){
          skin.applyBoneTransform(idx,v.fromBufferAttribute(p,idx))
          v.x=Math.abs(v.x);v.z+=spec.seat[2]
          const upright=Math.hypot(v.x-track,Math.max(0,.113-v.y,v.y-.205),v.z-pivot)-.0128
          nearest=Math.min(nearest,box.distanceToPoint(v),upright)
        }
      }
    }
    assert(nearest>.003,'shoe inside rear caster clearance: '+nearest)
  }finally{a.dispose()}
})
