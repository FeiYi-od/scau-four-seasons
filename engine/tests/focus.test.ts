// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {look,dist} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'
import {coachTree} from '../scripts/qa/coach-tree'

await ready()
const def=compile(loadSources('campus'),'campus')
const stock=JSON.parse(readFileSync('content/vehicles/stock.json','utf8')).units as {id:string;p:Vec;entry:Vec;approach:Vec}[]
const bay=stock.find(u=>u.id==='fleet.stock.158')!,next='fleet.stock.159'
const heading=look(bay.entry,bay.approach)
test('focus / a visible front door cannot hide a rear coach collision at the archway',()=>{
  const w=new World(def,true)
  try{coachTree(w)}finally{w.dispose()}
})

function approach(){
  const w=new World(def,true)
  // Let the unrelated dynamic props reach rest before replaying a checkpoint.
  w.advance(210)
  w.run({type:'debug.pose',p:[...bay.approach],yaw:heading,pitch:-.12},'debug')
  w.advance(9)
  // Walking along the aisle, without navigation, actually points at 159.
  assert.equal(w.focus()?.id,next)
  const before=w.actor.yaw,p=[...w.actor.p] as Vec
  const batch=w.run({type:'mark',id:bay.id},'player')
  assert(batch.some(e=>e.type==='navigation.arrived'&&e.target===bay.id))
  assert.equal(w.actor.destination,null)
  assert.equal(w.actor.arrivalAim?.id,bay.id)
  assert.equal(w.actor.yaw,before)
  assert(dist(p,w.actor.p)<.01)
  assert.equal(w.focus()?.id,bay.id)
  return w
}

