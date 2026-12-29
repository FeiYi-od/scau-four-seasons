// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import type {Vec} from '../src/content/schema'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {dist,wave} from '../src/kernel/math'
import type {RoomVehicle} from '../src/online/types'
import {seatsFor} from '../src/online/vehicleSeats'
import {VehicleWorld} from '../src/online/vehicleWorld'
import {mountPoint,seatPoint} from '../src/online/vehicles'
import {drivenPose,blendRide,VehicleTrack} from '../src/online/vehicleTrack'
import {vehicleBody} from '../src/systems/riding'

await ready()
const campus=compile(loadSources('campus'),'campus')
const blue='fleet.blue',saloon='fleet.street.teaching-sedan'
function chassis(patch:Partial<RoomVehicle>={}):RoomVehicle{
  return {id:blue,p:[98,.111,477],yaw:0,roll:0,pitch:0,speed:0,steer:0,travel:0,driver:'p1',passengers:['p2'],...patch}
}
function close(a:Vec,b:Vec,eps=.0002){
  assert.ok(dist(a,b)<eps,JSON.stringify({a,b}))
}

test('a fitted driver saves a normal live ride without switching the current physics owner',()=>{
  const w=new World(campus)
  try{
    let loaded=0
    w.movement={
      vehicle:()=>blue,driver:()=>({id:blue,speed:1.85,steer:.18}),riding:()=>({phase:'riding',speed:1.85}),
      restored:()=>{loaded++},tick:()=>[0,0,0]
    }
    const initial=[...w.actor.p] as Vec
    const save=w.save()
    assert.equal(w.actor.riding,null)
    assert.equal(w.state.vehicles[blue].speed,0)
    close(w.actor.p,initial)
    assert.equal(w.describeActor().control,'vehicle')
    assert.equal(w.space.navigation.driverId,blue)
    assert.equal(w.space.navigation.mode,'ride')
    assert.equal(save.state.actor.riding,blue)
    assert.equal(save.state.vehicles[blue].speed,1.85)
    assert.equal(save.state.vehicles[blue].steer,.18)
    assert(dist(save.state.actor.p,save.objects[blue].p)<2)
    w.load(save)
    assert.equal(loaded,1)
    assert.equal(w.actor.riding,blue)
    assert.equal(w.state.vehicles[blue].speed,1.85)
  }finally{w.dispose()}
})
test('the fitted motor reports mount, interrupted exit and parking only on completed transitions',()=>{
  const w=new World(campus)
  try{
    let driving=false,changing=true
    w.movement={
      vehicle:()=>blue,driver:()=>driving?{id:blue,speed:0,steer:0}:undefined,
      riding:()=>({phase:changing?'transfer':driving?'riding':'parked',speed:0}),
      transfer:()=>changing?{id:blue,side:1,duration:43,kind:driving?'dismount':'mount'}:undefined,
      tick:()=>[0,0,0]
    }
    w.step();w.step()
    driving=true;changing=false;w.step()
    changing=true;w.step()
    changing=false;w.step()
    changing=true;w.step()
    driving=false;changing=false;w.step()
    const events=w.events.since().events.filter(e=>e.type.startsWith('transfer.')||
      e.type==='vehicle.mounted'||e.type==='vehicle.parked'||e.type==='vehicle.dismounted')
    assert.deepEqual(events.map(e=>e.type),[
      'transfer.started','vehicle.mounted','transfer.started','transfer.cancelled',
      'transfer.started','vehicle.dismounted','vehicle.parked'
    ])
  }finally{w.dispose()}
})

