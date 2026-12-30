// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {dist,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {installConvoy} from '../optional/convoy/install'
import {BinTrain} from '../src/online/binTrain'
import {CampusLink,validFrame} from '../src/online/link'
import {RoomRides} from '../src/online/rides'
import {RoomGame} from '../src/online/room'
import {drivenPose} from '../src/online/vehicleTrack'
import {roomDelayMs} from '../src/online/timeline'
import type {RoomBin,RoomFrame,VehiclePose} from '../src/online/types'
import {binFloor} from '../src/systems/binRide'
import {vehicleBody} from '../src/systems/riding'
import type {View} from '../src/view/scene'

await ready()
const campus=compile(loadSources('campus'),'campus'),id='clean.bin0',bike='clean.mint'
class LocalLink extends CampusLink{
  readonly sent:string[]=[]
  connected=true
  get sharedBins(){return true}
  send(input:Parameters<CampusLink['send']>[0]){
    this.sent.push(input.op)
    return this.connected
  }
}
function setup(){
  const w=new World(campus,true),link=new LocalLink('campus.test')
  installConvoy(w)
  link.id='p2'
  w.run({type:'debug.pose',p:[106.5,.114,472.35],yaw:Math.PI},'debug')
  w.advance(8)
  const bins=new BinTrain(w,link,()=>link.sent.push('pose'),()=>{})
  const saved=w.save()
  const loose=(x=106500,z=473300):RoomBin=>({pose:[0,x,635,z,-1571,0,0,0,0],rider:link.id})
  const pulling=(x:number):RoomBin=>({pose:[0,x,716,474550,-1571,-719,0,0,1],rider:link.id,driver:'p1'})
  const start=performance.now()
  function receive(row:RoomBin,t:number,speed=4,car=bike){
    const frame:RoomFrame={tick:t,events:[],actors:[
      {id:'p1',name:'A',mode:'ride',p:[row.pose[1]/1000+1.5,.1,474.55],yaw:-1.571,speed},
      {id:'p2',name:'B',mode:'ride',p:[row.pose[1]/1000,.6,row.pose[3]/1000],yaw:-1.571,speed:0}
    ],bins:[row],vehicles:[]}
    if(row.driver)frame.vehicles!.push({id:car,driver:row.driver,passengers:[],p:frame.actors[0].p,
      yaw:-1.571,pitch:0,roll:0,speed,steer:0,travel:t*speed/1000})
    bins.push(frame,start+t,start+t)
    bins.update(start+t)
  }
  return {w,link,bins,saved,loose,pulling,receive,start,dispose:()=>{bins.dispose();w.dispose()}}
}
test('room / the passenger follows the same moving bin through pickup and release, without changing the personal save',()=>{
  const {w,link,bins,saved,loose,pulling,receive,start,dispose}=setup()
  try{
    w.run({type:'use'})
    assert.deepEqual(link.sent,['pose','bin'])
    assert.equal(bins.passenger,undefined)
    const entry=w.actor.p.slice()
    receive(loose(),10)
    assert.equal(w.passengerSeat?.id,id)
    receive(pulling(109000),100)
    receive(pulling(109400),200)
    bins.update(start+150+roomDelayMs+30)
    assert(Math.abs(w.position(id)[0]-109.2)<.001)
    assert.deepEqual(bins.trains.get(bike),[id])
    assert.deepEqual(w.binRide?.place,{position:1,total:1})
    assert(w.physics.remoteBins.has(id))
    assert(!bins.available(id))
    assert.equal(bins.samples(false),undefined)
    w.advance(3)
    assert(dist(w.actor.p,binFloor(w.position(id),w.state.collection!.bins[id]))<.001)
    assert.equal(w.passengerSeat?.id,id)
    const save=w.save()
    assert.deepEqual(save.state.actor.p,entry)
    assert.deepEqual(save.objects[id],saved.objects[id])
    assert.deepEqual(save.state.collection!.bins[id],saved.state.collection!.bins[id])
    receive(loose(109400,474550),340)
    assert(!w.physics.remoteBins.has(id)&&!bins.trains.size)
    assert.equal(w.binRide?.place,undefined)
    assert.equal(w.passengerSeat?.id,id)
    assert(plane(w.actor.p,w.position(id))<.001)
    w.run({type:'use'});w.advance(5)
    assert.deepEqual(link.sent.slice(-2),['alight','pose'])
    assert(!w.passengerSeat&&w.physics.canStand(w.actor.p))
    assert(plane(w.actor.p,w.position(id))>.7)
    bins.reset()
    assert(dist(w.position(id),saved.objects[id].p)<.001)
  }finally{dispose()}
})
test('room / a bin and its passenger follow the same delayed racing-speed samples as the driver',()=>{
  const {w,bins,loose,pulling,receive,start,dispose}=setup()
  try{
    w.run({type:'use'})
    receive(loose(),10)
    receive(pulling(109000),100,97.22,'fleet.arrow')
    receive(pulling(128444),300,97.22,'fleet.arrow')
    bins.update(start+200+roomDelayMs+30)
    assert(Math.abs(w.position(id)[0]-118.722)<.001)
    assert(dist(w.actor.p,binFloor(w.position(id),w.state.collection!.bins[id]))<.001)
  }finally{dispose()}
})
test('room / a failed send, expired seat request or load cannot seat the player on a stale confirmation',()=>{
  const {w,link,bins,saved,loose,receive,start,dispose}=setup()
  try{
    link.connected=false
    w.run({type:'use'})
    link.connected=true
    receive(loose(),30)
    assert(!w.passengerSeat)
    assert(link.sent.includes('alight'))
    bins.reset()
    w.run({type:'use'})
    w.load(saved)
    receive(loose(),120)
    assert(!w.passengerSeat&&!w.physics.occupiedBin)
    assert.deepEqual(w.actor.p,saved.state.actor.p)
    bins.reset()
    w.run({type:'use'})
    receive(loose(),Math.ceil(performance.now()-start)+3000)
    assert(!w.passengerSeat)
    assert.equal(link.sent.filter(op=>op==='bin').length,3)
  }finally{dispose()}
})
test('room / a late visitor sees the parked rescue bike and every link until the driver leaves',()=>{
  const w=new World(campus,true),link=new LocalLink('campus.test')
  installConvoy(w)
  link.id='p2'
  const view={bindings:new Map()} as View
  const rides=new RoomRides(w,view,link,()=>{},()=>{})
  try{
    const parked:VehiclePose={id:bike,p:[118,.1,474.55],yaw:-1.571,pitch:0,roll:0,speed:0,steer:0,travel:14}
    const at=vehicleBody(parked.p,w.defs.get(bike)!.ride!,parked.yaw,0,0)
    const tail='clean.bin1'
    const rows:RoomBin[]=[
      {driver:'p1',pose:[1,115600,422,474550,-1571,0,1571,1,2]},
      {driver:'p1',parked,pose:[0,116500,422,474550,-1571,0,1571,1,1]}
    ]
    const f:RoomFrame={tick:100,events:[],vehicles:[],bins:rows,actors:[
      {id:'p1',name:'A',mode:'foot',p:[117,.1,473.4],yaw:0,speed:0},
      {id:link.id,name:'B',mode:'foot',p:w.actor.p,yaw:0,speed:0}
    ]}
    rides.push(f,1000,1000)
    w.advance(3)
    assert(w.guestFleet?.ids.has(bike))
    assert(dist(w.position(bike),at)<.001)
    assert.deepEqual(rides.bins?.trains.get(bike),[id,tail])
    assert.deepEqual(w.physics.remoteBins,new Set([id,tail]))
    assert(dist(w.position(tail),[115.6,.422,474.55])<.001)
    const free=rows.map(({pose})=>({pose:[...pose] as typeof pose}))
    for(const b of free)b.pose[8]=0
    rides.push({...f,tick:104,bins:free,actors:f.actors.slice(1)},1140,1140)
    assert(!w.guestFleet?.ids.has(bike))
    assert.equal(w.physics.remoteBins.size,0)
    assert.equal(rides.bins?.trains.size,0)
    assert(dist(w.position(bike),at)<.001)
  }finally{rides.dispose();w.dispose()}
})

