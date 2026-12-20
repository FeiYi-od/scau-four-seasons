// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {furniture} from '../src/view/grounds/furniture'
import {modelLamps,roadLamps,type StreetLamp} from '../src/view/lighting/streetSources'
import {StreetLights,streetGain} from '../src/view/lighting/street'
import {StreetCasters} from '../src/view/lighting/streetCasters'

test('the directed lower diagonal survives a graded surface; incidental paint does not emit',()=>{
  const out:StreetLamp[]=[],add=(lamp:StreetLamp)=>out.push(lamp)
  const p=Int16Array.from([
    0,0,0,580,-40,293,0,-45,293, 0,0,0,0,-45,293,580,-40,293,
    0,0,0,580,0,293,0,0,293, 0,0,0,2500,0,293,0,0,293,
  ])
  const ink=new Uint8Array(48)
  for(let i=0;i<12;i++)ink.set([243,241,232,30],i*4)
  ink[27]=0
  roadLamps(p,ink,12,7,21,.001,'fixture',240,add)
  assert.equal(out.length,1)
  const [s]=out
  assert.equal(s.ref,'fixture:240')
  assert.equal(s.role,1)
  assert(Math.abs(s.x-12.29)<.0001&&Math.abs(s.y-6.98)<.0001&&Math.abs(s.z-21.1465)<.0001)
})
test('arena lights follow GLB transforms and promenade fittings; signs and indoor lights are excluded',async()=>{
  const loader=new GLTFLoader().register(()=>({name:'no_images',loadTexture:async()=>new T.Texture()}))
  const bytes=gunzipSync(readFileSync('public/models/arena.glb.gz'))
  const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  const points:StreetLamp[]=[],add=(p:StreetLamp)=>points.push(p)
  scene.position.set(14,3,2)
  modelLamps(scene,add)
  assert.equal(points.filter(p=>p.source==='lantern').length,12)
  assert.equal(points.filter(p=>p.source==='arcade').length,18)
  const doors=points.filter(p=>p.source==='entry')
  assert.equal(doors.length,7)
  assert(doors.every(p=>Math.abs(p.z-518.687)<.004&&Math.abs(p.y-7.018)<.004))
  const furnitureRoot=new T.Group()
  furniture(furnitureRoot,[{id:'streetlight-fixture',center:[2,3,5],size:[.2,6,.2]}])
  modelLamps(furnitureRoot,add)
  assert.equal(points.length,38)
  const lamp=points.at(-1)!
  assert.equal(lamp.source,'promenade')
  assert(Math.abs(lamp.x-2)<.001&&Math.abs(lamp.z-5.88)<.001)
})
test('street lighting never adds world lights, reuploads on rest or keeps stale light after travel',()=>{
  const scene=new T.Scene(),street=new StreetLights(scene,false,false)
  const p:StreetLamp={source:'road',role:2,x:0,y:6,z:1,ref:'a'}
  const eye=new T.Vector3()
  street.add(p)
  street.update(eye,1)
  assert.equal(street.metrics.bytes,0)
  assert.equal(street.metrics.gain,0)
  assert(streetGain(.4)>0&&streetGain(.4)<1)
  street.update(eye,0)
  assert.equal(street.metrics.active,1)
  assert(street.metrics.bytes<=84*1024)
  assert(!scene.children.some(c=>c instanceof T.Light))
  const texture=street.uniforms.streetGrid.value!
  assert(texture.image.data?.some(x=>x!==0))
  street.add(p)
  street.update(eye.set(1,0,2),0)
  assert.equal(street.metrics.updates,1)
  street.update(eye.set(-126,0,89),0)
  assert.equal(street.metrics.active,0)
  assert(texture.image.data?.every(x=>x===0))
  assert.equal(street.metrics.updates,2)
})

test('lamp shadows follow the presented joints and wheel sockets, including parked and hidden vehicles',()=>{
  const avatar=new T.Group(),bike=new T.Group(),shadow=new StreetCasters()
  for(const id of ['hip','thorax','head','kneeL','footL','kneeR','footR']){
    const bone=new T.Bone()
    bone.name=id;avatar.add(bone)
  }
  avatar.position.set(2,0,4)
  avatar.getObjectByName('footL')!.position.set(.11,.064,.3)
  shadow.setAvatar(avatar)
  bike.position.set(1,0,5);bike.rotation.y=Math.PI/2
  shadow.vehicle(bike,{frontHub:[0,.2,-.5],rearHub:[0,.2,.5],offset:[0,.62,0],
    seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.08,.23,-.08],wheelRadius:.2,wheelbase:1,
    steeringAxis:[0,1,0],maxSpeed:5,summon:true,parking:[]})
  shadow.update(new T.Vector3())
  assert(shadow.points[4].distanceTo(new T.Vector3(2.11,.064,4.3))<.001)
  assert(shadow.points[7].distanceTo(new T.Vector3(.5,.2,5))<.001)
  bike.visible=false
  avatar.getObjectByName('footL')!.position.z-=.5
  shadow.update(new T.Vector3())
  assert(shadow.points[7].y< -100)
  assert(shadow.points[4].distanceTo(new T.Vector3(2.11,.064,3.8))<.001)
})
