// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {ball,box,lab} from '../scripts/qa/loose'
import type {Vec} from '../src/content/schema'
import {dist} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {DT,G} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'

await ready()
function pellet(id:string,at:Vec,foam:boolean){
  const e=ball(id,at,.0235)
  e.body!.mass=.021;e.body!.restitution=.735
  if(foam)e.tags=['softRound']
  return e
}

test('soft rounds / unobstructed flight at campus coordinates preserves CCD and avoids accumulating small solver increments',()=>{
  function flight(foam:boolean){
    const e=pellet('round',[825,20,-287],foam),v:Vec=[8.186,1.692,-11.61]
    const w=new World(lab([e],undefined,false)),p=w.physics
    try{
      p.warp(e.id,e.p,undefined,v)
      let steps=0,error=0
      for(let i=1;i<=60;i++){
        p.step(()=>assert.fail('empty flight path'))
        steps+=p.contactSteps
        const t=DT*i,damping=p.object(e.id).linearDamping(),u=(1-Math.exp(-damping*t))/damping
        const expected=e.p.map((x,j)=>x+u*v[j]+(j===1?G/damping*(u-t):0)) as Vec
        error=Math.max(error,dist(p.p(e.id),expected))
      }
      assert(p.object(e.id).isCcdEnabled())
      return {steps,error,pose:p.pose(e.id)}
    }finally{w.dispose()}
  }
  const wholeWorld=flight(false),sample=flight(true)
  assert(sample.steps<wholeWorld.steps/4)
  assert(sample.error<.01)
  assert.deepEqual(flight(true),sample)
})

type Crossing='wall'|'runner'|'sliding'|'incoming'
function crossing(kind:Crossing,x:number,speed:number,foam:boolean){
  const e=pellet('round',[x,1.18,-287],foam)
  const tick=12,z=e.p[2]-speed*(tick+.47)*DT
  const panel=box('panel',[x+(kind==='sliding'?.16:0),1.18,z],kind==='sliding'?[.03,1,.025]:[8,1,.006])
  if(kind==='sliding')panel.body!.mode='kinematic'
  const other=pellet('incoming',[x,1.18,2*z-e.p[2]],foam)
  const targets=kind==='incoming'?[other]:kind==='runner'?[]:[panel]
  const w=new World(lab([e,...targets],kind==='runner'?[x+.375,.01,z]:[10,.01,10],false)),p=w.physics
  try{
    p.warp(e.id,e.p,undefined,[0,0,-speed])
    if(kind==='incoming')p.warp(other.id,other.p,undefined,[0,0,speed])
    for(let i=0;i<=tick+2;i++){
      if(i===tick&&kind==='runner')p.follow([x+.115,.01,z])
      if(i===tick&&kind==='sliding')p.object(panel.id).setNextKinematicTranslation({x:x-.14,y:1.18,z})
      let target=''
      p.step((a,b)=>{
        if(a===e.id||b===e.id)target=a===e.id?b:a
      })
      if(kind==='wall')assert(p.p(e.id)[2]>z,'passed the 6 mm wall')
      if(target){
        if(kind==='wall')assert(p.velocity(e.id)[2]>0,'failed to rebound')
        return {target,at:i,steps:p.contactSteps}
      }
    }
    assert.fail('missed '+JSON.stringify({kind,x,speed,foam}))
  }finally{w.dispose()}
}
for(const kind of ['wall','runner','sliding','incoming'] as const)
  test('soft rounds / match full refinement at first contact with '+kind,()=>{
    for(const x of [0,825])for(const speed of [10.8,16,24,36]){
      const contact=crossing(kind,x,speed,true)
      assert.equal(contact.at,12)
      assert.equal(contact.target,kind==='runner'?'player':kind==='incoming'?'incoming':'panel')
      assert.deepEqual(contact,crossing(kind,x,speed,false))
    }
  })

