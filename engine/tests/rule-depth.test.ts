// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {Rules} from '../src/kernel/rules'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'

await ready()
const pack:Pack={schema:1,id:'pool',map:'pool',title:'水槽',spawn:'dock',
  entities:[
    {id:'dock',name:'出发点',p:[0,.1,4],anchor:{target:[0,1.7,-4],travel:true}},
    {id:'platform',name:'平台',p:[0,-.1,5.25],body:{mode:'fixed',shape:'box',size:[10,.4,4]}},
    {id:'floor',name:'池底',p:[0,-3.15,0],body:{mode:'fixed',shape:'box',size:[36,.3,42]}},
    {id:'pool.water',name:'水',p:[0,0,0],water:{size:[28,32],depth:3}}],
  rules:[
    {id:'monitor.dip',on:{type:'dive.started',subject:'player',target:'pool.water',origin:'physics',
      where:{depth:{gte:1.5}}},delay:.8,do:[{op:'signal',type:'custom.dipped'}]},
    {id:'monitor.count',on:{type:'custom.dipped'},do:[{op:'increment',key:'dips',amount:1}]},
    {id:'monitor.wet',on:{type:'actor.footstep',where:{depth:{gte:.1}}},do:[{op:'increment',key:'steps',amount:1}]},
    {id:'monitor.rain',on:{type:'weather.changed'},do:[{op:'flag',key:'rain',value:true}]}]}
const def=compile([{data:pack,file:'pool.json'}],'pool')

test('rules / submerged checkpoint keeps physical metres and causal hops independent',()=>{
  const w=new World(def),again=new World(def)
  try{
    const kick=(vertical:number)=>({type:'move' as const,forward:0,right:0,vertical})
    w.advance(20);w.run({type:'move',forward:1,right:0});w.advance(220)
    w.run(kick(0));w.advance(220)
    assert(w.actor.water?.swimming&&!w.actor.water.submerged)
    const before=w.events.seq
    w.run(kick(-1));w.advance(56)
    const start=w.events.since(before,{type:'dive.started'}).events
    assert.equal(start.length,1)
    assert(!Number.isInteger(start[0].data?.depth))
    const checkpoint=w.save()
    again.load(JSON.parse(JSON.stringify(checkpoint)))
    assert.equal(w.state.timers.length,1)
    assert.equal(w.state.timers[0].depth,1)
    for(const world of [w,again]){
      world.advance(180)
      assert.equal(world.state.flags.dips,1)
      const change=world.events.since(checkpoint.seq,{type:'state.changed'}).events[0]
      assert.deepEqual(world.events.trace(change.id).path.map(e=>e.type),
        ['command.requested','dive.started','custom.dipped','state.changed'])
      assert.equal(change.data?.depth,2)
      assert.equal(world.events.since(checkpoint.seq,{type:'dive.started'}).events.length,0)
    }
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose();again.dispose()}
})

test('rules / even integer depths in metres cannot consume the feedback limit, delayed rule weather still can',()=>{
  const w=new World(def),rules=new Rules(def)
  try{
    const base={tick:1,id:1,subject:'player',origin:'physics' as const,type:'actor.footstep'}
    assert.equal(rules.schedule(w.state,[{...base,data:{depth:16}}]),null)
    assert.equal(w.state.timers[0].depth,1)
    assert.equal(rules.schedule(w.state,[{...base,origin:'rule',type:'custom.dipped',
      data:{rule:'monitor.dip',depth:16}}]),'monitor.count')
    assert.equal(rules.schedule(w.state,[{...base,type:'weather.changed',subject:'world',
      data:{depth:16,mode:'rain'}}]),'monitor.rain')
  }finally{w.dispose()}
})