test('focus / arrival survives a checkpoint and replay without retargeting the camera or editing contacts',()=>{
  const w=approach()
  try{
    const save=w.save(),seq=w.events.seq,loads=w.physics.stream!.loads
    for(let i=0;i<20;i++){
      assert.equal(w.focus()?.id,bay.id)
      assert.equal(typeof w.boarding(bay.id),'object')
      w.describeActor()
    }
    assert.equal(w.events.seq,seq)
    assert.equal(w.physics.stream!.loads,loads)
    assert.deepEqual(w.save(),save)
    for(const patch of [{id:'fleet.missing'},{id:def.spawn},{tick:save.state.tick+1},{tick:-1},{p:[0,0]},{p:[0,0,0]},{yaw:NaN},{pitch:1}]){
      const invalid=structuredClone(save)
      Object.assign(invalid.state.actor.arrivalAim!,patch)
      assert.throws(()=>w.load(invalid),/invalid-arrival-aim/)
      assert.deepEqual(w.save(),save)
    }
    const older=structuredClone(save)
    delete older.state.actor.arrivalAim
    w.load(older)
    assert.equal(w.focus()?.id,next)
    w.load(save)
    assert.equal(w.focus()?.id,bay.id)
    w.run({type:'use'},'player')
    assert.equal(w.actor.transition?.host,bay.id)
    assert.equal(w.actor.arrivalAim,undefined)
    w.advance(310)
    assert.equal(w.actor.riding,bay.id)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('focus / only a short final step is assisted, manual aim and explicit Agent ids win',()=>{
  const w=approach()
  try{
    const base=w.save(),reset=()=>w.load(base)
    w.run({type:'look',yaw:look(w.actor.p,w.position(next)),pitch:-.12})
    assert.equal(w.focus()?.id,next)
    w.run({type:'use'},'player')
    assert.equal(w.actor.transition?.host,next)
    reset()
    // Turning away and back within a single low-rate input batch cannot
    // resurrect the arrival preference.
    w.request({type:'look',yaw:heading+.61,pitch:-.12})
    w.request({type:'look',yaw:heading,pitch:-.12})
    w.run({type:'use'})
    assert.equal(w.actor.transition?.host,next)
    reset()
    w.run({type:'ride',id:next},'agent')
    assert.equal(w.actor.transition?.host,next)
    reset()
    w.run({type:'mark',id:next})
    assert.notEqual(w.actor.arrivalAim?.id,bay.id)
    assert.equal(w.focus()?.id,next)
    reset()
    w.run({type:'unmark'})
    assert.equal(w.actor.arrivalAim,undefined)
    reset()
    w.run({type:'look',yaw:heading,pitch:-.49})
    assert.equal(w.actor.arrivalAim,undefined)
    reset()
    w.advance(3*HZ)
    assert.equal(w.actor.arrivalAim,undefined)
    assert.equal(w.focus()?.id,next)
    reset()
    w.run({type:'move',forward:-1,right:0})
    w.advance(68)
    assert(dist(w.actor.p,base.state.actor.p)>.93)
    assert.equal(w.actor.arrivalAim,undefined)
  }finally{w.dispose()}
})

test('focus / same-frame mark and Use respect the latest bay without an early or duplicate arrival',()=>{
  const w=new World(def,true)
  try{
    for(const no of [158,218,226]){
      const target=stock.find(u=>u.id==='fleet.stock.'+no)!,other='fleet.stock.'+(no+1)
      w.run({type:'debug.pose',p:[...target.approach],yaw:look(target.entry,target.approach),pitch:-.12},'debug')
      w.advance(9)
      assert.equal(w.focus()?.id,other)
      const before=w.save()
      for(const action of ['use','aim','unmark','literal']){
        w.load(before)
        w.request({type:'mark',id:other})
        w.request({type:'mark',id:target.id})
        if(action==='aim')w.request({type:'look',yaw:look(w.actor.p,w.position(other)),pitch:-.12})
        if(action==='unmark')w.request({type:'unmark'})
        const events=w.run(action==='literal'?{type:'ride',id:other}:{type:'use'})
        assert.equal(w.actor.transition?.host,action==='use'?target.id:other)
        const arrived=events.filter(e=>e.type==='navigation.arrived')
        assert.equal(arrived.length,action==='unmark'?0:1)
        if(arrived.length){
          assert.equal(arrived[0].target,target.id)
          assert(arrived[0].id>events.find(e=>e.type==='transfer.started')!.id)
        }
      }
      w.load(before)
    }
  }finally{w.dispose()}
})

const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
const floor=box('test.floor',[0,-.1,0],[14,.2,14])
const id='test.bike'
function room(extra:Entity[]=[],ground:Entity[]=[floor]){
  const bike=structuredClone(def.entities.find(e=>e.id==='fleet.blue')!)
  delete bike.view
  bike.id=id;bike.yaw=0;bike.p=[...bike.ride!.offset]
  bike.ride!.parking=['test.bay'];bike.ride!.noRide=[]
  const pack:Pack={schema:1,id:'test',map:'test',spawn:'test.start',title:'车间',entities:[
    {id:'test.start',name:'入口',p:[-1.5,0,0],anchor:{target:[0,1.61,0]}},
    {id:'test.bay',name:'车位',p:[0,0,0],anchor:{target:[0,1.61,-1]}},
    ...ground,...extra,bike]}
  const w=new World(compile([{data:pack,file:'test.json'}],'test'),true)
  w.advance(10)
  return w
}
const denial=(w:World,reason:string)=>{
  assert.equal(w.focus(),undefined)
  assert.equal(w.boarding(id),reason)
  assert.equal(w.run({type:'ride',id}).find(e=>e.type==='command.rejected')?.data?.reason,reason)
  assert(!w.actor.transition)
}

test('focus / full-height sweeps respect narrow walls, low roofs, occlusion and missing ground',()=>{
  const cases:[World,string][]=[
    [room([box('test.rail',[-.75,1,0],[.03,2,4])]),'not-in-reach'],
    [room([box('test.roof',[-.68,1.73,0],[.3,.15,5])]),'boarding-blocked'],
    [room([],[box('test.walk',[-2.8,-.1,0],[3.2,.2,5]),box('test.pad',[1.69,-.1,0],[5.2,.2,5])]),'boarding-blocked']
  ]
  for(const [w,reason] of cases)try{denial(w,reason)}finally{w.dispose()}
  // The conservative envelope grazes the lintel, but the exact path is
  // legal. A failed proof must fall back to sampling rather than reject it.
  const w=room([box('test.trim',[-1.19,1.8,0],[.13,.04,2])])
  try{
    const plan=w.boarding(id)
    assert(typeof plan==='object',String(plan))
    assert(!w.physics.clearStandingSegment(plan.walk,plan.via,['player',id]))
    assert.equal(w.focus()?.id,id)
    w.run({type:'use'})
    assert.equal(w.actor.transition?.host,id)
  }finally{w.dispose()}
})

test('focus / a partly opened gate invalidates an idle hint, then closing it removes the hint',()=>{
  const gate:Entity={id:'test.gate',name:'门',p:[-.7,1.72,0],
    body:{mode:'kinematic',shape:'box',size:[.2,.2,1]},slide:{gate:'test.detector',travel:[0,0,2.6],seconds:1}}
  const w=room([gate,{id:'test.detector',name:'入口',p:[4,1,0],zone:{size:[1,2,1]}}])
  try{
    denial(w,'boarding-blocked')
    w.run({type:'debug.gate',id:gate.id,mode:'open'},'debug')
    w.advance(45)
    const fraction=w.state.gates[gate.id].fraction
    assert(fraction>.3&&fraction<.7)
    assert.equal(w.focus()?.id,id)
    w.run({type:'debug.gate',id:gate.id,mode:'closed'},'debug')
    w.advance(50)
    denial(w,'boarding-blocked')
  }finally{w.dispose()}
})

test('focus / facing a loose ball or a seat still offers that interaction beside a machine',()=>{
  const ball:Entity={id:'test.ball',name:'球',p:[-1.5,.122,-.74],body:{mode:'dynamic',shape:'ball',radius:.122,mass:.61},grip:{reach:.5}}
  const seat:Entity={...box('test.seat',[-1.5,.23,-1.14],[1.6,.46,.4]),yaw:Math.PI,seat:{slots:[{id:'a',at:[0,.23,0],height:.46,depth:.4}]}}
  for(const e of [ball,seat]){
    const w=room([e])
    try{
      w.run({type:'look',yaw:0,pitch:-.6})
      if(e.grip)assert.equal(w.focus()?.id,e.id)
      else assert(w.chooseSeat(w.focus(),w.seatChoice()?.seat))
      w.run({type:'use'},'player')
      assert.equal(w.actor.held??w.actor.transition?.host,e.id)
    }finally{w.dispose()}
  }
})
