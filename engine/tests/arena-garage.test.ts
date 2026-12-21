// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {bays,garage,garageFleet,inGarage,parkedInBay,rampHeight} from '../src/adapters/arenaGarage'
import {driver} from '../scripts/qa/path-driver'
import {bindMilestones} from '../src/adapters/campusMilestones'
import {Milestones} from '../src/systems/milestones'

await ready()
const campus=compile(loadSources('campus'),'campus')
const move=(forward:number,brake=false,sprint=false)=>({type:'move',forward,right:0,sprint,brake} as const)

test('garage / the plan, parking marks and shared vehicles agree at both elevations',()=>{
  assert.equal(bays.filter(b=>!b.cycle).length,235)
  assert.equal(bays.filter(b=>b.cycle).length,128)
  assert.equal(new Set(bays.map(b=>b.code)).size,bays.length)
  assert.equal(rampHeight(garage.entry),garage.top)
  assert.equal(rampHeight(garage.end),garage.level)
  for(const {x,z,code,cycle} of bays){
    assert.ok(inGarage([x,garage.level,z]))
    assert.equal(parkedInBay([x,garage.level,z],0,cycle)?.code,code)
    assert.equal(parkedInBay([x,garage.top,z],0,cycle),undefined)
    assert.equal(parkedInBay([x,garage.level,z],Math.PI/2,cycle),undefined)
  }
  for(const {p,cycle,id,yaw} of garageFleet())
    assert.equal(parkedInBay(p,yaw,cycle)?.code.toLowerCase(),id.split('.').at(-1))
})

test('garage / drive down, park, return on foot by the steps and enter the court without travel',()=>{
  const w=new World(campus),book=new Milestones(bindMilestones(campus.milestones),'campus')
  const id='fleet.so7'
  try{
    w.run({type:'travel',id:'arena.garage.entry'});w.advance(20)
    const jumps:string[]=[]
    w.events.subscribe(list=>{
      for(const e of list)if(e.type==='actor.travelled'||e.type==='actor.recovered'||e.type==='vehicle.impact'||
        e.type==='actor.blocked')jumps.push(e.type+' '+e.target)
      book.observe(w,list)
    })
    w.request({type:'summon',id});w.advance(10)
    w.request({type:'ride',id});w.advance(300)
    assert.equal(w.actor.riding,id)
    // At parking speed, stop using the brakes, never the south wall.
    w.request(move(.21))
    for(let i=0;i<2450&&w.position(id)[2]<572;i++)w.step()
    w.request(move(0,true));w.advance(230)
    assert.equal(w.state.vehicles[id].speed,0)
    assert.equal(parkedInBay(w.position(id),w.state.vehicles[id].yaw,false)?.code,'D57')
    assert.deepEqual(book.earned.map(r=>r.id),['arena.garage'])
    w.request(move(0));w.advance(4)
    const driving=w.save()
    const out=w.space.route({id:'arena.garage.entry'},'ride')
    assert.ok(out.reachable&&!out.parking)
    assert.ok(out.points.some(([x,y,z])=>x===garage.x&&z>garage.entry&&z<garage.end&&y<garage.top))
    assert.ok(!out.points.some(([x])=>x===garage.stair))
    w.request({type:'dismount'});w.advance(300)
    assert.ok(inGarage(w.actor.p))
    assert.ok(book.stamp('arena.parking').at)
    const save=w.save()
    w.load(save)
    assert.ok(inGarage(w.actor.p))
    const court=w.space.route({id:'zone.court'},'walk')
    assert.ok(court.reachable&&!court.approach&&court.points.some(([x])=>x===garage.stair))
    driver(w,id,(cmd,n)=>{w.request(cmd,'player');w.advance(n)}).walk(court.points)
    assert.deepEqual(jumps,[])
    assert.ok(!inGarage(w.actor.p))
    assert.ok(w.inside('zone.court'))
    assert.deepEqual(book.earned.map(r=>r.id),['arena.garage','arena.parking','arena.walk'])
    w.load(driving)
    w.request(move(-1))
    for(let i=0;i<2600&&w.position(id)[2]>489;i++)w.step()
    w.request(move(0,true));w.advance(140)
    assert.equal(w.state.vehicles[id].speed,0)
    assert.ok(w.position(id)[2]<garage.entry&&w.actor.p[1]>=garage.top)
    assert.deepEqual(jumps,[])
  }finally{w.dispose()}
})

test('garage / all 14 parked units can be found from the north door and E068 has a walkable exit',()=>{
  const w=new World(campus)
  try{
    const north='arena.point.north'
    w.run({type:'travel',id:north});w.advance(24)
    const fleet=garageFleet()
    assert.equal(fleet.length,14)
    for(const {id} of fleet){
      const r=w.space.route({id},'walk')
      assert.ok(r.reachable&&!r.approach&&r.boarding?.id===id,id)
      assert.ok(r.points.some(([x])=>x===garage.stair),id)
    }
    const id='fleet.garage.e068',route=w.space.route({id},'walk')
    const go=driver(w,id,(cmd,n)=>{w.request(cmd,'agent');w.advance(n)})
    go.walk(route.points)
    w.run({type:'look',yaw:route.boarding!.yaw,pitch:-.28});w.advance(10)
    assert.notEqual(typeof w.boarding(id),'string')
    const back=w.space.route({id:north},'walk')
    assert.ok(back.reachable&&!back.approach)
    go.walk(back.points)
    assert.ok(!inGarage(w.actor.p))
  }finally{w.dispose()}
})

test('garage / a shared parked car is usable but a stationary dismount earns nothing',()=>{
  const w=new World(campus),book=new Milestones(bindMilestones(campus.milestones),'campus')
  const {id,access,yaw}=garageFleet().find(b=>b.id==='fleet.garage.d54')!
  try{
    w.events.subscribe(list=>book.observe(w,list))
    w.run({type:'visit',p:access.stand,yaw,pitch:-.08});w.advance(20)
    assert.ok(inGarage(w.actor.p))
    w.request({type:'ride',id});w.advance(300)
    assert.equal(w.actor.riding,id)
    w.request({type:'dismount'});w.advance(300)
    assert.ok(!w.actor.riding)
    assert.ok(inGarage(w.actor.p))
    assert.equal(parkedInBay(w.position(id),w.state.vehicles[id].yaw,false)?.code,'D54')
    assert.equal(book.earned.length,0)
  }finally{w.dispose()}
})
