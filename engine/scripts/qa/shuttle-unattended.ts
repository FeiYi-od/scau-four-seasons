// SPDX-License-Identifier: MIT
// Leave the player at the stop for a full lap. Test passenger exchanges,
// streaming beyond the player, a remote pickup request and a second departure.
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {plane,wave} from '../../src/kernel/math'
import {manifest} from '../../src/systems/shuttleService'

await ready()
const w=new World(compile(loadSources('campus'),'campus'),true),id='fleet.zijing'
try{
  w.run({type:'travel',id:'shuttle.taishan9'});w.advance(24)
  const before=w.actor.p,yaw=w.actor.yaw
  let boarded=0,off=0,left=0,called=false,reverse=false
  const stops:string[]=[]
  for(let i=0;i<900*HZ;i++){
    const events=w.step(),v=w.state.vehicles[id],s=v.service!
    assert(s&&!w.actor.riding&&!w.actor.seated&&!w.actor.transition)
    assert(plane(before,w.actor.p)<.02&&Math.abs(wave(w.actor.yaw-yaw))<.001)
    if(i%HZ===0)assert.equal(manifest(id,s,w.state.tick).driver.progress,1)
    if(!reverse&&v.speed<-.5){reverse=true;w.load(w.save())}
    if(!called&&v.odometer>530){
      const p=w.position(id)
      w.run({type:'summon',id})
      assert.equal(s.pickup,0)
      assert(plane(p,w.position(id))<.11)
      called=true
      w.load(w.save())
    }
    for(const f of events){
      assert(!['actor.recovered','actor.blocked','vehicle.scraped','vehicle.impact','shuttle.blocked'].includes(f.type),
        f.type+' '+f.target+' '+w.position(id))
      if(f.type==='shuttle.boarded')boarded++
      if(f.type==='shuttle.alighted')off++
      if(f.type==='shuttle.departed')left++
      if(f.type!=='shuttle.arrived')continue
      assert.equal(v.speed,0)
      stops.push(String(f.data!.stop))
      console.log(f.data!.stop,Math.round(v.odometer),'m',Math.round(i/HZ),'s',boarded,off)
      if(!s.stop)assert.equal(s.departAt!-s.since,20*HZ)
    }
    if(left===6)break
  }
  assert.deepEqual(stops,['教四','经管学院','教六','西南门','泰山九栋'])
  assert(reverse&&called&&boarded===6&&off===5&&left===6)
  console.log('PASS · unattended, remote pickup, driver, five exchanges and second departure')
}finally{w.dispose()}
