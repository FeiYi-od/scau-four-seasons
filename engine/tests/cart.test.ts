// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {enterWorld} from '../src/app/entry'
import {loadSources} from '../src/content/load'
import type {Entity,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {dist,forward,look,plane,vadd} from '../src/kernel/math'
import {type Cmd,HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {ambience} from '../src/systems/acoustics'
import {basketPoint,basketRotation} from '../src/systems/basket'
import {cabinWheels} from '../src/systems/cabin'
import {vehicleBody,vehicleFoot} from '../src/systems/riding'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'

await ready()
const campus=compile(loadSources('campus'),'campus')
const copy=(id:string)=>structuredClone(campus.entities.find(e=>e.id===id)!)
const unit='grocery',ball='sport.ball',bag='errand.supper'
const wall=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{shape:'box',mode:'fixed',size}})
function scene(p:Vec=[0,.012,1],other:Entity[]=[],items=false){
  const cart=copy('fleet.cart'),s=cart.ride!
  cart.id=unit;cart.yaw=0;delete s.access
  cart.p=vehicleBody([0,.003,0],s,0,0)
  const a=copy(ball),b=copy(bag)
  a.p=[1.42,.145,-.4];b.p=[1.42,.115,.2]
  return {cart,def:()=>compile([{file:'shop.json',data:{
    schema:1,id:'shop',map:'shop',title:'购物车',spawn:'start',
    entities:[{id:'start',p,name:'入口',anchor:{target:cart.p}},
      wall('floor',[0,-.25,0],[140,.5,140]),cart,...items?[a,b]:[],...other]
  }}],'shop')}
}
function send(w:World,cmd:Cmd){
  const batch=w.run(cmd)
  const failed=batch.find(e=>e.type==='command.rejected')
  assert(!failed,JSON.stringify([cmd,failed]))
  return batch
}
function move(w:World,frames:number,forward:number,right=0,sprint=false,brake=false){
  send(w,{type:'move',forward,right,sprint,brake})
  w.advance(frames-1)
}
function push(w:World,id=unit){
  send(w,{type:'ride',id})
  assert(w.actor.transition?.cart)
  w.advance(w.actor.transition.duration+1)
  assert.equal(w.actor.riding,id)
  assert.equal(w.actor.helmet,undefined)
  assert.equal(w.describeActor().pushing,id)
  assert.equal(w.describeActor().feet,'ground')
}
test('cart / real campus west aisle, phone summon, public commands and release without a saddle',()=>{
  const w=new World(campus),id='fleet.cart'
  try{
    const find=vehicleDirectory(w)
    assert.deepEqual(find({kind:'cart',text:'推车'}).items.map(e=>e.id),[id])
    assert(!find({text:'电车',limit:500}).items.some(e=>e.id===id))
    const bike=w.position('fleet.blue')
    enterWorld(w,'cart')
    w.advance(36)
    assert.equal(w.focus()?.id,id)
    send(w,{type:'sit',id})
    w.advance(300)
    assert(w.state.vehicles[id].cartSeat)
    move(w,294,1)
    assert(w.state.vehicles[id].speed>1.5)
    send(w,{type:'use'})
    w.advance(160)
    assert(!w.actor.riding&&!w.actor.transition)
    send(w,{type:'travel',id:'errand.west'})
    send(w,{type:'summon',id})
    assert.equal(w.focus()?.id,id)
    push(w,id);move(w,42,1)
    assert(w.state.vehicles[id].speed>1.5)
    assert(ambience(w).rolling?.cart)
    assert.equal(ambience(w).rpm,0)
    send(w,{type:'use'})
    assert(!w.actor.riding&&!w.actor.transition)
    w.advance(135)
    send(w,{type:'travel',id:'errand.steps'})
    send(w,{type:'summon',id})
    assert.equal(w.focus()?.id,id)
    send(w,{type:'use'})
    w.advance(100)
    assert.equal(w.actor.riding,id)
    assert.deepEqual(w.position('fleet.blue'),bike)
    assert.equal(vehicleDirectory(w)({recent:true}).items[0].id,id)
  }finally{w.dispose()}
})
test('cart / walk around the nose, cancel or resume in mid-step without crossing the basket',()=>{
  const w=new World(scene([0,.012,-1]).def())
  try{
    w.advance(8)
    const start=w.actor.p
    send(w,{type:'ride',id:unit})
    assert(w.actor.transition?.corner)
    w.advance(29);w.load(w.save())
    send(w,{type:'cancel'});w.advance(50)
    assert(!w.actor.transition&&!w.actor.riding)
    assert(plane(w.actor.p,start)<.008)
    send(w,{type:'ride',id:unit})
    const frames=w.state.actor.transition!.duration
    for(let i=0;i<frames;i++){
      assert(w.physics.canStand(w.actor.p))
      w.step()
    }
    assert.equal(w.actor.riding,unit)
    assert(plane(w.actor.p,[0,0,.79])<.001)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
test('cart / pivot, reverse, catch, freewheel and park survive checkpoints and recorded input',()=>{
  const w=new World(scene().def()),s=w.defs.get(unit)!.ride!
  try{
    w.advance(12);push(w)
    const axle=()=>{
      const v=w.state.vehicles[unit]
      return vadd(vehicleFoot(w.position(unit),s,v.yaw,v.pitch,v.roll),forward(v.yaw),-s.rearHub![2])
    }
    const pivot=axle()
    move(w,149,0,1)
    const v=w.state.vehicles[unit],wheels=cabinWheels(s,v)
    assert(plane(pivot,axle())<.0002)
    assert(Math.abs(v.yaw)>3&&v.speed===0)
    assert(wheels.RL.travel*wheels.RR.travel<0)
    assert(wheels.FR.steer< -Math.PI/2&&wheels.FL.steer< -1.2)
    const bad=w.save()
    bad.state.vehicles[unit].casters=[0,7]
    assert.throws(()=>w.load(bad),/invalid-vehicle/)
    w.load(w.save())
    move(w,111,-1);assert(w.state.vehicles[unit].speed< -1.5)
    move(w,40,0,0,false,true);move(w,60,1)
    send(w,{type:'use'})
    assert(w.state.vehicles[unit].coast)
    send(w,{type:'ride',id:unit})
    assert(!w.state.vehicles[unit].coast)
    w.advance(80)
    move(w,205,1,0,true)
    assert.equal(w.state.vehicles[unit].speed,4.8)
    const at=w.position(unit)
    send(w,{type:'dismount'})
    w.advance(60);w.load(w.save());w.advance(440)
    assert(!w.state.vehicles[unit].coast)
    assert(dist(at,w.position(unit))>7)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
test('cart / a thin wall stops a released cart and a reverse sweep protects the standing operator',()=>{
  const w=new World(scene([0,.012,1],[wall('front',[0,.9,-7],[4,1.8,.019]),wall('back',[0,.9,2],[4,1.8,.019])]).def())
  try{
    w.advance(10);push(w)
    move(w,150,-1)
    assert(w.actor.p[2]<1.71&&w.actor.p[2]>1.54)
    assert.equal(w.state.vehicles[unit].speed,0)
    move(w,115,1,0,true)
    send(w,{type:'dismount'})
    const hits=Array.from({length:220},()=>w.step()).flat().filter(f=>f.type==='vehicle.impact')
    assert(hits.some(e=>e.subject===unit&&e.target==='front'&&e.data?.at))
    assert(!w.state.vehicles[unit].coast)
    assert(w.position(unit)[2]>-6.59)
    assert(w.physics.canStand(w.actor.p))
  }finally{w.dispose()}
})
for(const first of [ball,bag])test('cart / load '+first+' first, turn hard with two real bodies, retrieve, recall and restore',()=>{
  const w=new World(scene([.72,0,-.092],[],true).def()),s=w.defs.get(unit)!.ride!
  const contents=()=>assert.deepEqual(new Set(w.basketContents(unit)),new Set([ball,bag]))
  const aim=(q:Vec,pitch=-.49)=>send(w,{type:'look',yaw:look(w.actor.p,q),pitch})
  try{
    w.advance(38)
    for(const id of first===ball?[ball,bag]:[bag,ball]){
      aim(w.position(id));send(w,{type:'grab',id});w.advance(115)
      aim(basketPoint(s,w.state.vehicles[unit],w.position(unit)))
      w.advance(165)
      assert.deepEqual(w.storageFocus(),{id:unit,name:'车筐',inside:true})
      const pos=w.position(id)
      send(w,{type:'use'});assert(dist(pos,w.position(id))<.012);w.advance(125)
      assert(w.physics.object(id).isDynamic())
      assert(w.basketContents(unit).includes(id))
    }
    contents()
    aim(w.position(unit),0);push(w)
    move(w,109,0,-1);move(w,110,-1)
    for(const right of [0,.93,-.81]){
      move(w,133,1,right,true);contents()
      const v=w.state.vehicles[unit]
      assert.deepEqual(basketRotation(s,v),basketRotation(s,{...v,steer:0}))
      w.load(w.save());contents()
    }
    move(w,HZ,0,0,false,true);send(w,{type:'use'});w.advance(17)
    contents()
    assert.equal(w.basketFocus(ball)?.id,ball)
    assert.equal(w.basketFocus(bag)?.id,bag)
    send(w,{type:'summon',id:unit});w.advance(35)
    contents()
    assert(Math.abs(w.state.vehicles[unit].yaw-w.actor.yaw)<.01)
    aim(w.position(bag),-.76)
    assert.equal(w.basketFocus(bag)?.id,bag)
    send(w,{type:'use'});w.advance(80)
    assert.equal(w.actor.held,bag)
    assert.deepEqual(w.basketContents(unit),[ball])
    assert.equal(w.cargo(bag)?.kind,'item')
  }finally{w.dispose()}
})
test('cart / reject an invalid grip, chassis, axle or mixed drive',()=>{
  for(const fault of ['grip','seat','axle','drive']){
    const {cart,def}=scene(),r=cart.ride!
    if(fault==='grip')r.grip[1]=.36
    if(fault==='seat')r.seat[2]=0
    if(fault==='axle')r.cart!.track=2
    if(fault==='drive')r.pedals=copy('fleet.cycle').ride!.pedals
    assert.throws(def,/vehicle-fit/)
  }
})

function board(w:World){
  w.advance(12)
  send(w,{type:'sit',id:unit})
  const t=w.actor.transition!
  assert(t.inCart&&t.cart&&t.kind==='mount')
  w.advance(t.duration+3)
  assert.equal(w.actor.riding,unit)
  assert(w.describeActor().cartSeat)
  assert(!w.describeActor().pushing)
}
test('cart seat / stand clear of the folding front, resume at the lip, pedal with alternating feet and coast',()=>{
  const w=new World(scene().def())
  try{
    w.advance(20);send(w,{type:'sit',id:unit})
    const duration=w.actor.transition!.duration
    w.advance(duration-82)
    assert(Math.abs(w.actor.p[2]+.875)<.006)
    w.load(w.save());w.advance(32)
    assert(w.actor.p[2]>-.875&&w.actor.p[2]<-.209)
    w.load(w.save());w.advance(54)
    assert(Math.abs(w.actor.p[2]+.209)<.003)
    const seat=w.state.vehicles[unit].cartSeat!
    const before=w.save()
    before.state.vehicles[unit].cartSeat!.phase=1.4
    assert.throws(()=>w.load(before),/invalid-cart-seat/)
    const sides=new Set<number>()
    send(w,{type:'move',forward:1,right:0,sprint:true})
    for(let i=0;i<410;i++){
      const now=w.state.vehicles[unit],speed=now.speed
      w.step()
      if(now.speed>speed){
        assert(seat.phase>=.22&&seat.phase<=.5)
        sides.add(seat.side)
      }
    }
    assert.equal(sides.size,2)
    const speed=w.state.vehicles[unit].speed
    assert(speed>3.2)
    move(w,45,0)
    assert(w.state.vehicles[unit].speed>speed-.6)
    assert(w.state.vehicles[unit].speed<speed)
    assert.equal(seat.power,0)
    const yaw=w.state.vehicles[unit].yaw
    move(w,61,0,1)
    assert(w.state.vehicles[unit].yaw<yaw-.1&&seat.drag>.95)
    move(w,150,-1)
    assert.equal(w.state.vehicles[unit].speed,0)
    move(w,30,0)
    move(w,105,-1)
    assert(w.state.vehicles[unit].speed<-.4&&seat.reverse)
    move(w,91,0,0,false,true)
    send(w,{type:'use'})
    assert(w.actor.transition?.inCart&&!w.actor.transition?.rolling)
    w.advance(34);w.load(w.save())
    send(w,{type:'cancel'});w.advance(54)
    assert(w.actor.riding&&w.state.vehicles[unit].cartSeat)
    send(w,{type:'use'});w.advance(99)
    assert(!w.actor.riding&&!w.actor.transition&&!w.state.vehicles[unit].cartSeat)
    assert.equal(w.actor.helmet,undefined)
  }finally{w.dispose()}
})
for(const side of [-1,1])test('cart seat / moving exit avoids the side wall, preserves momentum and replays '+side,()=>{
  const w=new World(scene([0,.012,1],[wall('rail',[side*.73,1,-16],[.18,2,29])]).def())
  try{
    board(w)
    move(w,249,1,0,true)
    const v=w.state.vehicles[unit],speed=v.speed
    assert(speed>2.65)
    send(w,{type:'use'})
    const t=w.actor.transition!
    assert(t.rolling&&t.inCart)
    assert.equal(t.side,-side)
    assert(v.speed>speed-.035)
    const copy=new World(w.def)
    try{
      for(let i=1;i<t.duration;i++){
        if(i%12===0){
          copy.load(w.save())
          copy.step()
        }
        w.step()
        if(i%12===0)assert.deepEqual(copy.save(),w.save())
      }
    }finally{copy.dispose()}
    assert(!w.actor.transition&&!w.actor.riding)
    assert(!w.actor.helmet&&!v.cartSeat&&v.coast)
    assert(w.actor.v[1]<=0&&w.actor.v[2]< -2)
    assert(Math.abs(w.actor.p[0]+side*.69)<.004)
    assert(w.physics.canStand(w.actor.p))
    const after=w.position(unit)
    w.advance(75)
    assert(plane(w.position(unit),after)>1)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
test('cart seat / an occupied basket cannot swallow its load or be recalled while occupied',()=>{
  const {cart,def}=scene([.72,0,-.092],[],true)
  const data=def(),parcel=data.entities.find(e=>e.id===bag)!
  const floor=cart.ride!.basket!.floor
  parcel.p=vadd(floor,[0,.11,0])
  const w=new World(data)
  try{
    w.advance(65)
    assert.deepEqual(w.basketContents(unit),[bag])
    const events=w.run({type:'sit',id:unit})
    assert(events.some(e=>e.type==='command.rejected'&&e.data?.reason==='cart-full'))
    assert(!w.actor.transition)
    assert.deepEqual(w.basketContents(unit),[bag])
    assert(w.physics.object(bag).isDynamic())
  }finally{w.dispose()}
})
test('cart seat / downhill gravity rolls a resting load without a stroke, and shoes can arrest it',()=>{
  const angle=-.105,{cart,def}=scene([0,.135,1])
  cart.ride!.parkPitch=angle
  cart.p=vehicleBody([0,.003,0],cart.ride!,0,angle)
  const data=def(),floor=data.entities.find(e=>e.id==='floor')!
  floor.p=[0,-.25*Math.cos(angle),-.25*Math.sin(angle)]
  assert(floor.body?.shape==='box')
  floor.body.rotation=[angle,0,0]
  const w=new World(data)
  try{
    board(w)
    const v=w.state.vehicles[unit],y=w.actor.p[1]
    w.advance(278)
    assert(v.speed>1.8&&v.cartSeat?.power===0)
    assert(w.actor.p[1]<y-.3)
    move(w,HZ,0,0,false,true)
    assert.equal(v.speed,0)
  }finally{w.dispose()}
})
for(const drop of [.12,.42,1.5])test('cart seat / clears a lip and lands without propulsion in flight '+drop,()=>{
  const {def}=scene([0,.012,1],[wall('below',[0,-drop-.2,0],[100,.4,110])])
  const data=def(),floor=data.entities.find(e=>e.id==='floor')!
  floor.p=[0,-.15,3]
  assert(floor.body?.shape==='box')
  floor.body.size=[20,.3,15]
  const w=new World(data)
  try{
    board(w)
    move(w,178,1,0,true)
    let frames=0
    for(let i=0;i<140;i++){
      const v=w.state.vehicles[unit],{speed,yaw}=v
      if(v.axles?.air!==3){w.step();continue}
      if(++frames===3){
        w.load(w.save())
        send(w,{type:'move',forward:1,right:1,sprint:true})
      }else w.step()
      const after=w.state.vehicles[unit]
      assert.equal(after.cartSeat!.power,0)
      assert.equal(after.cartSeat!.drag,0)
      assert.equal(after.yaw,yaw)
      assert.equal(after.speed,speed)
    }
    if(drop>.2)assert(frames>=7&&frames<55)
    assert(!w.state.vehicles[unit].axles?.air)
    assert(Math.abs(w.actor.p[1]+drop-.003)<.004)
    assert(w.actor.p[2]<-7)
  }finally{w.dispose()}
})
test('cart summon / make space for the open front, keep push-only bays in a narrow aisle',()=>{
  for(const narrow of [false,true]){
    const x=narrow?.46:1.32,z=narrow?3.5:1.32
    const walls=[-1,1].flatMap(side=>[
      wall('side'+side,[side*x,1,0],[.08,2,8]),wall('end'+side,[0,1,side*z],[8,2,.08])
    ])
    const {cart,def}=scene([0,.01,0],walls)
    cart.p=vehicleBody([7,.003,0],cart.ride!,0,0)
    const w=new World(def())
    try{
      w.advance(20)
      send(w,{type:'summon',id:unit})
      assert.equal(w.focus()?.id,unit)
      if(narrow){
        const events=w.run({type:'sit',id:unit})
        assert(events.some(f=>f.data?.reason==='cart-entry'))
        assert(!w.actor.transition&&!w.state.vehicles[unit].cartSeat)
        push(w)
      }else{
        board(w)
        send(w,{type:'use'})
        w.advance(HZ+4)
        assert(!w.actor.transition&&!w.actor.riding&&w.physics.canStand(w.actor.p))
      }
    }finally{w.dispose()}
  }
})

// Keep the old west aisle pose in the fixture even when the public entry
// turns to face a different direction. The building corner is nearly
// parallel to the approach, with coordinates over a kilometre from zero.
for(const seated of [false,true])test('cart / original west aisle wall does not trap a '+(seated?'passenger':'walker'),()=>{
  const id='fleet.cart',old=copy(id)
  old.p=[-1144.977,2.6655,-440.97];old.yaw=1.57079633
  const site={...campus,entities:campus.entities.map(e=>e.id===id?old:e)}
  registerSurface(site,surfaceFor(campus)!)
  const w=new World(site)
  try{
    send(w,{type:'visit',p:[-1143.81,2.202,-440.97],yaw:Math.PI/2,pitch:-.2165})
    w.advance(36)
    assert.equal(w.focus()?.id,id)
    send(w,seated?{type:'sit',id}:{type:'use'})
    w.advance(335)
    assert.equal(w.actor.riding,id)
    assert.equal(!!w.state.vehicles[id].cartSeat,seated)
    move(w,295,1)
    const stopped=w.state.vehicles[id]
    assert(stopped.odometer>4&&stopped.speed===0)
    const hit=w.save()
    send(w,{type:'use'})
    const exitDuration=w.actor.transition?.duration
    if(seated){
      const t=w.actor.transition!
      assert(t.inCart&&t.kind==='dismount')
      assert(Math.abs(t.walk[2]-t.dock[2])>.08)
      for(let i=1;i<t.duration;i++){
        if(i===31)w.load(w.save())
        const last=w.actor.p
        w.step()
        assert(dist(last,w.actor.p)<.03)
        assert(!w.physics.traceWalk(last,w.actor.p,['player',id]))
      }
    }
    assert(!w.actor.riding&&!w.actor.transition)
    assert(w.physics.canStand(w.actor.p))
    assert(w.actor.v[1]<=0)
    const clear=w.actor.p
    w.load(hit)
    send(w,{type:'use'})
    if(exitDuration)w.advance(exitDuration-1)
    assert.deepEqual(w.actor.p,clear)
    w.advance(200)
    assert(!w.actor.riding&&!w.actor.transition)
    assert(w.physics.canStand(w.actor.p))
  }finally{w.dispose()}
})
for(const boxed of [false,true])test('cart seat / a thin frontal wall '+(boxed?'with closed sides cannot be crossed':'allows a diagonal exit on its near side'),()=>{
  const sides=boxed?[-1,1].map(k=>wall('rail'+k,[k*.47,1,-5],[.02,2,5])):[]
  const w=new World(scene([0,.012,1],[wall('wall',[0,1,-7],[6,2,.025]),...sides]).def())
  try{
    board(w)
    move(w,480,1)
    assert.equal(w.state.vehicles[unit].speed,0)
    assert(w.actor.p[2]<-5)
    const batch=w.run({type:'use'})
    if(boxed){
      assert(batch.some(e=>e.type==='command.rejected'&&e.data?.reason==='cart-exit'))
      assert(w.actor.riding&&!w.actor.transition)
      move(w,12,0)
      move(w,560,-1)
      assert(w.actor.p[2]>-2,JSON.stringify([w.actor.p,w.state.vehicles[unit].cartSeat]))
      send(w,{type:'use'})
    }
    assert(w.actor.transition)
    for(let i=0;i<110&&w.actor.transition;i++){
      const last=w.actor.p
      w.step()
      assert(!w.physics.traceWalk(last,w.actor.p,['player',unit]))
      assert(w.actor.p[2]>-6.7)
    }
    assert(!w.actor.riding&&!w.actor.transition)
    assert(w.physics.canStand(w.actor.p))
  }finally{w.dispose()}
})
