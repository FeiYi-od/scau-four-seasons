// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Vec} from '../src/content/schema'
import {basketPair,looseRadius} from '../src/content/basket'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,look,plane,right,dot,delta,vadd} from '../src/kernel/math'
import type {Fact} from '../src/kernel/events'
import {basketPoint} from '../src/systems/basket'
import {vehicleBody} from '../src/systems/riding'
import {trafficFixture} from '../scripts/qa/traffic'

await ready()
const campus=compile(loadSources('campus'),'campus')
const id='courier',item='parcel'
const packageAt=(p:Vec,yaw=.389):Entity=>({id:item,name:'外带餐袋',p,yaw,grip:{reach:.51},
  body:{shape:'box',mode:'dynamic',size:[.196,.184,.14],mass:.78,surface:'cloth',friction:.86,restitution:.015}})
function carrier(key:string){
  const e=structuredClone(campus.entities.find(e=>e.id==='fleet.'+key)!),s=e.ride!
  delete e.view;delete s.access;delete s.parkPitch
  s.parking=['park'];s.noRide=[]
  e.id=id;e.yaw=0;e.p=vehicleBody([0,.003,0],s,0,0)
  return e
}
function route(key:string,side=1,blocked=false){
  const bike=carrier(key),s=bike.ride!,z=s.basket!.floor[2]
  const parcel=packageAt([side*1.42,.096,z])
  const entities:Entity[]=[
    {id:'start',name:'start',p:[side*.79,.003,z],anchor:{target:parcel.p}},
    {id:'park',name:'park',p:[3,.003,-6],anchor:{target:[4,1,-6]}},
    {id:'ground',name:'ground',p:[0,-.25,0],body:{mode:'fixed',shape:'box',size:[410,.5,410]}},
    bike,parcel]
  if(blocked)entities.push({id:'wall',name:'wall',p:[.345,1,z],body:{mode:'fixed',shape:'box',size:[.011,2,.93]}})
  const def=compile([{file:'route.json',data:{schema:1,map:'trial',id:'trial',title:'送餐',
    spawn:'start',entities,actions:[{id:'carry',title:'送餐',description:'收进车筐',icon:'ride',steps:[
      {label:'装袋',on:{type:'basket.entered',subject:id,target:item},inBasket:{vehicle:id,item}}]}]}}],'trial')
  const w=new World(def),events:Fact[]=[]
  w.events.subscribe(batch=>events.push(...batch))
  const floor=()=>basketPoint(s,w.state.vehicles[id],w.position(id))
  const aim=(p=floor(),pitch=-.57)=>w.run({type:'look',yaw:look(w.actor.p,p),pitch})
  const use=()=>w.run({type:'use'})
  const present=()=>{
    w.advance(37)
    assert.equal(w.focus()?.id,item)
    use();w.advance(93)
    aim();w.advance(113)
    assert.equal(w.actor.held,item)
  }
  const load=()=>{
    present()
    assert.deepEqual(w.storageFocus(),{id,name:'车筐',inside:true})
    const at=w.position(item)
    use()
    assert(dist(at,w.position(item))<.01)
    assert.deepEqual(w.basketContents(id),[])
    w.advance(112)
    assert.deepEqual(w.basketContents(id),[item])
    const cargo=w.cargo(item,id)
    assert(cargo?.kind==='item'&&cargo.fits&&cargo.loaded&&cargo.state==='loaded'&&cargo.carrier===id)
    assert(at[1]-w.position(item)[1]>.094)
    assert.equal(w.physics.object(item).gravityScale(),1)
    assert(w.physics.object(item).isDynamic())
  }
  return {w,events,load,present,aim,floor,use}
}

test('basket / a two-hand box must clear the base in both axes and its centre must fit below the lip',()=>{
  const bike=carrier('yellow'),parcel=packageAt([0,0,0])
  assert.equal(looseRadius(parcel),undefined)
  assert(basketPair(bike,parcel))
  assert(parcel.body?.shape==='box')
  for(const size of [[.217,.184,.14],[.196,.184,.16],[.196,.24,.14]] as Vec[]){
    assert.equal(basketPair(bike,{...parcel,body:{...parcel.body,size}}),undefined)
  }
  assert.equal(basketPair(bike,{...parcel,grip:{reach:.5,tool:'prop'}}),undefined)
  assert.equal(basketPair(bike,{...parcel,grip:undefined}),undefined)
})

for(const key of ['blue','yellow'])for(const side of [-1,1]){
  test(key+' / carry the same box across a save, two sweeping turns, hard braking and a walk back to the rim '+side,()=>{
    const {w,load,events,aim,floor,use}=route(key,side)
    try{
      load()
      const saved=w.save()
      w.load(saved)
      assert.equal(w.focus()?.id,item)
      aim(w.position(id),-.12)
      assert.equal(w.focus()?.id,id)
      use();w.advance(311)
      assert.equal(w.actor.riding,id)
      const v=w.state.vehicles[id]
      w.run({type:'move',forward:1,right:0});w.advance(934)
      w.run({type:'move',forward:1,right:.21});w.advance(159)
      assert(Math.abs(v.steer)>.01)
      w.run({type:'move',forward:1,right:-.32});w.advance(144)
      w.run({type:'move',forward:0,right:0,brake:true});w.advance(189)
      assert(v.odometer>95)
      assert(plane(floor(),w.position(item))<.095)
      use();w.advance(253)
      assert.equal(w.actor.riding,null)
      assert.deepEqual(w.basketContents(id),[item])
      const lane=right(v.yaw)
      const approach=vadd(floor(),lane,Math.sign(dot(lane,delta(w.actor.p,floor())))*.77)
      aim(approach,-.3)
      w.run({type:'move',forward:.52,right:0})
      for(let i=0;i<120&&plane(w.actor.p,approach)>.08;i++)w.step()
      w.run({type:'move',forward:0,right:0})
      aim();w.advance(27)
      assert.equal(w.focus()?.id,item)
      const start=w.position(item)
      use()
      assert.equal(w.actor.held,item)
      assert(dist(start,w.position(item))<.03)
      w.advance(112)
      assert.deepEqual(w.basketContents(id),[])
      assert.equal(w.storageFocus()?.inside,true)
      const cargo=w.cargo(item)
      assert(cargo?.kind==='item'&&cargo.state==='held'&&cargo.carrier==='player')
      assert.deepEqual(events.filter(e=>e.type.startsWith('basket.')).map(e=>e.type),['basket.entered','basket.left'])
      assert(!events.some(e=>e.type==='command.rejected'||e.type==='actor.blocked'))
    }finally{w.dispose()}
  })
}