// A clear swept volume must not schedule another broadphase time-of-impact
// pass for every pellet. Contacts keep CCD during the solve, not merely
// before and after a tick. Observe the real native body flags in world.step.
test('soft rounds / many clear flights skip duplicate TOI, an approaching wall keeps CCD',t=>{
  const y=1.8,z=-287
  const rounds=Array.from({length:16},(_,i)=>pellet('round.'+(i+1),[825+i*.37,y,z],true))
  const panel=box('panel',[825,y,z-.135],[.47,1,.006])
  const w=new World(lab([...rounds,panel],[811,.01,z],false)),p=w.physics
  t.after(()=>w.dispose())
  for(const r of rounds)p.warp(r.id,r.p,undefined,[0,0,-15])
  const bodies=rounds.map(e=>p.object(e.id)),solve=p.world.step.bind(p.world)
  let samples=0
  p.world.step=(...args)=>{
    samples++
    assert(bodies[0].isCcdEnabled())
    assert(bodies.slice(1).every(b=>!b.isCcdEnabled()&&b.isEnabled()))
    solve(...args)
  }
  p.step(()=>{})
  assert(samples>1)
  assert(p.velocity(rounds[0].id)[2]>0,'real panel reflects a fast shot')
  assert(bodies.every(b=>b.isCcdEnabled()))
  assert(bodies.slice(1).every(b=>b.linvel().z<-14&&b.translation().z<z-.15))
})

test('soft rounds / temporary flight flags are restored even after an interrupted solve',t=>{
  const e=pellet('round',[825,20,-287],true)
  const w=new World(lab([e],undefined,false)),p=w.physics
  t.after(()=>w.dispose())
  const body=p.object(e.id)
  p.warp(e.id,e.p,undefined,[0,0,-15])
  p.world.step=()=>{
    assert(!body.isCcdEnabled())
    throw Error('stop the solve')
  }
  assert.throws(()=>p.step(()=>{}),/stop the solve/)
  assert(body.isCcdEnabled())
  assert(Math.abs(p.world.timestep-DT)<1e-8)
})

test('soft rounds / a distant shuttle costs no extra solver steps, but a crossing chassis keeps CCD',()=>{
  const flight=(near:boolean)=>{
    const e=pellet('round',[825,1.18,-287],true)
    const panel=box('coach',[near?825:75,1.18,-287.94],[.65,1.2,1.6])
    panel.body!.mode='kinematic'
    panel.ride={frontHub:[0,.2,-.5],rearHub:[0,.2,.5],steeringPivot:[0,.46,-.35],steeringAxis:[0,1,0],
      offset:[0,.62,0],seat:[0,.72,.21],grip:[.22,1,-.18],foot:[.08,.23,-.08],
      wheelRadius:.2,wheelbase:1,maxSpeed:8,summon:true,parking:[]}
    const w=new World(lab([e,panel],undefined,false)),p=w.physics
    try{
      p.warp(e.id,e.p,undefined,[0,0,-18])
      const bus=p.object(panel.id)
      p.watchChassis(panel.id)
      bus.setNextKinematicTranslation({x:panel.p[0]+.015,y:panel.p[1],z:panel.p[2]+.03})
      bus.setNextKinematicRotation({x:0,y:.04,z:0,w:Math.sqrt(1-.04**2)})
      const flags:boolean[]=[],solve=p.world.step.bind(p.world)
      p.world.step=(...args)=>{flags.push(p.object(e.id).isCcdEnabled());solve(...args)}
      p.step(()=>{})
      assert.ok(p.object(e.id).isCcdEnabled())
      return {steps:p.contactSteps,v:p.velocity(e.id)[2],flags}
    }finally{w.dispose()}
  }
  const clear=flight(false),bus=flight(true)
  assert.deepEqual(clear.flags,[false])
  assert.equal(clear.steps,1)
  assert.ok(clear.v<-17.9)
  assert.ok(bus.steps>1&&bus.flags.every(Boolean))
  assert.ok(bus.v>0,'round did not bounce off the moving panel')
})
