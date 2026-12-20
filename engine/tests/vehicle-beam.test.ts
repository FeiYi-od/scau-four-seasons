// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {HZ,type Vehicle} from '../src/kernel/protocol'
import {lowBeam,VehicleBeam} from '../src/view/vehicleBeam'

function fixture(compact=false,software=false){
  const scene=new T.Scene(),beam=new VehicleBeam(scene,compact,software)
  const parked:Vehicle={speed:0,odometer:0,wheelTravel:0,frontTravel:0,support:1,pitch:0,
    roll:0,side:1,steer:0,steerRate:0,yaw:0,lastBell:-HZ}
  const state:Parameters<VehicleBeam['update']>[0]={hour:21,tick:1,actor:{p:[0,0,0],riding:'bike'},
    vehicles:{bike:{...parked},other:{...parked}}}
  function mount(id:string,x:number){
    const root=new T.Group(),fork=new T.Group(),node=new T.Object3D()
    root.position.set(x,.21,2);fork.position.set(0,.56,-.45);node.position.z=-.04
    node.userData.ws_part='headlamp'
    fork.add(node);root.add(fork);scene.add(root)
    beam.attach(id,root)
    return {root,fork,node}
  }
  const lamp=()=>scene.children.find(o=>o instanceof T.SpotLight) as T.SpotLight|undefined
  return {scene,beam,state,mount,lamp}
}

test('an authored lens reserves one unlit slot without a shadow pass or full cookie',()=>{
  const {beam,state,mount,lamp}=fixture()
  beam.attach('other',new T.Group());beam.update(state)
  assert.equal(lamp(),undefined)
  mount('bike',1);state.hour=12;beam.update(state)
  const slot=lamp()!,idle=slot.map!
  assert(slot.visible)
  assert.equal(slot.intensity,0)
  assert.equal(slot.shadow.map,null)
  assert(!slot.shadow.autoUpdate&&!slot.shadow.needsUpdate)
  assert(idle instanceof T.DataTexture)
  assert.equal(idle.image.data?.byteLength,4)
  assert.equal(idle.image.width,1)
  assert.equal(idle.image.height,1)
  assert.equal(beam.metrics,undefined)
  state.hour=18.7;beam.update(state)
  const dusk=slot.intensity,cookie=slot.map!
  assert(cookie instanceof T.DataTexture)
  assert.equal(cookie.image.width,128)
  const {data,width,height}=cookie.image
  assert(data instanceof Uint16Array)
  for(const x of [0,29,63,64,100,127])for(const y of [0,40,60,64,72,127]){
    const expected=T.DataUtils.toHalfFloat(lowBeam((2*x+1)/width-1,(2*y+1)/height-1))
    assert.equal(data[4*(y*width+x)],expected)
  }
  assert(slot.shadow.needsUpdate)
  state.hour=21;beam.update(state)
  assert(dusk>0&&dusk<slot.intensity)
  state.hour=10;beam.update(state)
  assert.equal(slot.map,idle)
  assert(slot.visible&&slot.castShadow)
  assert.equal(slot.intensity,0)
  assert(!slot.shadow.needsUpdate)
  assert.equal(beam.metrics,undefined)
  state.actor.riding=null;state.hour=23;beam.update(state)
  assert.equal(slot.intensity,0)
  state.actor.riding='bike';beam.update(state)
  assert.equal(lamp(),slot)
  assert.equal(slot.map,cookie)
  assert(slot.shadow.needsUpdate)
})

test('the lens follows a leaned and pitched fork and only moving optics refresh immediately',()=>{
  const {beam,state,mount,lamp}=fixture()
  const {root,fork,node}=mount('bike',2)
  root.rotation.set(-.05,1.1,.14,'YXZ')
  beam.update(state)
  const light=lamp()!
  assert.equal(light.shadow.mapSize.width,512)
  assert.equal(light.castShadow,true)
  assert(light.shadow.needsUpdate)
  light.shadow.needsUpdate=false
  state.tick++;beam.update(state)
  assert(!light.shadow.needsUpdate)
  const initial=new T.Vector3(...beam.metrics!.direction)
  fork.rotation.y=.42;beam.update(state)
  assert(light.shadow.needsUpdate)
  const d=new T.Vector3(...beam.metrics!.direction)
  assert(d.angleTo(initial)>.4)
  assert(d.angleTo(node.getWorldDirection(new T.Vector3()).negate())<.06)
  assert(light.position.distanceTo(node.getWorldPosition(new T.Vector3()))<.025)
  light.shadow.needsUpdate=false
  state.tick+=HZ/10;beam.update(state)
  assert(light.shadow.needsUpdate)
  state.actor.riding=null;beam.update(state)
  assert.equal(light.intensity,0)
  assert(!light.shadow.needsUpdate)
})

test('one projected map follows rider priority then the closest rolling vehicle',()=>{
  const {beam,state,mount,lamp,scene}=fixture(true)
  const {root}=mount('bike',4)
  mount('other',1)
  state.vehicles.other.coast={cause:1};beam.update(state)
  const light=lamp()!
  assert.equal(light.shadow.mapSize.width,256)
  assert.equal(beam.metrics!.id,'bike')
  state.actor.riding=null;state.vehicles.bike.coast={cause:2};beam.update(state)
  assert.equal(beam.metrics!.id,'other')
  state.vehicles.other.coast=undefined;beam.update(state)
  assert.equal(beam.metrics!.id,'bike')
  assert.equal(scene.children.filter(o=>o instanceof T.SpotLight).length,1)
  root.visible=false;beam.update(state)
  assert.equal(light.intensity,0)
  assert(!light.shadow.needsUpdate)
})

test('the software path keeps the cookie and requires no shadow pass',()=>{
  const {beam,state,mount,lamp}=fixture(false,true)
  mount('bike',0);beam.update(state)
  assert(lamp()!.map)
  assert.equal(lamp()!.castShadow,false)
  assert.equal(beam.metrics!.shadow,0)
  // A soft cutoff limits glare above the road. The near fan cannot swamp the
  // rider with a white patch from inverse-square falloff.
  assert(lowBeam(0,0)>.95)
  assert(lowBeam(.4,0)>lowBeam(.85,0))
  assert(lowBeam(0,.18)<.03)
  assert(lowBeam(0,-.48)<.01)
  assert(lowBeam(0,-.12)>lowBeam(0,-.22))
})