test('basket / a wall blocks presentation and retrieval of a parcel, including direct commands',()=>{
  const {w,present,floor}=route('blue',1,true)
  try{
    present()
    assert(!w.storageFocus())
    w.run({type:'drop'})
    w.physics.warp(item,vadd(floor(),[0,.21,0]),[0,0,0,1])
    w.advance(121)
    assert.deepEqual(w.basketContents(id),[item])
    assert(!w.basketFocus())
    assert(w.run({type:'grab',id:item}).some(e=>e.type==='command.rejected'))
  }finally{w.dispose()}
})

test('basket / taking a parcel at full reach clears the tall rim before pulling it in',()=>{
  const {w,load,floor,aim,use}=route('yellow')
  try{
    load()
    w.run({type:'move',forward:-.36,right:0})
    for(let i=0;i<80&&plane(floor(),w.actor.p)<.99;i++)w.step()
    w.run({type:'move',forward:0,right:0})
    w.advance(39);aim()
    assert(plane(floor(),w.actor.p)>.95)
    assert.equal(w.focus()?.id,item)
    use();w.advance(133)
    assert.equal(w.actor.held,item)
    assert(plane(floor(),w.position(item))>.37)
    assert.equal(w.storageFocus(),undefined)
  }finally{w.dispose()}
})

test('basket / calling a loaded scooter preserves the parcel orientation relative to the fork',()=>{
  const {w,load,events,floor}=route('yellow')
  try{
    load()
    const start=floor()
    w.run({type:'summon',id})
    w.advance(113)
    assert(dist(start,floor())>.5)
    assert.deepEqual(w.basketContents(id),[item])
    assert(plane(floor(),w.position(item))<.04)
    assert(!events.some(e=>e.type==='basket.left'))
  }finally{w.dispose()}
})

test('basket / a side impact spills a real parcel instead of attaching it to the fallen frame',()=>{
  const fixture=trafficFixture('blue','yellow',0,Math.PI/2)
  const {a,b}=fixture
  fixture.w.dispose()
  const p=basketPoint(b.ride!,{yaw:b.yaw!,pitch:0,roll:0,steer:0},b.p,.098)
  const def=compile([{file:'tip.json',data:{id:'tip',map:'tip',title:'碰撞',schema:1,spawn:'place',
    entities:[...fixture.def.entities,packageAt(p,b.yaw)]}}],'tip')
  const w=new World(def)
  try{
    w.advance(43)
    assert.deepEqual(w.basketContents(b.id),[item])
    w.run({type:'ride',id:a.id});w.advance(270)
    assert.equal(w.actor.riding,a.id)
    w.run({type:'move',forward:1,right:0})
    const v=w.state.vehicles[b.id]
    for(let i=0;i<590&&!v.fall;i++)w.step()
    assert(v.fall)
    w.run({type:'move',forward:0,right:0,brake:true});w.advance(495)
    assert.equal(v.fall?.phase,'down')
    assert.deepEqual(w.basketContents(b.id),[])
    const cargo=w.cargo(item)
    assert(cargo?.kind==='item'&&cargo.state==='loose'&&cargo.carrier===null)
    assert(w.position(item)[1]<.16)
  }finally{w.dispose()}
})

test('portable / a downward gaze lifts compact boxes clear of the actual worktop, then lowers them after leaving',()=>{
  for(const h of [.68,.86,1.04]){
    const parcel=packageAt([0,h+.094,.1],0)
    const def=compile([{file:'counter.json',data:{id:'counter',map:'counter',title:'取件',schema:1,spawn:'start',entities:[
      {id:'start',name:'start',p:[0,.003,.78],anchor:{target:parcel.p}},
      {id:'floor',name:'floor',p:[0,-.25,0],body:{mode:'fixed',shape:'box',size:[15,.5,15]}},
      {id:'surface',name:'table',p:[0,h*.5,0],body:{mode:'fixed',shape:'box',size:[.78,h,.54]}},
      parcel]}}],'counter')
    const w=new World(def)
    try{
      w.advance(37)
      w.run({type:'look',yaw:0,pitch:-.69})
      w.run({type:'use'})
      assert.equal(w.actor.held,item)
      w.advance(112)
      const held=w.position(item)
      assert(Math.abs(held[1]-h-.162)<.006)
      assert(Math.abs(held[2]-.27)<.009)
      w.run({type:'move',forward:-.56,right:0});w.advance(59)
      w.run({type:'move',forward:0,right:0});w.advance(60)
      const free=w.position(item)
      assert(free[2]>.63)
      assert(dist(free,w.carryPoint(w.defs.get(item)!))<.007)
    }finally{w.dispose()}
  }
})
