// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {dist,plane,wave,yawQ,forward,right,clamp} from '../src/kernel/math'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'
import {replay} from '../src/kernel/replay'
import {Presentation} from '../src/view/presentation'
import {passengerFrame} from '../src/systems/transfer'
import {manifest} from '../src/systems/shuttleService'
import {passengerKit} from '../src/view/vehicle/passengerKit'
import {Group} from 'three'
import type {Cmd} from '../src/kernel/protocol'

await ready()
const campus=compile(loadSources('campus'),'campus'),id='fleet.zijing',origin='shuttle.taishan9'
function send(w:World,c:Cmd){
  const fail=w.run(c).find(f=>f.type==='command.rejected')
  assert(!fail,JSON.stringify(fail))
}
function start(slot='s01'){
  const w=new World(campus,true)
  send(w,{type:'travel',id:origin});w.advance(24)
  const key=id+'.'+slot
  if(!w.seatChoice(key)){
    const q=w.seats.resolve(key)!
    send(w,{type:'visit',p:q.entry!,yaw:q.yaw});w.advance(15)
  }
  send(w,{type:'sit',id:key})
  w.advance(w.actor.transition!.duration)
  assert.equal(w.actor.seated?.slot,key)
  return w
}
test('passenger service / rear-facing rider follows the physical bus, students exchange seats, repeat from the bay',()=>{
  const w=start('s16')
  try{
    assert(w.events.since(0).events.some(e=>e.type==='shuttle.driver'))
    const log:string[]=[]
    let exchange=false
    const nodes=new Map<string,Group>()
    for(let i=0;i<=16;i++)for(const end of ['Open','Closed'])
      nodes.set('Belt'+String(i).padStart(2,'0')+end,new Group())
    const kit=passengerKit(nodes)!
    const belts=()=>{kit.update(w.actor,id,w.state.vehicles[id].service,w.state.tick)
      return [...nodes].filter(([k,o])=>k.endsWith('Closed')&&o.visible).length}
    const start=w.physics.p(id)
    for(let n=0;n<6700;n++){
      for(const e of w.step()){
        if(e.type.startsWith('shuttle.'))log.push(e.type)
        assert(!['actor.blocked','vehicle.scraped','vehicle.impact','actor.recovered'].includes(e.type),e.type)
      }
      const v=w.state.vehicles[id],s=v.service!
      assert(!w.actor.riding)
      if(s.phase==='driving'||s.phase==='braking'){
        assert(dist(w.actor.p,w.seats.resolve(id+'.s16')!.p)<.003)
        assert(Math.abs(wave(w.actor.seated!.yaw-v.yaw-Math.PI))<.01)
        if(n%90===0)assert.equal(belts(),3)
      }else assert.equal(v.speed,0)
      if(s.phase==='boarding'&&s.stop===1&&w.state.tick-s.since===260){
        exchange=true;assert.equal(belts(),2)
        assert.equal(manifest(id,s,w.state.tick).riders.length,0)
      }
      if(n===600){
        const data=w.save(),invalid=structuredClone(data)
        invalid.state.vehicles[id].service!.seat='s16'
        assert.throws(()=>w.load(invalid),/invalid-service/)
        assert.deepEqual(w.save(),data)
        w.load(data)
        const bus=vehicleDirectory(w)({kind:'bus'}).items.find(b=>b.id===id)!
        assert.equal(bus.service?.driver?.id,id+'.driver')
        assert.equal(bus.passengers!.filter(p=>p.occupied).length,2)
        send(w,{type:'move',forward:-1,right:1,brake:true})
      }
      if(s.phase==='boarding'&&s.stop===1&&w.state.tick-s.since>=512)break
    }
    assert(exchange)
    assert.deepEqual(log,['shuttle.boarded','shuttle.departed','shuttle.arrived','shuttle.alighted',
      'shuttle.boarded'])
    assert.equal(belts(),3)
    assert.equal(w.state.vehicles[id].service!.phase,'boarding')
    assert(plane(start,w.physics.p(id))>77)
    send(w,{type:'stand'});w.advance(210)
    assert(!w.actor.seated&&!w.actor.transition&&w.state.vehicles[id].service)
    send(w,{type:'travel',id:origin});w.advance(20)
    const before=w.position(id)
    send(w,{type:'summon',id})
    assert(plane(before,w.position(id))<.1&&plane(start,w.position(id))>77)
    assert.equal(w.state.vehicles[id].service?.pickup,0)
    w.load(w.save())
    assert.equal(w.state.vehicles[id].service?.pickup,0)
  }finally{w.dispose()}
})
test('passenger service / use while moving brakes before stepping onto the pavement, then replay',()=>{
  const w=start()
  try{
    w.advance(620)
    assert(w.state.vehicles[id].speed>4)
    send(w,{type:'use'})
    assert(w.state.vehicles[id].service?.exit&&!w.actor.transition)
    for(let n=0;n<300&&w.actor.seated;n++){
      w.step()
      if(w.actor.transition)assert.equal(w.state.vehicles[id].speed,0)
    }
    assert(!w.actor.seated&&!w.actor.transition&&w.state.vehicles[id].service?.phase==='paused')
    assert(w.physics.canStand(w.actor.p))
    const landing=w.actor.p.slice() as typeof w.actor.p,parked=w.position(id)
    w.advance(550)
    assert(plane(w.actor.p,landing)<.04,'the departing bus dragged the former passenger')
    assert(plane(w.position(id),parked)>3)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
test('passenger service / obstruction holds the bus, no pushing another parked vehicle',()=>{
  const w=start('s05')
  try{
    const other='fleet.ruby'
    w.physics.warp(other,[911,-7.54,482.6],yawQ(Math.PI/2))
    const parked=w.physics.p(other)
    w.advance(1300)
    assert.equal(w.state.vehicles[id].service?.phase,'blocked')
    assert.equal(w.state.vehicles[id].speed,0)
    assert(dist(parked,w.physics.p(other))<.01)
    assert(plane(w.physics.p(id),parked)>3.7)
    send(w,{type:'use'});w.advance(205)
    assert(!w.actor.seated)
  }finally{w.dispose()}
})

test('road profile / wet bank and both transverse kerbs carry vehicles on the visible grade',()=>{
  const w=new World(campus)
  try{
    const p=w.physics,s=p.stream!.data
    assert(s.alignRoad)
    // The 2 m roadProfile strip still controls the underlying bank.
    // On the bridge the tyres ride a separate slate profile (66 faces).
    let peak=0
    for(const z of [302,303,304]){
      for(let x=-366;x<=-304;x++){
        const h=s.roadHeight(x,z)
        peak=Math.max(peak,Math.abs(s.height(x,z)-s.height(x-1,z)))
        p.ensure([x,h,z])
        const top=p.support([x,h,z],.55,.6)
        assert(top&&Math.abs(top.y-h)<.015,JSON.stringify({x,z,h,top}))
      }
    }
    assert(peak<=.101)
    assert.equal(s.grid[s.cols*((306-s.shape.z)/2)+(-348-s.shape.x)/2],-793)
    for(const z of [550.16,622.84])for(const x of [817,818,819]){
      assert(s.height(x,z)>-.84)
    }
    const section=new Int16Array([0,0,0,0,0,2000,0,0,3800])
    s.alignRoad(section,-348,-7.78,304,.001)
    assert.equal(section[1],340)
    assert.equal(section[4],0)
    assert.equal(section[7],0)
  }finally{w.dispose()}
})

test('loop bays / initial access points are usable without a summon',()=>{
  const w=new World(campus,true)
  try{
    const before=w.save()
    for(const id of ['fleet.ruby','fleet.orchard','fleet.arrow','fleet.furrow']){
      w.load(before)
      const e=w.defs.get(id)!,at=e.ride!.access!.stand
      send(w,{type:'visit',p:at,yaw:e.yaw!});w.advance(18)
      send(w,{type:'ride',id})
      w.advance(w.actor.transition!.duration+3)
      assert.equal(w.actor.riding,id)
    }
  }finally{w.dispose()}
})

// Inspect the footprint, not just the centre of the parked rigid body.
// On wider motor roads, reserve at least a 2.4 m gap across the centreline.
// Short or narrow shared lanes are checked by the drive test on the route.
test('campus parking / default bays leave the middle of motor roads clear',()=>{
  const w=new World(campus,true)
  try{
    const roads=w.physics.stream!.data.roads!.meta.roads.filter(([, ,width,kind])=>
      width>=6&&!['footway','path','steps','pedestrian'].includes(kind))
    assert(roads.length)
    for(const e of w.rides){
      assert(e.body?.shape==='box')
      const [width,,length]=e.body.size,[x,,z]=e.p
      const f=forward(e.yaw??0),r=right(e.yaw??0)
      for(const [id,,,,line] of roads)for(let i=1;i<line.length;i++){
        const [u,v]=line[i-1],dx=line[i][0]-u,dz=line[i][1]-v,len2=dx*dx+dz*dz
        if(!len2)continue
        const t=clamp(((x-u)*dx+(z-v)*dz)/len2)
        const cx=x-u-t*dx,cz=z-v-t*dz,d=Math.hypot(cx,cz)
        if(d>1.2+(width+length)/2)continue
        const projection=width*Math.abs(cx*r[0]+cz*r[2])+length*Math.abs(cx*f[0]+cz*f[2])
        assert(d>0&&d-.5*projection/d>=1.2,e.id+' blocks '+id)
      }
    }
  }finally{w.dispose()}
})

test('shuttle / the driver and first guest leave without the player, visible from the stop',()=>{
  const w=new World(campus,true)
  try{
    send(w,{type:'travel',id:origin});w.advance(24)
    const from=w.position(id),observer=w.actor.p.slice() as typeof w.actor.p
    const crew=()=>manifest(id,w.state.vehicles[id].service!,w.state.tick)
    assert.equal(crew().driver.progress,1)
    assert.equal(crew().riders.length,0)
    w.advance(450)
    assert(crew().riders[0].progress>0&&crew().riders[0].progress<1)
    w.load(w.save())
    w.advance(1700)
    assert.equal(crew().riders[0].progress,1)
    assert(!w.actor.seated&&!w.actor.riding&&plane(w.actor.p,observer)<.01)
    assert(plane(from,w.position(id))>5)
    const pr=new Presentation(w),p=w.position(id)
    pr.remember([id]);w.step();pr.at(.5)
    assert(plane(pr.position(id,w.position(id)),p)<plane(w.position(id),p)*.51)
  }finally{w.dispose()}
})
test('shuttle / chassis, seat and passenger share a clock between simulation steps',()=>{
  const w=start(),pr=new Presentation(w)
  try{
    const slot=w.seats.byKey.get(id+'.s01')!.slot
    w.advance(750)
    let turning=0
    for(let i=0;i<1300;i++){
      const old=w.actor.seated!.yaw
      pr.remember([id]);w.step()
      const now=w.physics.pose(id)
      turning=Math.max(turning,Math.abs(wave(old-w.actor.seated!.yaw)))
      for(const f of [0,.25,.5,.75]){
        const a=pr.at(f).actor
        const seat=passengerFrame(slot,{...now,p:pr.position(id,now.p),q:pr.rotation(id,now.q)})
        assert(dist(a.p,seat.p)<.0005)
        assert(Math.abs(wave(a.seated!.yaw-seat.yaw))<.0001)
      }
    }
    assert(turning>.0002)
  }finally{w.dispose()}
})
