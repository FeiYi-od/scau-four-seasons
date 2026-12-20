// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {look,dist,plane} from '../src/kernel/math'
import {checkCommand,HZ,type Cmd} from '../src/kernel/protocol'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'
import {platform,services} from '../src/systems/shuttleService'
import {serviceRange} from '../src/systems/shuttleCall'
import {waitingPose,walkingAt} from '../src/systems/shuttleFoot'

await ready()
const campus=compile(loadSources('campus'),'campus')
const id='fleet.zijing',line=services.get(id)!
function send(w:World,c:Cmd){
  const log=w.run(c)
  assert(!log.some(e=>e.type==='command.rejected'),JSON.stringify(log))
}


test('shuttle / a cancelled driving transfer keeps the same crew; a parked driver gets the wheel back',()=>{
  const w=new World(campus,true)
  try{
    send(w,{type:'travel',id:'shuttle.taishan9'});w.advance(7*HZ)
    const original=w.state.vehicles[id].service!.cause
    send(w,{type:'use'});w.advance(72)
    w.load(w.save());send(w,{type:'cancel'});w.advance(92)
    assert.equal(w.state.vehicles[id].service?.cause,original)
    assert(!w.actor.transition)
    send(w,{type:'use'});w.advance(310)
    const b=w.state.vehicles[id]
    assert.equal(w.actor.riding,id);assert(!b.service)
    assert.equal(b.curb?.relief?.guest?.rider,0)
    const view=vehicleDirectory(w)({kind:'bus'}).items.find(e=>e.id===id)!
    assert.equal(view.relief?.driver.seat,'s01')
    assert.equal(view.relief?.riders[0]?.progress,1)
    assert.equal(view.passengers?.filter(s=>s.occupied).length,2)
    const bad=w.save()
    bad.state.vehicles[id].curb!.relief!.seat='s01'
    assert.throws(()=>w.load(bad),/invalid-platform-traffic/)
    w.load(w.save())
    send(w,{type:'use'});w.advance(410)
    assert(!w.actor.riding)
    assert.equal(w.state.vehicles[id].service?.stop,0)
    assert(!w.state.vehicles[id].curb?.relief)
    w.load(w.save())
    const crew=vehicleDirectory(w)({kind:'bus'}).items.find(e=>e.id===id)!.service!
    assert.equal(crew.driver?.seat,'00')
    assert.equal(crew.riders?.[0]?.progress,1)
  }finally{w.dispose()}
})

test('shuttle / a borrowed vehicle stays in sight and rejoins after a detour only once out of view',()=>{
  const w=new World(campus,true)
  try{
    send(w,{type:'travel',id:'shuttle.taishan9'});w.advance(18)
    send(w,{type:'use'});w.advance(298)
    assert.equal(w.actor.riding,id)
    send(w,{type:'move',forward:1,right:0});w.advance(325)
    assert(plane(w.position(id),line.stops[0].at)>5)
    send(w,{type:'move',forward:0,right:0,brake:true});w.advance(230)
    send(w,{type:'use'});w.advance(380)
    assert(!w.actor.riding&&!w.actor.transition)
    assert(w.state.vehicles[id].curb?.relief)
    assert(!w.seatChoice(id+'.s01'))
    const here=w.position(id)
    w.load(w.save());w.advance(100)
    assert(plane(here,w.position(id))<.02)
    assert.equal(Boolean(w.state.vehicles[id].service),false)
    send(w,{type:'travel',id:'campus.southwest-gate'})
    w.advance(90)
    assert(!w.state.vehicles[id].curb?.relief)
    assert(w.state.vehicles[id].service)
    assert(plane(w.position(id),w.actor.p)>serviceRange)
    send(w,{type:'summon',id,pickup:4});w.advance(100)
    assert.equal(w.state.vehicles[id].service?.pickup,4)
    w.load(w.save())
  }finally{w.dispose()}
})

