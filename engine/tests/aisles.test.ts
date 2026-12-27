// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parts} from '../src/authoring/parts'
import {loadSources} from '../src/content/load'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {aisle} from '../src/systems/aisles'
import {forward,vadd,plane} from '../src/kernel/math'
await ready()

function room(extra:Entity[]=[]){
  const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
  const seat=(id:string,z:number,yaw:number):Entity=>({...box(id,[0,.23,z],[1.45,.46,.278]),yaw,
    seat:{slots:[{id:'centre',height:.46,depth:.278,at:[0,.23,0]}]}})
  const pack:Pack={schema:1,id:'lab',map:'lab',title:'窄过道',spawn:'lab.entry',entities:[
    box('lab.floor',[0,-.1,0],[12,.2,12]),{id:'lab.entry',name:'入口',p:[0,0,0],anchor:{target:[0,1.6,-3]}},
    seat('lab.front',-.52,Math.PI),seat('lab.back',.52,0),...extra]}
  return compile([{file:'room',data:pack}],'lab')
}

test('aisles / opposite seats follow gaze when close, no mandatory facing, normal sit and exit',()=>{
  const w=new World(room())
  try{
    w.advance(12)
    assert.equal(w.seatChoice()?.seat.host,'lab.front')
    w.run({type:'look',yaw:Math.PI,pitch:-.2})
    assert.equal(w.seatChoice()?.seat.host,'lab.back')
    assert(w.seatChoice('lab.front.centre'))
    const route=w.space.route({id:'lab.back.centre'})
    assert(route.reachable&&route.arrival&&plane(route.arrival,w.actor.p)<.03)
    w.run({type:'use'});w.advance(240)
    assert.equal(w.actor.seated?.slot,'lab.back.centre')
    w.run({type:'use'});w.advance(140)
    assert(!w.actor.seated&&w.actor.grounded&&w.physics.canStand(w.actor.p))
  }finally{w.dispose()}
})

test('aisles / third-party level paths cannot cross a wall, void or different floor',()=>{
  const a:Vec=[-2,0,-2],b:Vec=[2,0,-2]
  const sealed=room([{id:'lab.wall',name:'墙',p:[0,1.1,-2],body:{mode:'fixed',shape:'box',size:[.16,2.2,10]}}])
  // A 10 m wall offset towards -Z leaves a valid detour at the top.
  const open=aisle(sealed,undefined,a,b)
  assert(open&&open.some(p=>p[2]>3.29))
  const closed=room([{id:'lab.wall',name:'墙',p:[0,1.1,0],body:{mode:'fixed',shape:'box',size:[.16,2.2,14]}}])
  assert.equal(aisle(closed,undefined,a,b),undefined)
  assert.equal(aisle(sealed,undefined,a,[2,2.9,-2]),undefined)
  assert.equal(aisle(sealed,undefined,a,[7,0,3]),undefined)
  aisle(sealed,undefined,b,a)
  assert.deepEqual(aisle(sealed,undefined,a,b),open)
})

test('aisles / clearance is a preference and never closes the only usable door',()=>{
  const near=(gap:number)=>room([1,-1].map((side):Entity=>({
    id:side===1?'lab.north':'lab.south',name:'隔断',p:[2,1,side*(3+gap/4)],
    body:{mode:'fixed',shape:'box',size:[.4,2,6-gap/2]}
  })))
  for(const side of [1,-1]){
    const a:Vec=[2-1.1*side,0,-.09],b:Vec=[2+1.1*side,0,-.09]
    const line=aisle(near(.8),undefined,a,b)
    assert(line&&line.every(q=>Math.abs(q[2])<.2))
    assert.equal(aisle(near(.52),undefined,a,b),undefined)
  }
})

test('aisles / archive routes reach the dining floor without warming contacts, gaps retain their evidence',()=>{
  const sources=loadSources('campus'),w=new World(compile(sources,'campus'))
  try{
    const before=JSON.stringify([w.state,w.recording,[...w.physics.stream!.active.keys()]])
    const report=parts(w,sources,{schema:1,pack:'campus.fixtures',kind:'seat'})
    assert.equal(report.total,256)
    assert.equal(report.states.registered,244)
    assert.equal(report.slotCount,244)
    assert.equal(report.states.gap,12)
    assert.equal(report.reasons['fixture.support-in-aisle'],6)
    assert.equal(report.reasons['fixture.insufficient-margin'],2)
    assert.equal(report.reasons['fixture.opposing-bench'],4)
    const gaps=parts(w,sources,{schema:1,pack:'campus.fixtures',kind:'seat',state:'gap'})
    assert(gaps.items.every(row=>row.render?.pieces?.length&&row.obstacle&&row.host?.body&&!row.slots))
    for(const id of ['xy.picnic.p-11180_13910.a.left','xy.picnic.arc.corner.b.right']){
      const seat=w.seats.resolve(id)!,plan=w.space.route({id})
      assert(plan.reachable&&plan.arrival&&plan.via.includes('walk.campus.xy.terrace'))
      assert(Math.abs(plan.arrival[1]-7.16)<.03&&Math.abs(plan.arrival[1]-seat.p[1])<.03)
      assert(plane(plan.arrival,vadd(seat.p,forward(seat.yaw),.68))<.21)
    }
    assert.equal(JSON.stringify([w.state,w.recording,[...w.physics.stream!.active.keys()]]),before)
  }finally{w.dispose()}
})
