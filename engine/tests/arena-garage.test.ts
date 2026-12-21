// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {bays,garage,garageFleet,inGarage,parkedInBay,rampHeight} from '../src/adapters/arenaGarage'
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

function walk(w:World,x:number,z:number){
  for(let i=0;i<1700;i+=6){
    const dx=x-w.actor.p[0],dz=z-w.actor.p[2],d=Math.hypot(dx,dz)
    if(d<.32){
      w.request(move(0));w.advance(40)
      return
    }
    w.request({type:'look',yaw:Math.atan2(-dx,-dz),pitch:-.1})
    w.request(move(1,false,d>3));w.advance(6)
  }
  assert.fail('Blocked en route to '+[x,z]+' at '+w.actor.p)
}

test('garage / drive down, park, return on foot by the steps and enter the court without travel',()=>{
  const w=new World(campus),book=new Milestones(bindMilestones(campus.milestones),'campus')
  const id='fleet.so7'
  try{
    w.run({type:'travel',id:'arena.garage.entry'});w.advance(20)
    const jumps:string[]=[]
    w.events.subscribe(list=>{
      for(const e of list)if(e.type==='actor.travelled'||e.type==='actor.recovered')jumps.push(e.type)
      book.observe(w,list)
    })
    w.request({type:'summon',id});w.advance(10)
    w.request({type:'ride',id});w.advance(300)
    assert.equal(w.actor.riding,id)
    w.request(move(1))
    for(let i=0;i<900&&w.position(id)[2]<565;i++)w.step()
    w.request(move(0,true));w.advance(230)
    assert.equal(w.state.vehicles[id].speed,0)
    assert.equal(parkedInBay(w.position(id),w.state.vehicles[id].yaw,false)?.code,'D57')
    assert.deepEqual(book.earned.map(r=>r.id),['arena.garage'])
    w.request(move(0));w.advance(4)
    w.request({type:'dismount'});w.advance(300)
    assert.ok(inGarage(w.actor.p))
    assert.ok(book.stamp('arena.parking').at)
    const save=w.save()
    w.load(save)
    assert.ok(inGarage(w.actor.p))
    for(const [x,z] of [[169,565.4],[167.5,523.9],[159.6,523.8],[159.6,494],[146.5,494],[146.5,541]])walk(w,x,z)
    assert.deepEqual(jumps,[])
    assert.ok(!inGarage(w.actor.p))
    assert.ok(w.inside('zone.court'))
    assert.deepEqual(book.earned.map(r=>r.id),['arena.garage','arena.parking','arena.walk'])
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