test('shuttle / every stop offers a walkable queue, player marker and reversible commands',()=>{
  const w=new World(campus,true)
  try{
    w.step()
    const bus=w.state.vehicles[id],s=bus.service!
    const route=vehicleDirectory(w)({kind:'bus'}).items.find(e=>e.id===id)!.service!
    assert.equal(route.stations.length,line.stops.length)
    for(const station of route.stations){
      const k=station.index,at=platform(id,k)!
      assert.equal(checkCommand(station.command),null)
      assert.equal(checkCommand(station.navigate),null)
      assert.deepEqual(station.platform,at)
      const waiting=waitingPose(id,k,bus,w.state.tick)!
      assert(plane(waiting.p,at)>1)
      for(const p of [at,waiting.p]){
        w.physics.ensure(p)
        const ground=w.physics.support(p,.21,.21,[id])!
        assert(ground&&Math.abs(ground.y-p[1])<.06)
        assert(w.physics.canStand([p[0],ground.y,p[2]],id))
      }
    }
    for(const pickup of [-1,1.2,NaN,Infinity,'0',true,null,[0]])
      assert(checkCommand({type:'summon',id,pickup}))
    assert(checkCommand({type:'stand',at:'hail'}))
    assert(w.run({type:'summon',id,pickup:line.stops.length}).some(e=>e.type==='command.rejected'))
    send(w,{type:'summon',id,pickup:3})
    send(w,{type:'summon',id,pickup:2});assert.equal(s.pickup,2)
    send(w,{type:'summon',id,pickup:'cancel'})
    assert.equal(s.pickup,undefined);assert.equal(s.callAt,undefined)
    assert.equal(w.state.pin,null)
  }finally{w.dispose()}
})

test('shuttle / an observed chassis stays put, including a remote call, transfer and restore',()=>{
  const w=new World(campus,true)
  try{
    send(w,{type:'travel',id:'shuttle.taishan9'});w.advance(20)
    const before=w.position(id)
    send(w,{type:'summon',id,pickup:4});w.advance(160)
    assert(plane(before,w.position(id))<.01)
    assert.equal(w.state.vehicles[id].service!.pickup,4)
    const invalid=w.save()
    invalid.state.vehicles[id].service!.pickup=5
    assert.throws(()=>w.load(invalid),/invalid-service/)
    send(w,{type:'sit',id:id+'.s01'});w.advance(270)
    assert.equal(w.actor.seated?.host,id)
    assert.equal(w.state.vehicles[id].service!.pickup,undefined)
    send(w,{type:'stand',at:3});w.load(w.save())
    assert.equal(w.state.vehicles[id].service!.drop,3)
    send(w,{type:'stand',at:'cancel'})
    assert(!w.actor.transition&&w.actor.seated)
    assert.equal(w.state.vehicles[id].service!.drop,undefined)
  }finally{w.dispose()}
})

test('shuttle / call re-enters an empty lane beyond sight and drives into a live station',()=>{
  const w=new World(campus,true)
  try{
    const at=platform(id,4)!
    send(w,{type:'visit',p:at,yaw:look(at,line.stops[4].at)});w.advance(17)
    send(w,{type:'summon',id,pickup:4})
    const initial=w.position(id)
    w.advance(24);w.load(w.save())
    assert(dist(initial,w.position(id))<.1)
    let joined=0
    for(let i=0;i<32*HZ;i++){
      const before=w.position(id),events=w.step(),after=w.position(id)
      if(events.some(e=>e.type==='shuttle.approaching')){
        joined++
        assert(plane(w.actor.p,before)>serviceRange&&plane(w.actor.p,after)>serviceRange)
        assert(plane(before,after)>100)
        w.load(w.save())
      }else assert(dist(before,after)<.18)
      if(events.some(e=>e.type==='shuttle.arrived'))break
    }
    const bus=w.state.vehicles[id]
    assert.equal(joined,1);assert.equal(bus.service!.stop,4)
    assert.equal(bus.service!.phase,'boarding');assert.equal(bus.speed,0)
    assert(plane(w.position(id),line.stops[4].at)<.56)
    w.advance(3*HZ)
    const walker=bus.curb!.walking[0],first=walkingAt(walker,w.state.tick).p
    assert.equal(walker.rider,3)
    w.load(w.save());w.advance(3*HZ)
    const person=w.state.vehicles[id].curb!.walking[0]
    assert(plane(first,walkingAt(person,w.state.tick).p)>2.3)
    send(w,{type:'use'});w.advance(290)
    assert.equal(w.actor.seated?.host,id)
    assert(!w.actor.riding)
  }finally{w.dispose()}
})
