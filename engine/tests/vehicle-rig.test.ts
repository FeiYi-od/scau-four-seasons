// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {checkRig} from '../src/content/blenderVehicle'
import {mountRig} from '../src/view/vehicle/rig'
import {rest,type TravelState} from '../src/kernel/protocol'
import type {Entity} from '../src/content/schema'

function sample(){
  const e:Entity={id:'author.bike',name:'车',p:[0,.62,0],body:{mode:'kinematic',shape:'box',size:[.65,1.2,1.6]},
    view:{kind:'vehicle',asset:'bike',offset:[0,-.62,0]},
    ride:{frontHub:[0,.2,-.5],rearHub:[0,.2,.5],steeringPivot:[0,.46,-.35],steeringAxis:[0,1,0],offset:[0,.62,0],
      seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.08,.23,-.08],wheelRadius:.2,wheelbase:1,
      maxSpeed:5,summon:true,parking:[]}}
  const nodes=[
    {name:'Frame',extras:{ws_part:'frame'},mesh:0,children:[1,2,4,6]},
    {name:'RearWheel',extras:{ws_part:'rear'},translation:[0,.2,.5],mesh:1},
    {name:'Steering',extras:{ws_part:'steering'},translation:[0,.46,-.35],mesh:0,children:[3,5,7]},
    {name:'FrontWheel',extras:{ws_part:'front'},translation:[0,-.26,-.15],mesh:1},
    {name:'VehicleSeat',extras:{ws_part:'seat'},translation:[0,.72,.21]},
    {name:'VehicleGrip',extras:{ws_part:'grip'},translation:[.22,.54,.17]},
    {name:'VehicleFoot',extras:{ws_part:'foot'},translation:[.08,.23,-.08]},
    {name:'VehicleSpeed',extras:{ws_part:'speed',ws_width:.11,ws_height:.072,ws_accent:'#ff8844'},translation:[0,.56,.15]}
  ]
  const links=Object.fromEntries(nodes.map((n,i)=>[i?e.id+'.'+n.extras.ws_part:e.id,
    {role:i?'part':'vehicle',node:n.name,pieces:n.mesh===undefined?[]:['piece'],host:i?e.id:undefined}]))
  const file={nodes,scene:0,scenes:[{nodes:[0]}],buffers:[{}],
    meshes:[0,1].map(POSITION=>({primitives:[{attributes:{POSITION,NORMAL:2}}]})),
    accessors:[{min:[-.2,.02,-.1],max:[.2,.45,.1]},{min:[-.04,-.2,-.2],max:[.04,.2,.2]},{}]}
  return {file,e,links,check:()=>checkRig(file,e,'bike',links)}
}
test('Blender rig / independently verify parentage, dimensions, controls and marker links',()=>{
  sample().check()
  for(const [edit,reason] of [
    [({file})=>file.nodes[2].children!.push(1),/duplicate-parent/],
    [({file})=>file.nodes[5].translation![0]=.12,/pivot-grip/],
    [({file})=>file.accessors[1].min![1]=-.164,/radius-front|radius-rear/],
    [({file})=>file.nodes[7].extras.ws_width=1.4,/ws_width/],
    [({e})=>e.ride!.seat[1]=.1,/contact/],
    [({links})=>links['author.bike.grip'].node='Frame',/link-grip/],
  ] as [(value:ReturnType<typeof sample>)=>void,RegExp][]){
    const fixture=sample()
    edit(fixture);assert.throws(fixture.check,reason)
  }
})
test('a new author’s neutral material can be shared by frame, headlamp and stop lamp',()=>{
  const material=new T.MeshStandardMaterial()
  const mesh=new T.Group()
  assert.equal(mountRig(mesh,'r'),undefined)
  mesh.userData.ws_part='frame'
  function part(tag:string){
    const m=new T.Mesh(new T.BoxGeometry(),material)
    m.userData.ws_part=tag
    mesh.add(m);return m
  }
  const head=part('headlamp'),tail=part('stop'),lever=part('brake-left')
  lever.userData.ws_angle=.27
  const update=mountRig(mesh,'r')!
  const s={actor:{riding:'r',motion:rest()},hour:12,vehicles:{r:{speed:4}}} as unknown as TravelState
  const tick=()=>update(s,new T.Vector3())
  tick()
  assert.notEqual(head.material,material);assert.notEqual(tail.material,head.material)
  assert.equal(lever.material,material)
  const day=head.material.emissiveIntensity
  s.hour=20;tick()
  assert(head.material.emissiveIntensity>day)
  const running=tail.material.emissiveIntensity
  s.actor.motion.brake=true;tick();tick()
  assert(Math.abs(lever.rotation.y-.27)<1e-6)
  assert(tail.material.emissiveIntensity>running)
  s.actor.riding=null;s.vehicles.r.coast={cause:8};tick()
  assert.equal(tail.material.emissiveIntensity,running)
  assert.equal(lever.rotation.y,0)
  delete s.vehicles.r.coast;tick()
  assert.equal(head.material.emissiveIntensity,0)
  assert.equal(tail.material.emissiveIntensity,0)
  assert.equal(material.emissive.getHex(),0)
})
