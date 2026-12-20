// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Pack,Entity} from '../src/content/schema'
import {compile} from '../src/content/compiler'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import type {Fact} from '../src/kernel/events'
import {ambience,cueFor} from '../src/systems/acoustics'

await ready()
const rider='bench.one',powered='bench.two'
function machine(id:string,x:number,ratio?:number):Entity{
  return {id,name:'样车',p:[x,.5,0],body:{mode:'kinematic',shape:'box',size:[.48,1,1.7]},
    ride:{frontHub:[0,.322,-.52],rearHub:[0,.322,.52],steeringAxis:[0,1,0],offset:[0,.5,0],
      seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.124,.305,.15],wheelRadius:.322,wheelbase:1.04,
      ...(ratio?{pedals:{pivot:[0,.285,0],left:[-.124,.285,-.15],right:[.124,.285,.15],
        shoeOffset:.02,ratio}}:{}),maxSpeed:7.05,summon:true,parking:[]}}
}
const fixture=(ratio=2.36,wall=false)=>{
  const box:Pack={schema:1,map:'bench',id:'bench',title:'听音架',spawn:'bench.start',entities:[
    {id:'bench.start',name:'起点',p:[0,0,-1.6],anchor:{target:[0,1.55,1]}},
    {id:'bench.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[18,.2,18]}},
    machine(rider,0,ratio),machine(powered,1.36)
  ]}
  if(wall)box.entities.push({id:'bench.wall',name:'墙面',p:[0,1.5,-2.3],body:{mode:'fixed',shape:'box',size:[6,3,.24]}})
  const w=new World(compile([{file:'stand',data:box}],'bench'))
  w.actor.riding=rider
  w.actor.motion.forward=1
  w.state.vehicles[rider].speed=7.05
  return w
}

test('Pedal sound follows authored transmission, axle contact and forward/reverse drive',()=>{
  for(const ratio of [2.36,1.18,3.1]){
    const w=fixture(ratio),v=w.state.vehicles[rider]
    try{
      const rate=7.05/(Math.PI*2*.322),b=ambience(w)
      assert.equal(b.rpm,0)
      assert.equal(b.rolling!.turns,rate)
      assert.deepEqual(b.rolling?.pedals,{crank:rate/ratio,hub:0,rear:true,ground:true})
      if(ratio===2.36)assert.equal(Math.round(b.rolling.pedals.crank*600)/10,88.6)
      w.actor.motion.forward=0
      assert.deepEqual(ambience(w).rolling?.pedals,{crank:0,hub:rate,rear:true,ground:true})
      w.actor.motion.forward=1
      w.actor.motion.brake=true
      assert.equal(ambience(w).rolling?.pedals?.crank,0)
      assert(ambience(w).skid>0)
      w.actor.motion.brake=false
      v.axles={air:1,front:0,rear:0}
      assert.equal(ambience(w).rolling?.pedals?.crank,rate/ratio)
      v.axles.air=2
      assert.deepEqual(ambience(w).rolling?.pedals,{crank:0,hub:rate,rear:false,ground:false})
      v.axles.air=3
      assert.equal(ambience(w).tyre,0)
      assert(ambience(w).rolling!.wind>0)
      v.axles.air=0
      v.speed*=-1
      assert.equal(ambience(w).rolling!.pedals!.crank,-rate/ratio)
      assert.equal(ambience(w).rolling!.pedals!.hub,0)
    }finally{w.dispose()}
  }
})

test('A released cycle can coast and recede. No motor or listener wind follows it',()=>{
  const w=fixture()
  try{
    const v=w.state.vehicles[rider]
    w.actor.riding=null
    v.coast={cause:1}
    const near=ambience(w)
    assert.equal(near.rpm,0)
    assert.equal(near.rolling?.wind,0)
    assert.equal(near.rolling?.pedals?.crank,0)
    assert(near.rolling!.pedals!.hub>0)
    w.actor.p=[0,0,-9]
    assert(ambience(w).vehicle<near.vehicle*.52)
    w.actor.p=[0,0,-25]
    assert.equal(ambience(w).rolling,undefined)
  }finally{w.dispose()}
})

test('Mount side cannot generate friction, and a thumb striker differs from electric or remote calls',()=>{
  const w=fixture()
  try{
    for(const id of [rider,powered]){
      w.actor.riding=id
      const v=w.state.vehicles[id]
      v.speed=6
      v.side=-1
      const b=ambience(w)
      v.side=1
      assert.deepEqual(ambience(w),b)
      assert.equal(b.skid,0)
      if(id===powered)assert(b.rpm>0&&!b.rolling?.pedals)
      v.steer=.22
      assert(ambience(w).skid>0)
    }
    const bell:Fact={id:1,tick:9,type:'vehicle.bell',subject:rider,origin:'player'}
    const sound=cueFor(w,bell)!,other=cueFor(w,{...bell,subject:powered})!
    assert.notDeepEqual(sound.parts,other.parts)
    assert(sound.parts.every(p=>p.delay<.009))
    const locator=cueFor(w,{...bell,data:{remote:true,at:w.position(rider)}})!
    assert(locator.parts.some(p=>p.delay===.367))
  }finally{w.dispose()}
})

test('A coasting bicycle hears its own road, a wall muffles it even while the listener swims',()=>{
  const open=fixture(),walled=fixture(2.36,true)
  try{
    for(const w of [open,walled]){
      w.actor.riding=null
      w.state.vehicles[rider].coast={cause:1}
      w.actor.p=[0,0,-4]
      w.actor.water={id:'bench.pond',level:1.1,depth:1.1,swimming:true}
      w.state.weather.wet=0
      assert.equal(ambience(w).rolling?.wet,0)
    }
    const near=ambience(open),behind=ambience(walled)
    assert(near.rolling!.cutoff!>5000)
    assert.equal(behind.rolling?.cutoff,880)
    assert(behind.vehicle<near.vehicle*.6)
  }finally{open.dispose();walled.dispose()}
})