test('room vehicle history crosses ±pi and a wheel wrap but never blends between teleports or drivers',()=>{
  const a=chassis({yaw:3.12,crank:-3.1,travel:9999.7,speed:12})
  const b=chassis({yaw:-3.13,crank:3.13,travel:.3,p:[99,.111,477],speed:12})
  const mid=blendRide(a,b,.5)
  assert.ok(Math.abs(mid.yaw)>3.1&&Math.abs(mid.crank!)>3.1)
  assert.equal(mid.travel,10000)
  const track=new VehicleTrack()
  track.push(a,500)
  track.push(a,556)
  track.push(b,600)
  close(track.sample(550)!.p,[98.5,.111,477])
  assert.strictEqual(track.sample(740),b)
  const jump=chassis({p:[400,2,400]})
  track.push(jump,810)
  assert.strictEqual(track.sample(720),jump)
  const next=chassis({...jump,driver:'p4',p:[401,2,400]})
  track.push(next,840)
  assert.strictEqual(track.sample(814),next)
})
test('a 200 ms gap at racing speed is continuous, while a real relocation still cuts',()=>{
  const a=chassis({id:'fleet.arrow',speed:97.22,passengers:[]})
  const b=chassis({...a,p:[98,.111,457.556],travel:19.444})
  const track=new VehicleTrack()
  track.push(a,100)
  track.push(b,300)
  close(track.sample(200)!.p,[98,.111,467.278])
  assert.equal(track.sample(200)!.travel,9.722)
  const reset=chassis({...b,p:[98,.111,397]})
  track.push(reset,500)
  assert.equal(track.sample(400),reset)
  const parked=chassis({...reset,p:[98,.111,377],speed:0})
  track.push(parked,501)
  assert.equal(track.sample(500),parked)
})
test('passenger uses the real campus chassis, keeps both cameras independent and cannot accelerate or summon it',()=>{
  const w=new World(campus)
  const vehicles=new VehicleWorld(w)
  try{
    w.advance(18)
    const saved=w.save(),start=[...w.actor.p] as Vec
    const v=chassis({speed:8,yaw:1.3,roll:.05,pitch:-.02})
    const seat=seatsFor(blue)!.passengers[0]
    assert(vehicles.apply(v));assert(vehicles.follow(v,0))
    w.advance(8)
    assert.equal(w.actor.riding,null)
    assert.equal(w.describeActor().control,'seat')
    assert.equal(w.describeActor().passenger,v.id)
    assert.equal(w.describeActor().permissions.ride.ok,false)
    close(w.actor.p,seatPoint(v,seat))
    close(w.physics.foot(),w.actor.p)
    close(w.eye,mountPoint(v,[seat[0],seat[1]+.75,seat[2]-.13]))
    const centre=vehicleBody(v.p,w.defs.get(blue)!.ride!,v.yaw,v.pitch,v.roll)
    close(w.physics.p(blue),centre)
    assert(w.physics.fleet.near(w.actor.p,3).some(e=>e.id===blue))
    assert.ok(!w.physics.canStand(v.p),'the other driver occupies the collider')
    w.run({type:'look',yaw:-1.8,pitch:.21})
    w.run({type:'move',forward:1,right:1})
    w.advance(30)
    assert.equal(w.actor.yaw,-1.8);assert.equal(w.state.vehicles[blue].yaw,1.3)
    close(w.actor.p,seatPoint(v,seat))
    assert(w.run({type:'summon',id:blue}).some(e=>e.type==='command.rejected'))
    assert.equal(drivenPose(w),undefined)
    assert.equal(w.state.vehicles[blue].speed,8)
    for(let i=1;i<=72;i++){
      const step=chassis({...v,p:[98+i/12,.111,477],yaw:wave(1.3+i/36)})
      vehicles.apply(step);vehicles.follow(step,0)
      w.step()
      close(w.actor.p,seatPoint(step,seat))
    }
    const snap=w.save()
    close(snap.state.actor.p,start)
    assert.deepEqual(snap.state.vehicles[blue],saved.state.vehicles[blue])
    assert.deepEqual(snap.objects[blue],saved.objects[blue])
    vehicles.drop()
    w.advance(3)
    assert(dist(w.actor.p,start)>3&&dist(w.actor.p,w.position(blue))<3,'exit is at destination')
    assert.equal(w.describeActor().control,'body')
    assert(w.physics.canStand(w.actor.p))
    vehicles.park(blue)
    assert.equal(vehicles.ids.size,0)
    vehicles.dispose()
    assert.equal(w.guestFleet,undefined)
    close(w.position(blue),saved.objects[blue].p)
    w.load(snap)
    close(w.actor.p,start)
  }finally{vehicles.dispose();w.dispose()}
})
test('a saloon accepts front and rear seats, releases on load and a locally reclaimed car stays put',()=>{
  const w=new World(campus),vehicles=new VehicleWorld(w)
  try{
    w.advance(18)
    const original=w.save()
    const v=chassis({id:saloon,p:[98.841,.103,484.039],yaw:-Math.PI/2})
    const layout=seatsFor(v.id)!
    assert.equal(layout.passengers.length,3)
    for(const [i,seat] of layout.passengers.entries()){
      vehicles.apply(v);assert(vehicles.follow(v,i))
      w.advance(2)
      close(w.actor.p,seatPoint(v,seat))
      vehicles.drop()
      assert.ok(w.physics.canStand(w.actor.p))
      assert(dist(w.actor.p,v.p)<4)
    }
    vehicles.follow(v,1);w.load(original)
    assert(!vehicles.trip&&!vehicles.seat&&!vehicles.ids.size)
    close(w.position(v.id),original.objects[v.id].p)
    vehicles.apply(v);vehicles.park(v.id)
    assert(w.run({type:'summon',id:v.id}).every(e=>e.type!=='command.rejected'))
    const summoned=w.position(v.id)
    vehicles.dispose()
    close(w.position(v.id),summoned)
  }finally{vehicles.dispose();w.dispose()}
})

test('a moving passenger stepping off above a drop stays beside the car and lands under gravity',()=>{
  const w=new World(campus),vehicles=new VehicleWorld(w)
  try{
    w.advance(8)
    const v=chassis({p:[98,7,477],speed:4})
    assert(vehicles.apply(v));assert(vehicles.follow(v,0))
    vehicles.drop()
    assert(!w.actor.grounded)
    assert(dist(w.actor.p,v.p)<2)
    w.advance(144)
    assert(w.actor.grounded&&w.actor.p[1]<1)
    assert(Math.hypot(w.actor.p[0]-98,w.actor.p[2]-477)<2)
  }finally{vehicles.dispose();w.dispose()}
})
