// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {trafficFixture} from '../scripts/qa/traffic'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {dist,plane,right,vadd,look,norm} from '../src/kernel/math'
import {cueFor} from '../src/systems/acoustics'
import {vehicleFoot} from '../src/systems/riding'
import {liftDuration} from '../src/systems/rightBike'
import {rotateBy} from '../src/systems/handPose'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'
import type {Vec} from '../src/content/schema'

const target='target'
const row=(w:World)=>vehicleDirectory(w)().items.find(i=>i.id===target)!
function knock(design='blue',direction=1,offset=0){
  const {w,b,def}=trafficFixture('blue',design,offset,direction*Math.PI/2)
  const p=w.physics,v=w.state.vehicles.target,initial=p.p(target),body=p.object(target)
  const seq=w.events.seq
  for(let i=0;i<590&&!v.fall;i++)w.step()
  assert.equal(v.fall?.phase,'loose')
  assert.equal(row(w).state,'tipping')
  assert.ok(body.isDynamic()&&p.looseFrames.has(target)&&!p.dynamic.includes(target))
  const air=w.save()
  w.run({type:'move',forward:0,right:0,brake:true})
  let peak=0
  for(let i=0;i<500&&v.fall?.phase==='loose';i++){
    const before=p.p(target)
    w.step()
    peak=Math.max(peak,dist(before,p.p(target)))
  }
  assert.equal(v.fall?.phase,'down')
  const events=w.events.since(seq).events
  assert.equal(body,p.object(target))
  assert.ok(peak<.165&&plane(initial,p.p(target))>1.1&&Math.abs(v.roll)>1.19)
  assert.ok(!body.isDynamic()&&!p.looseFrames.has(target)&&p.leaning.has(target))
  const contact=p.leaning.get(target)!.cloud
  let min=Infinity
  const pos=p.p(target)
  for(let i=0;i<contact.length;i+=3){
    const q=[...contact.slice(i,i+3)] as Vec
    min=Math.min(min,pos[1]+rotateBy(q,p.q(target))[1])
  }
  assert.ok(Math.abs(min)<.003,'tyres and handle should rest on the ground '+min)
  assert.equal(row(w).state,'fallen')
  return {w,def,e:b,p,v,events,air}
}
function prepare(model='blue',direction=1,side=1){
  const hit=knock(model,direction)
  const {w,e,p,v,def}=hit
  w.run({type:'use'});w.advance(217)
  const save=w.save(),pos=p.p(target)
  const hub=vehicleFoot(pos,e.ride!,v.yaw,v.pitch,v.roll)
  w.dispose()
  const o=new World(def,true)
  o.load(save)
  o.run({type:'debug.place',id:'driver',p:[8,.58,-12]},'debug')
  const spot=vadd(hub,right(v.yaw),(v.roll<0?1:-1)*(side===1?1.68:-.65))
  spot[1]=.014
  o.run({type:'debug.pose',p:spot,yaw:look(spot,pos),pitch:-.56},'debug');o.advance(16)
  assert.equal(o.focus()?.id,target)
  assert.deepEqual(o.describeActor().focus,{id:target,kind:'right'})
  return o
}

for(const model of ['blue','yellow','cycle','moped']){
  test('balance / '+model+' transfers force into a free frame and contact sound, landing on either side',()=>{
    for(const s of [-1,1]){
      const {w,v,events,def,air}=knock(model,s)
      const restored=new World(def)
      try{
        assert.equal(Math.sign(v.roll),-s)
        const displacement=events.find(e=>e.type==='vehicle.displaced')!
        const tip=events.find(e=>e.type==='vehicle.tipping')!
        const down=events.find(e=>e.type==='vehicle.fallen')!
        const sound=events.find(e=>e.type==='vehicle.clattered'&&e.target==='ground')!
        assert.equal(tip.cause,displacement.id)
        assert.equal(tip.origin,'physics')
        assert.equal(sound.cause,tip.id)
        assert.ok(cueFor(w,sound)?.parts.length)
        assert.equal(down.cause,tip.id)
        assert.ok(sound.tick<down.tick&&down.tick>tip.tick+30)
        assert.equal(events.find(e=>e.type==='vehicle.parked'&&e.subject===target)?.cause,down.id)
        assert.deepEqual(replay(def,w.recording).snapshot,w.save())
        restored.load(air)
        assert.ok(restored.physics.object(target).isDynamic())
        restored.run({type:'move',forward:0,right:0,brake:true})
        restored.advance(390)
        assert.equal(row(restored).state,'fallen')
        assert.equal(Math.sign(restored.state.vehicles.target.roll),-s)
        restored.load(w.save())
        const landed=restored.position(target)
        restored.advance(50)
        assert.ok(dist(landed,restored.position(target))<.001)
      }finally{w.dispose();restored.dispose()}
    }
  })
  test('balance / '+model+' raises by hand, walks around a fallen frame and resumes a lift in progress',()=>{
    for(const s of [1,-1]){
      const w=prepare(model,s,s),copy=new World(w.def)
      try{
        const fact=w.run({type:'use'}).find(e=>e.type==='vehicle.righting')
        const r=w.actor.righting!,v=w.state.vehicles.target
        assert.ok(r&&fact)
        if(s<0)assert.ok(r.path.length>2)
        assert.equal(row(w).state,'righting')
        const duration=liftDuration(r)
        const early=w.run({type:'ride',id:target})
        assert.ok(early.some(e=>e.data?.reason==='in-transition'))
        w.advance(r.approach+74-r.index)
        assert.ok(Math.abs(v.roll)<Math.abs(r.roll)&&Math.abs(v.roll)>.64&&!w.actor.riding)
        const midway=w.save()
        copy.load(midway)
        const end=duration-r.index
        w.advance(end);copy.advance(end)
        assert.ok(!v.fall&&!v.coast&&!w.actor.riding&&!w.actor.righting)
        assert.ok(dist(w.position(target),copy.position(target))<.0001)
        assert.ok(dist(w.actor.p,copy.actor.p)<.0001)
        assert.equal(row(w).state,'parked')
        assert.equal(w.events.since(fact.id).events.find(e=>e.type==='vehicle.righted')?.cause,fact.id)
        assert.ok(!w.physics.leaning.has(target)&&w.physics.object(target).isKinematic())
        assert.equal(w.describeActor().focus?.kind,'ride')
        w.run({type:'use'});w.advance(249)
        assert.equal(w.actor.riding,target)
        assert.equal(v.roll,0)
      }finally{copy.dispose();w.dispose()}
    }
  })
}

