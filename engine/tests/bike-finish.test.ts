// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {campusMotor} from '../src/adapters/campusFleet'
import type {Entity} from '../src/content/schema'
import {chassis} from '../src/view/vehicle/models'
import {mountRig} from '../src/view/vehicle/rig'
import {assignVehicle} from '../src/view/vehicleLighting'
import {rest,type TravelState} from '../src/kernel/protocol'

const at=(root:T.Object3D,name:string)=>root.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
function compile(m:T.MeshStandardMaterial){
  const shader={...T.ShaderLib.standard,uniforms:{} as Record<string,T.IUniform>}
  m.onBeforeCompile(shader as Parameters<T.Material['onBeforeCompile']>[0],{} as T.WebGLRenderer)
  return shader
}
for(const key of ['cycle','moped'])test(key+' / sky, rain film, lens and rotating tread share the original palette and mesh',async()=>{
  const bytes=readFileSync('public/models/'+key+'.glb.gz')
  const digest=createHash('sha256').update(bytes).digest('hex')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')
  const fake=chassis(scene),bike=chassis(scene)
  assert.equal(campusMotor(fake,'0'.repeat(64),'a'),undefined)
  const coat=campusMotor(bike,digest,'a')
  assert(coat)
  const tick=mountRig(bike,'a')
  assert(tick)
  const state={actor:{riding:'a',motion:rest()},tick:111,hour:21,weather:{wet:.58},
    vehicles:{a:{speed:3,odometer:7,lastBell:0}}} as unknown as TravelState
  const frozen=structuredClone(state),eye=new T.Vector3()
  coat(state,eye);tick(state,eye)
  for(const part of ['Frame','FrontWheel','RearWheel','Steering','VehicleStop',...(key==='moped'?['VehicleHeadlamp']:[])]){
    const raw=at(scene,part),node=at(bike,part),other=at(fake,part)
    assert.equal(other.material,raw.material)
    assert.notEqual(node.material,raw.material)
    assert.equal(node.geometry.index,raw.geometry.index)
    for(const k of Object.keys(raw.geometry.attributes))
      assert.equal(node.geometry.getAttribute(k),raw.geometry.getAttribute(k))
    const {uniforms,fragmentShader}=compile(node.material)
    assert(fragmentShader.includes('wsSkyFinish(')&&fragmentShader.includes('wsFinish.x'))
    assert.equal(uniforms.wsWet.value,.58)
    assert.equal(uniforms.wsSection.value.x,part.endsWith('Wheel')?(key==='cycle'?.322:.211):0)
    const lamp=uniforms.wsLamp.value as T.Vector3
    assert.equal(lamp.z,part==='VehicleHeadlamp'?1:part==='VehicleStop'?-1:0)
    if(lamp.z){
      assert(lamp.x>.04&&lamp.y>.02)
      assert(node.material.emissiveIntensity>0)
      assert.equal(raw.material.emissive.getHex(),0)
    }
  }
  assert.deepEqual(state,frozen)
  const steering=at(bike,'Steering'),{uniforms}=compile(steering.material)
  const plate=uniforms.wsPlate.value as T.Vector4,reading=uniforms.wsReading.value as T.Vector2
  const pos=steering.geometry.getAttribute('position'),index=steering.geometry.index!
  const inside=(i:number)=>Math.abs(pos.getY(i)-plate.x)<.00001&&Math.abs(pos.getX(i))<plate.z*.50001&&
    Math.abs(pos.getZ(i)-plate.y)<plate.w*.50001
  let hits=0
  for(let i=0;i<index.count;i+=3)if([i,i+1,i+2].every(j=>inside(index.getX(j))))hits++
  assert.equal(hits,2,'only the original two glass triangles')
  assert.deepEqual(reading.toArray(),[11,key==='cycle'?0:1])
  const stop=at(bike,'VehicleStop').material
  const before=stop.emissiveIntensity
  state.actor.motion.brake=true
  coat(state,eye);tick(state,eye)
  assert(stop.emissiveIntensity>before)
  assert.equal(reading.y,key==='cycle'?0:2)
  state.actor.riding=null
  coat(state,eye);tick(state,eye)
  assert.equal(reading.x,-1)
  assert.equal(stop.emissiveIntensity,0)
  state.vehicles.b={...state.vehicles.a,speed:1.87,coast:{cause:1}}
  assignVehicle(bike,'b')
  coat(state,eye)
  assert.equal(reading.x,7)
})

for(const key of ['blue','yellow','moped','cycle'])test(key+' / fleet prints match real panels and follow reused parking slots',async()=>{
  const bytes=readFileSync('public/models/'+key+'.glb.gz')
  const digest=createHash('sha256').update(bytes).digest('hex')
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(gunzipSync(bytes)).buffer,'')
  const root=chassis(scene),numbered=key==='blue'||key==='yellow'
  const defs=new Map<string,Entity>([
    ['a.998',{id:'a.998',p:[0,0,0],name:'A · '+(numbered?'004':'P0102'),tags:['shared']}],
    ['b',{id:'b',p:[0,0,0],name:'B · '+(numbered?'187':'L0901'),tags:['shared']}],
    ['demo',{id:'demo',p:[0,0,0],name:'C · 006'}],
    ['blank',{id:'blank',p:[0,0,0],name:'D',tags:['shared']}]
  ])
  const motor=campusMotor(root,digest,'a.998',0,false,defs)!
  const state={actor:{riding:null,motion:rest()},hour:12,weather:{wet:0},
    vehicles:Object.fromEntries([...defs.keys()].map(k=>[k,{speed:0,odometer:0,lastBell:-1000}]))} as unknown as TravelState
  const mesh=at(root,key==='cycle'?'Steering':'Frame')
  const {uniforms}=compile(mesh.material)
  const serial=uniforms.wsSerial.value as T.Vector2
  const update=(id:string,expected:number[])=>{
    assignVehicle(root,id)
    motor(state,new T.Vector3())
    assert.deepEqual(serial.toArray(),expected)
  }
  update('a.998',numbered?[0,4]:[12,102])
  update('b',numbered?[0,187]:[11,901])
  update('demo',[-1,0])
  update('blank',[-1,0])
  update('a.998',numbered?[0,4]:[12,102])
  if(key==='cycle')return // original LCD triangles checked above
  if(key==='moped')assert.equal(compile(at(root,'Steering').material).uniforms.wsSerial.value,serial)
  const {x:y,y:z,z:slope,w:pitch}=uniforms.wsTransfer.value as T.Vector4
  const direction=new T.Vector3(0,0,-Math.sign(pitch))
  const rgb=mesh.geometry.getAttribute('color')
  for(let i=-6;i<=6;i++)for(let j=-3;j<=3;j++){
    const target=new T.Vector3(i*.012,y+j*.009,z+slope*j*.009)
    const hit=new T.Raycaster(target.clone().addScaledVector(direction,-.08),direction).intersectObject(mesh,false)[0]
    assert(hit?.face&&target.distanceTo(hit.point)<.00046,'flat printed area must be unobstructed')
    const actual=new T.Color().fromBufferAttribute(rgb as T.BufferAttribute,hit.face.a).getHexString()
    assert.equal(actual,key==='blue'?'037bdf':key==='yellow'?'121316':'e0dcca')
  }
})
