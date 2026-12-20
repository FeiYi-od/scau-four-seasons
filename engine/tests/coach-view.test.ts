// SPDX-License-Identifier: MIT
// Synthetic compartment; the optional full Blender and WebGL exercise is
// scripts/inspection/coach-preview.mjs, outside clean-world test runs.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import type {Entity} from '../src/content/schema'
import type {TravelState} from '../src/kernel/protocol'
import {mountCoach} from '../src/view/vehicle/coach'
import {assignVehicle,vehicleLens} from '../src/view/vehicleLighting'

const spec={
  seat:[-.37,1.2,-3],foot:[-.2,.8,-3.6],grip:[-.15,1.54,-3.4],
  wheelbase:4,wheelRadius:.5,maxSpeed:12,steeringAxis:[0,.8,.6],
  offset:[0,1.55,0],summon:false,noRide:[],parking:[],
  cabin:{track:2,steeringRatio:10,headlights:[],entry:[[-1.8,0,-3]],steps:[[1.32,.25,-3]],
    eye:[-.37,2,-3],dashboard:{center:[0,1.6,-3.75],size:[.22,.108],normal:[0,.8,.6]}}
} as NonNullable<Entity['ride']>
const eye=new T.Vector3(...spec.cabin!.eye)
function sample(){
  const vehicle={steer:.22,speed:6,lastBell:-900,wheelTravel:3,frontTravel:3.4,odometer:32,corners:[3,4,2.5,3.5]}
  return {tick:40,hour:21,actor:{riding:'a',motion:{brake:false,forward:1}},
    vehicles:{a:vehicle,b:{...vehicle,speed:0,steer:0}}} as unknown as TravelState
}
function body(){
  const root=new T.Group(),common=new T.MeshStandardMaterial({emissive:0xfceedd})
  for(const role of ['body','cockpit','wheelFL','wheelFR','wheelRL','wheelRR','steering','headlamp','brake',
    'glassFront','glassDoorL','glassDoorR','doorL','doorR','stepL','stepR']){
    const o=new T.Mesh(new T.BoxGeometry(),common)
    o.userData.ws_part=role
    if(role.startsWith('door')||role.startsWith('glassDoor')||role.startsWith('step')){
      const side=role.endsWith('L')?-1:1
      o.position.set(side,1,-3)
      o.userData.ws_door={side,travel:role.startsWith('step')?[side*.32,-.14,0]:[side*.26,0,1.1]}
    }
    root.add(o)
  }
  return root
}
const part=(r:T.Object3D,k:string)=>r.children.find(o=>o.userData.ws_part===k) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b)
test('compartment view / independent steering arcs, lamp and glass materials survive reassignment',()=>{
  const s=sample(),before=JSON.stringify(s),a=body(),b=a.clone()
  const first=mountCoach(a,'a',spec),second=mountCoach(b,'b',spec)
  first(s,eye);second(s,new T.Vector3(14,0,0))
  const tan=Math.tan(.22)
  near(part(a,'wheelFL').rotation.y,Math.atan2(tan,1-tan/4))
  near(part(a,'wheelFR').rotation.y,Math.atan2(tan,1+tan/4))
  for(const [i,key] of ['FL','FR','RL','RR'].entries()){
    const wheel=part(a,'wheel'+key)
    assert.equal(wheel.rotation.order,'YXZ')
    near(wheel.rotation.x,-s.vehicles.a.corners![i]*2)
  }
  const shaft=2.2*(.54+.46/2.1),u=shaft/(5*Math.PI/3)
  const angle=Math.PI/4*u*(.7+.3*u*(3-2*u))
  const wheel=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,.8,.6),angle)
  near(part(a,'steering').quaternion.angleTo(wheel),0)
  assert.equal(part(b,'headlamp').material.emissiveIntensity,0)
  assert.equal(vehicleLens(a),part(a,'headlamp'))
  assert(part(a,'headlamp').material.emissiveIntensity>1.8)
  assert(part(a,'glassFront').material.opacity<part(b,'glassFront').material.opacity)
  assert(!part(a,'glassFront').material.depthWrite&&!part(a,'glassFront').castShadow)
  assert.equal(JSON.stringify(s),before)
  assignVehicle(a,'b')
  first(s,eye)
  assert.equal(part(a,'headlamp').material.emissiveIntensity,0)
  near(part(a,'wheelFR').rotation.y,0)
  assert(!a.getObjectByName('CoachDisplay'))
  first.dispose();second.dispose()
})

test('compartment view / only transfer side opens, reverses and retracts the matching step',()=>{
  const a=body(),draw=mountCoach(a,'a',spec),s=sample()
  const t={host:'a',kind:'mount',index:50,duration:100,side:-1} as NonNullable<TravelState['actor']['transition']>
  s.actor.transition=t;s.vehicles.a.steer=0
  draw(s,eye)
  near(part(a,'doorL').position.z,-1.9)
  near(part(a,'doorL').position.distanceTo(part(a,'glassDoorL').position),0)
  near(part(a,'stepL').position.x,-1.32);near(part(a,'stepL').position.y,.86)
  near(part(a,'doorR').position.z,-3)
  t.index=0;draw(s,eye)
  near(part(a,'doorL').position.z,-3);near(part(a,'stepL').position.x,-1)
  t.kind='dismount';t.side=1;t.index=50
  draw(s,eye)
  near(part(a,'doorR').position.z,-1.9)
  near(part(a,'doorL').position.x,-1)
  t.host='b';draw(s,eye)
  near(part(a,'doorR').position.z,-3)
  draw.dispose()
})

test('compartment view / offline dashboard creates no texture and uploads only on changed values',()=>{
  const a=body(),draw=mountCoach(a,'a',spec),s=sample()
  draw(s,new T.Vector3(30,0,0))
  assert(!a.getObjectByName('CoachDisplay'))
  draw(s,eye)
  const display=a.getObjectByName('CoachDisplay') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  assert(display&&display.material.map===null)
  const p=display.geometry.getAttribute('position') as T.BufferAttribute
  const version=p.version
  assert.deepEqual(display.userData.readout,{mode:'D',speed:22,time:'21:00'})
  draw(s,eye);assert.equal(p.version,version)
  s.vehicles.a.speed=-.95;s.actor.motion.forward=-1;draw(s,eye)
  assert.equal(display.userData.readout.mode,'R')
  assert.equal(p.version,version+1)
  s.actor.motion.brake=true;draw(s,eye)
  assert.equal(display.userData.readout.mode,'B')
  assert(part(a,'brake').material.emissiveIntensity>2.5)
  const {count}=display.geometry.drawRange
  assert(count&&count<=p.count)
  for(let i=0;i<count;i+=3){
    const v=(k:number)=>new T.Vector3().fromBufferAttribute(p,k)
    const normal=v(i+1).sub(v(i)).cross(v(i+2).sub(v(i)))
    assert(normal.z>0,'readout faces the driver')
  }
  let disposed=0
  display.geometry.addEventListener('dispose',()=>disposed++)
  display.material.addEventListener('dispose',()=>disposed++)
  draw.release();draw.release()
  assert.equal(disposed,2)
  assert(!a.getObjectByName('CoachDisplay'))
  draw(s,eye)
  assert.notEqual(a.getObjectByName('CoachDisplay'),display)
  draw.dispose()
  assert(!a.getObjectByName('CoachDisplay'))
})