test('balance / interrupted lifting drops the actual frame with gravity, Agent ride lifts before mounting',()=>{
  const w=prepare()
  try{
    w.run({type:'right',id:target},'agent')
    const r=w.actor.righting!
    w.advance(r.approach+68-r.index)
    const at=w.position(target),roll=w.state.vehicles.target.roll
    const spin=w.physics.object(target).angvel()
    const arc=Math.hypot(spin.x,spin.y,spin.z)/90
    const batch=w.run({type:'cancel'})
    assert.ok(batch.some(e=>e.type==='vehicle.released'&&e.data?.reason==='cancelled'))
    assert.ok(!w.actor.righting&&w.physics.object(target).isDynamic())
    // Letting go carries the angular velocity of the last assisted
    // step. The handle can still rise briefly before gravity wins.
    const release=Math.abs(roll-w.state.vehicles.target.roll)
    assert.ok(dist(at,w.position(target))<.01&&release>.003&&release<=arc+.004,'detached frame lost its angular momentum')
    w.advance(262)
    assert.equal(row(w).state,'fallen')
    w.run({type:'ride',id:target},'agent')
    assert.ok(w.actor.righting&&!w.actor.riding)
    w.advance(700)
    assert.equal(w.actor.riding,target)
  }finally{w.dispose()}
})

test('balance / summon preserves the fallen side and identity, leaving a reachable handle and a real recovery',()=>{
  const w=prepare()
  try{
    const v=w.state.vehicles.target
    const before=w.position(target),side=Math.sign(v.roll),odometer=v.odometer
    w.run({type:'debug.pose',p:[6,.014,6],yaw:.36},'debug');w.advance(12)
    const call=w.run({type:'summon',id:target})
    assert.ok(call.some(e=>e.type==='vehicle.summoned'),JSON.stringify(call))
    w.advance(150)
    assert.equal(row(w).state,'fallen')
    assert.ok(dist(before,w.position(target))>6&&v.odometer>=odometer)
    assert.equal(Math.sign(v.roll),side)
    assert.ok(norm(w.physics.velocity(target))<.001)
    assert.equal(w.describeActor().focus?.kind,'right')
    w.run({type:'use'});w.advance(480)
    assert.equal(row(w).state,'parked')
    assert.equal(v.roll,0)
  }finally{w.dispose()}
})

test('balance / a bad frame or lift cannot mutate the live chassis, avatar or event journal',()=>{
  const w=prepare()
  try{
    const save=w.save()
    for(const patch of [{phase:'skip'},{cause:-1},{quiet:999},{since:save.state.tick+1},{wheel:null}]){
      const bad=structuredClone(save)
      Object.assign(bad.state.vehicles.target.fall!,patch)
      assert.throws(()=>w.load(bad),/invalid-vehicle/)
      assert.deepEqual(w.save(),save)
    }
    w.run({type:'right',id:target})
    const grip=w.save()
    for(const patch of [{id:'driver'},{cause:0},{approach:0},{index:-1},{side:0},{roll:4},{path:[[1,2]]},{stand:[9,9,9]}]){
      const bad=structuredClone(grip)
      Object.assign(bad.state.actor.righting!,patch)
      assert.throws(()=>w.load(bad),/invalid-righting/)
      assert.deepEqual(w.save(),grip)
    }
  }finally{w.dispose()}
})
