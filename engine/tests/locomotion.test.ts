// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Playback} from '../src/kernel/replay'
import {checkCommand,HZ,type Cmd} from '../src/kernel/protocol'
import {dist,wave} from '../src/kernel/math'
import {actorSample,releaseInputs} from '../src/systems/actor'
import {validFacing} from '../src/systems/facing'
import {UpperMotion} from '../src/view/avatar/upper'

await ready()
const pack:Pack={schema:1,id:'motion',map:'motion',spawn:'motion.start',title:'步态测量',entities:[
  {id:'motion.floor',name:'练习场',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[72,.2,72]}},
  {id:'motion.start',name:'起点',p:[0,0,0],anchor:{target:[0,1.6,-1]}}
]}
const floor=compile([{file:'motion',data:pack}],'motion')
const free=(forward=0,right=0,sprint=false):Cmd=>({type:'move',forward,right,sprint,orient:'travel'})
const view=(forward=0,right=0,sprint=false):Cmd=>({type:'move',forward,right,sprint})
function step(w:World,n=1){
  for(let i=0;i<n;i++){
    const prior=w.actor.facing?.yaw??w.actor.yaw
    w.step()
    const f=w.actor.facing!
    assert.ok(validFacing(f))
    assert.ok(Math.abs(wave(prior-f.yaw))<.086)
  }
}
function near(a:number,b:number,tol=.004){
  assert.ok(Math.abs(wave(a-b))<tol,[a,b,tol].join(' '))
}
test('travel / 8 headings with turn anticipation, stationary bearing and legacy camera-relative displacement',()=>{
  for(const [f,x] of [[0,1],[0,-1],[-1,0],[1,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const a=new World(floor),b=new World(floor)
    try{
      a.advance(18);b.advance(18)
      const start=a.actor.yaw
      a.request(free(f,x));b.request(view(f,x))
      step(a,6);step(b,6)
      const intent=actorSample(a.state)
      if(!f){
        assert.ok(-x*intent.looking>1)
        assert.ok(Math.abs(wave(start-intent.bodyYaw))<.19)
      }
      if(f===-1&&!x)near(intent.bodyYaw,start)
      step(a,100);step(b,100)
      const heading=wave(start+Math.atan2(-x,f))
      near(a.actor.facing!.yaw,heading)
      near(b.actor.facing!.yaw,start)
      near(a.actor.yaw,start)
      assert.ok(dist(a.actor.p,b.actor.p)<.0001)
      const sample=actorSample(a.state)
      assert.ok(sample.speed>2.86&&Math.abs(sample.strafe)<.01)
      for(const cmd of releaseInputs(a.state))a.request(cmd)
      b.request(view());step(a,120);step(b,120)
      near(a.actor.facing!.yaw,heading)
      assert.ok(dist(a.actor.p,b.actor.p)<.0001)
      a.run({type:'look',yaw:start+.27,pitch:0});step(a,19)
      near(a.actor.facing!.yaw,heading)
      near(actorSample(a.state).looking,.27)
    }finally{a.dispose();b.dispose()}
  }
})
test('travel / matching requested speeds start, turn and stop together with free hands or a carried load',()=>{
  const data:Pack={...pack,entities:[...pack.entities,
    {id:'motion.ball',name:'软球',p:[0,.123,-.85],body:{mode:'dynamic',shape:'ball',radius:.12,mass:.4},grip:{reach:.68}}]}
  const a=new World(floor),b=new World(compile([{file:'motion',data}],'motion'))
  try{
    b.advance(36);b.run({type:'grab',id:'motion.ball'});b.advance(100)
    a.advance(b.state.tick)
    assert.equal(b.actor.held,'motion.ball')
    // Carrying caps the requested speed at 84%. Match it on the empty
    // stick and compare complete trajectories, including the first step.
    for(const [f,x] of [[.6,.45],[.3,-.8],[0,0],[-.5,.2],[0,0]]){
      a.request(free(f*.84,x*.84));b.request(view(f,x))
      for(let i=0;i<28;i++){
        a.step();b.step()
        assert.ok(dist(a.actor.p,b.actor.p)<.0001)
        assert.ok(dist(a.actor.v,b.actor.v)<.0001)
      }
    }
  }finally{a.dispose();b.dispose()}
})

test('travel / a short retreat stays square, a 180 degree turn at the wrap survives saves and replay',()=>{
  const a=new World(floor),b=new World(floor),c=new World(floor)
  try{
    a.advance(25);a.request(free(-1));step(a,7)
    a.request(free());step(a,51)
    assert.ok(a.actor.p[2]>.07)
    near(a.actor.facing!.yaw,0,.023)
    a.request(free(-1));step(a,28)
    const save=a.save()
    assert.ok(save.state.actor.facing!.course!.age===28)
    assert.ok(Math.abs(save.state.actor.facing!.rate)>5)
    b.load(save)
    for(const world of [a,b]){
      step(world,55)
      near(world.actor.facing!.yaw,Math.PI)
      world.request(free(0,-1,true));step(world,37)
      world.request(free(0,1,true));step(world,18)
      world.request(free());step(world,60)
    }
    const track=new Playback(c,a.recording)
    while(track.remaining)track.advance(Math.min(track.remaining,13))
    for(const world of [b,c]){
      near(world.actor.facing!.yaw,a.actor.facing!.yaw)
      assert.ok(dist(world.actor.p,a.actor.p)<.001)
    }
    for(const age of [-1,1.2,HZ+1]){
      const bad=structuredClone(save)
      bad.state.actor.facing!.course!.age=age
      assert.throws(()=>b.load(bad),/invalid-facing/)
    }
    const bad=structuredClone(save)
    Object.assign(bad.state.actor.motion,{orient:'teleport'})
    assert.throws(()=>b.load(bad),/invalid-actor/)
    assert.ok(checkCommand({...free(),orient:'strafeLeft'}))
  }finally{a.dispose();b.dispose();c.dispose()}
})
test('travel / no yaw recoil when releasing at full turn, changing camera or alternating across the seam',()=>{
  const a=new World(floor)
  try{
    a.advance(22);a.request(free(0,1,true))
    for(let t=0;t<160;t++){
      if(t===14)a.request(free())
      if(t===59)a.request(free(-1,0,true))
      if(t>87&&t%9===0)a.request(free(0,t%18===0?1:-1,true))
      const p=a.actor.facing!.rate
      step(a)
      assert.ok(Math.abs(a.actor.facing!.rate-p)<=52/HZ+.00001)
      if(t===57)assert.ok(Math.abs(a.actor.facing!.rate)<.005)
    }
    a.request(view(-1));step(a,140)
    assert.equal(a.actor.facing!.course,undefined)
    near(a.actor.facing!.yaw,a.actor.yaw)
    assert.ok(actorSample(a.state).speed<-2.8)
  }finally{a.dispose()}
})
test('arms / separate retreat, advance and sidestep at the same speed without a one-frame wrist reversal',()=>{
  const g={phase:.04,walk:1,run:.18,vz:-1,vx:0,turn:0,push:0,shift:.15,hipYaw:0}
  const arm=new UpperMotion()
  arm.advance(g,1/HZ,true,true)
  const before=arm.swing
  arm.advance({...g,vz:1},1/HZ,true,false)
  assert.ok(arm.swing>0&&arm.swing<before)
  for(let t=0;t<HZ;t++)arm.advance({...g,vz:1},1/HZ,true,false)
  assert.ok(arm.swing<0&&Math.abs(arm.swing)<before*.7&&arm.lean<0)
  for(let t=0;t<HZ;t++)arm.advance({...g,vz:0,vx:1},1/HZ,true,false)
  assert.ok(Math.abs(arm.swing)<.08&&Math.abs(arm.roll)<.045&&arm.spread<.04)
  arm.advance(g,1/HZ,false,false)
  assert.equal(arm.swing,0)
})
