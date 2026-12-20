// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {look,dist,plane} from '../../src/kernel/math'
import {HZ,type Cmd} from '../../src/kernel/protocol'
import {platform,services} from '../../src/systems/shuttleService'
import {serviceRange,hailPoint} from '../../src/systems/shuttleCall'
import {walkingAt} from '../../src/systems/shuttleFoot'

await ready()
const campus=compile(loadSources('campus'),'campus')
const id='fleet.zijing',line=services.get(id)!
function send(w:World,c:Cmd){
  const log=w.run(c)
  assert(!log.some(e=>e.type==='command.rejected'),JSON.stringify(log))
}

// Run from engine/. Uses only commands a player can issue and measured
// campus positions. No route edits, forced phases or artificial steering.
const w=new World(campus,true),base=w.save()
try{
  for(let n=1;n<=line.stops.length;n++){
    const k=n%line.stops.length,station=line.stops[k],p=platform(id,k)!
    w.load(base)
    if(!k)w.advance(4600) // let the initial service leave the bay first
    send(w,{type:'visit',p,yaw:look(p,station.at)});w.advance(18)
    send(w,{type:'summon',id,pickup:k})
    const start=w.state.tick
    let met=false
    for(let i=0;i<55*HZ;i++){
      const from=w.position(id),events=w.step(),to=w.position(id)
      if(events.some(e=>e.type==='shuttle.approaching')){
        assert(!met&&plane(w.actor.p,from)>serviceRange&&plane(w.actor.p,to)>serviceRange)
        met=true;w.load(w.save())
      }else assert(dist(from,to)<.2)
      assert(!events.some(e=>['shuttle.blocked','vehicle.impact','vehicle.scraped'].includes(e.type)))
      if(plane(w.actor.p,to)<48)assert.equal(hailPoint(w,id),undefined)
      if(events.some(e=>e.type==='shuttle.arrived'))break
    }
    const bus=w.state.vehicles[id]
    assert(met&&bus.service?.phase==='boarding'&&bus.service.stop===k)
    assert(plane(w.position(id),station.at)<.55)
    const arrival=(w.state.tick-start)/HZ
    w.advance(3*HZ)
    const first=walkingAt(bus.curb!.walking[0],w.state.tick).p
    w.load(w.save());w.advance(3*HZ)
    const last=walkingAt(w.state.vehicles[id].curb!.walking[0],w.state.tick).p
    assert(plane(first,last)>2)
    send(w,{type:'use'});w.advance(5*HZ)
    assert(w.actor.seated?.host===id&&!w.actor.riding)
    assert(w.state.vehicles[id].service?.phase==='driving')
    console.log(station.name,arrival.toFixed(1)+' s',w.actor.seated.slot,'walk',plane(first,last).toFixed(1)+' m')
  }
  for(const sight of [36,14,5]){
    w.load(base)
    send(w,{type:'visit',p:[838,-4.79,481],yaw:-1.52})
    while(w.state.tick<3400&&plane(w.position(id),w.actor.p)>sight)w.step()
    assert.equal(w.hailable(),id);send(w,{type:'use'})
    w.advance(18);w.load(w.save())
    for(let i=0;i<12*HZ&&w.state.vehicles[id].service?.phase!=='paused';i++)w.step()
    const bus=w.state.vehicles[id]
    assert(bus.service?.hail&&bus.speed===0&&bus.service?.phase==='paused')
    const gap=plane(w.actor.p,w.position(id));assert(gap<3)
    send(w,{type:'use'});w.advance(300)
    assert.equal(w.actor.seated?.host,id)
    send(w,{type:'stand',at:2});send(w,{type:'stand',at:'cancel'});send(w,{type:'stand',at:1});w.load(w.save())
    for(let i=0;i<70*HZ&&w.actor.seated;i++)w.step()
    assert(!w.actor.seated&&!w.actor.transition&&w.state.vehicles[id].service?.stop===1)
    w.advance(350);assert(w.state.vehicles[id].speed>0)
    console.log('hail',sight+' m','door',gap.toFixed(2)+' m','alighted, resumed')
  }
  console.log('PASS · offscreen dispatch, five passenger stops, walk-away, three hand signals, automatic alighting')
}finally{w.dispose()}