test('room / two live campus worlds agree on a real pickup and release on the plaza route',()=>{
  const game=new RoomGame()
  class Peer extends LocalLink{
    send(input:Parameters<CampusLink['send']>[0]){
      return game.input(this.id,input)
    }
  }
  function campusPeer(name:string){
    const w=new World(campus,true),uninstall=installConvoy(w),link=new Peer('campus.test')
    link.id=name
    game.add(name)
    const view={bindings:new Map(),journey:{pending:false}} as unknown as View
    const rides=new RoomRides(w,view,link,publish,()=>{})
    function publish(){
      if(rides.passenger)return
      const vehicle=drivenPose(w),bins=rides.bins?.samples(!!vehicle)
      assert.ok(link.send({op:'pose',mode:vehicle?'ride':'foot',p:w.actor.p,yaw:w.actor.yaw,
        speed:Math.hypot(w.actor.v[0],w.actor.v[2]),vehicle,bins}))
    }
    return {w,rides,publish,dispose(){rides.dispose();uninstall();w.dispose()}}
  }
  const driver=campusPeer('p1'),guest=campusPeer('p2')
  try{
    driver.w.run({type:'debug.pose',p:driver.w.defs.get('clean.start')!.p,yaw:Math.PI},'debug')
    driver.w.run({type:'use'})
    driver.w.advance(240)
    assert.equal(driver.w.actor.riding,bike)
    guest.w.run({type:'debug.pose',p:[106.5,.114,472.35],yaw:Math.PI},'debug')
    guest.w.advance(8)
    const original=guest.w.position(id)
    let now=performance.now()
    function exchange(){
      driver.publish();guest.publish()
      for(let j=0;j<5;j++)game.step()
      const frame=structuredClone(game.frame())
      assert.ok(validFrame(frame))
      now+=1000/12
      for(const {rides} of [driver,guest])rides.push(frame,now,now)
    }
    exchange()
    assert.equal(guest.rides.hint?.text,'钻进垃圾桶')
    assert.ok(guest.rides.interact())
    exchange()
    assert.equal(guest.w.passengerSeat?.id,id)
    driver.w.request({type:'toggleTow'})
    driver.w.run({type:'move',forward:1,right:0})
    for(let i=0;i<23;i++){
      driver.w.advance(8)
      guest.w.advance(8)
      exchange()
    }
    const train=driver.w.state.collection!.train
    assert.ok(train.includes(id))
    assert.deepEqual(guest.rides.bins?.trains.get(bike),train)
    assert.ok(plane(guest.w.actor.p,original)>2)
    assert.ok(dist(guest.w.save().objects[id].p,original)<.001)
    for(let i=train.length;i>0;i--)driver.w.run({type:'unhook'})
    exchange()
    assert.equal(guest.w.passengerSeat?.id,id)
    assert.equal(guest.rides.bins?.trains.size,0)
    assert.ok(guest.rides.interact())
    exchange()
    assert.equal(guest.w.passengerSeat,undefined)
    assert.ok(guest.w.physics.canStand(guest.w.actor.p))
    assert.equal(game.frame().bins?.find(b=>b.pose[0]===0)?.rider,undefined)
  }finally{guest.dispose();driver.dispose()}
})
