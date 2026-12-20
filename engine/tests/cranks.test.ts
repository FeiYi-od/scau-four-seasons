// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {ready} from '../src/kernel/physics'
import {pedalPose} from '../src/systems/riding'
import {dist} from '../src/kernel/math'
import type {Pack} from '../src/content/schema'
import type {Cmd} from '../src/kernel/protocol'
await ready()
const def=compile(loadSources('campus'),'campus')
const id='fleet.cycle',spec=def.entities.find(e=>e.id===id)!.ride!,bike=spec.pedals!
const testMotion=(forward:number,brake=false):Cmd=>({type:'move',forward,right:0,brake})

test('cranks / power, freewheel, reverse, independent chassis, save and command replay',()=>{
  const w=new World(def),other=new World(def)
  try{
    w.advance(17);w.run({type:'summon',id});w.advance(25)
    assert.equal(w.focus()?.id,id)
    w.run({type:'use'});w.advance(w.actor.transition!.duration+3)
    assert.equal(w.actor.riding,id)
    const v=w.state.vehicles[id]
    w.run(testMotion(1));w.advance(194)
    assert(v.speed>4&&v.crank!<0)
    assert(Math.abs(v.crank!*spec.wheelRadius*bike.ratio+v.wheelTravel)<1e-6)
    const {crank,odometer,speed}=v
    const save=structuredClone(w.save())
    other.load(save)
    for(const world of [w,other]){
      world.run(testMotion(0));world.advance(66)
      const u=world.state.vehicles[id]
      assert.equal(u.crank,crank);assert(u.odometer>odometer+1&&u.speed>0&&u.speed<speed)
      world.run(testMotion(0,true));world.advance(128)
      assert.equal(u.speed,0);assert.equal(u.crank,crank)
      world.run(testMotion(-1));world.advance(70)
      assert(u.crank!>crank!&&u.speed<0)
      for(const e of world.rides)if(e.id!==id)assert.equal(world.state.vehicles[e.id].crank,e.ride!.pedals?0:undefined)
    }
    assert.deepEqual(w.save(),other.save())
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    const before=w.save()
    for(const [key,value] of [[id,undefined],[id,1e7],[id,NaN],['fleet.moped',0]] as const){
      const invalid=structuredClone(before)
      invalid.state.vehicles[key].crank=value
      assert.throws(()=>w.load(invalid),/invalid-vehicle/)
      assert.deepEqual(w.save(),before)
    }
  }finally{other.dispose();w.dispose()}
})

test('cranks / opposed pedal axles stay circular through 720 samples, sole pitch follows the return',()=>{
  assert(dist(pedalPose(bike,1,0).point,spec.foot)<.00001)
  for(let k=0;k<720;k++){
    const angle=k*Math.PI/360
    const right=pedalPose(bike,1,angle,1),left=pedalPose(bike,-1,angle,1)
    assert(Math.abs(right.up+left.up)<1e-5&&Math.abs(right.aft+left.aft)<1e-5)
    assert(Math.abs(right.up**2+right.aft**2-1)<1e-6)
    if(right.aft>.92)assert(right.pitch<-.29)
    if(right.aft<-.92)assert(right.pitch>.016)
    for(const p of [left,right]){
      const y=p.point[1]-Math.cos(p.pitch)*bike.shoeOffset-bike.pivot[1]
      const z=p.point[2]-Math.sin(p.pitch)*bike.shoeOffset-bike.pivot[2]
      assert(Math.abs(Math.hypot(y,z)-.153)<.00001)
      assert(p.point[1]>.14)
    }
  }
})

test('cranks / another author can define the drive by data without a campus model',()=>{
  const data:Pack={schema:1,id:'lab',map:'lab',title:'工坊',spawn:'lab.start',entities:[
    {id:'lab.start',name:'起点',p:[0,0,0],anchor:{target:[1,0,0]}},
    {id:'lab.slab',name:'步道',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[16,.2,16]}},
    {id:'lab.pedals',name:'自定义踏板',p:[0,.57,-3],body:{mode:'kinematic',shape:'box',size:[.74,1.1,1.95]},
      ride:{...structuredClone(spec),pedals:{...structuredClone(bike),ratio:1.88},parking:[],noRide:[]}}
  ]}
  const build=()=>compile([{file:'lab.json',data}],'lab')
  assert.equal(build().entities.find(e=>e.ride)?.ride?.pedals?.ratio,1.88)
  const pedals=data.entities[2].ride!.pedals!
  pedals.left[1]+=.06
  assert.throws(build,/pedal-fit/)
  pedals.left[1]-=.06
  pedals.pivot[1]=.04
  assert.throws(build,/pedal-fit/)
})
