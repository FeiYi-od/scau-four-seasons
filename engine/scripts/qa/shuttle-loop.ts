// SPDX-License-Identifier: MIT
// Real campus, default collisions, no teleport or transform edits after boarding.
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {dist,plane} from '../../src/kernel/math'
import {services,stopAt} from '../../src/systems/shuttleService'

await ready()
const id='fleet.zijing',line=services.get(id)!
const w=new World(compile(loadSources('campus'),'campus'),true)
try{
  w.run({type:'travel',id:'shuttle.taishan9'});w.advance(24)
  const key=id+'.s01'
  w.run({type:'sit',id:key})
  w.advance(w.actor.transition!.duration)
  const from=w.state.tick
  const stops:string[]=[]
  let reversed=false,departed=0,exchanges=0
  for(let i=0;i<900*HZ;i++){
    const events=w.step(),bus=w.state.vehicles[id],s=bus.service
    assert(s&&w.actor.seated?.slot===key,'lost passenger at '+i)
    assert(plane(w.position(id),w.actor.p)<3&&Math.abs(bus.speed)<8.34)
    if(i%HZ===0)assert(dist(w.actor.p,w.seats.resolve(key)!.p)<.005)
    if(!reversed&&bus.speed<-.5){
      assert.equal(s.turnback,'back')
      reversed=true
      w.load(w.save())
    }
    for(const e of events){
      assert(!['actor.recovered','actor.blocked','vehicle.scraped','vehicle.impact','shuttle.blocked'].includes(e.type),
        e.type+' '+e.target+' at '+w.position(id))
      if(e.type==='shuttle.departed')departed++
      if(e.type==='shuttle.alighted')exchanges++
      if(e.type!=='shuttle.arrived')continue
      assert.equal(bus.speed,0)
      assert.equal(s.stop,(stops.length+1)%line.stops.length)
      const station=line.stops[s.stop]
      assert.equal(stopAt(id,w.position(id),bus.yaw)?.i,s.stop)
      assert(plane(station.at,w.position(id))<.55)
      stops.push(station.name)
      console.log(station.name,Math.round(bus.odometer)+' m',Math.round((w.state.tick-from)/HZ)+' s')
      // Exercise a real exit on a forked checkpoint, then keep riding.
      const data=w.save()
      w.run({type:'stand'});w.advance(210)
      assert(!w.actor.seated&&!w.actor.transition&&w.physics.canStand(w.actor.p),station.name+' exit')
      w.load(data)
    }
    if(departed===line.stops.length+1)break
  }
  assert(reversed)
  assert.deepEqual(stops,['教四','经管学院','教六','西南门','泰山九栋'])
  assert.equal(exchanges,5)
  assert.equal(departed,6)
  console.log('PASS · boarded, alighted at each stop, resumed, turned around, departed on the next lap')
}finally{w.dispose()}
