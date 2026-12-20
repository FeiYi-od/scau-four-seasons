// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {HZ} from '../src/kernel/protocol'
import {dist,wave} from '../src/kernel/math'
import {Presentation} from '../src/view/presentation'
await ready()
const room:Pack={id:'frequency',map:'frequency',spawn:'frequency.start',title:'运动校准',schema:1,entities:[
  {id:'frequency.floor',name:'练习场',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[100,.2,100]}},
  {id:'frequency.start',name:'起点',p:[0,0,0],anchor:{target:[0,1.61,-2],travel:true}},
  {id:'frequency.far',name:'外场',p:[30,0,-10],anchor:{target:[31,1.61,-10],travel:true}},
  {id:'frequency.ball',name:'球',p:[4,1.5,-1],body:{mode:'dynamic',shape:'ball',mass:.68,radius:.14}}
]}
const def=compile([{file:'frequency',data:room}],'frequency')
const rms=(a:number[])=>Math.sqrt(a.reduce((n,x)=>n+x*x,0)/a.length)
test('presentation / regional and high-refresh displays do not alternate between zero and double walking speed',()=>{
  for(const rate of [24,30,45,50,59.94,60,72,90,100,120,144,165,240]){
    const w=new World(def)
    try{
      const view=new Presentation(w)
      w.advance(13);w.run({type:'move',forward:1,right:0,orient:'travel'});w.advance(45)
      const speed=2.92,raw:number[]=[],after:number[]=[]
      let old=0,last=w.actor.p,shown=last
      for(let i=0;i<rate*1.8;i++){
        const time=i*HZ/rate,whole=Math.floor(time)
        for(;old<whole;old++){if(old===whole-1)view.remember(w.physics.mutable);w.step()}
        const sample=view.at(time-whole)
        if(i>3){
          raw.push(dist(last,w.actor.p)*rate-speed)
          after.push(dist(shown,sample.actor.p)*rate-speed)
        }
        shown=sample.actor.p;last=w.actor.p
      }
      if(rate>96||rate===60)assert.ok(rms(raw)>.8,rate+' Hz baseline')
      assert.ok(rms(after)<.009,rate+' Hz '+rms(after))
    }finally{w.dispose()}
  }
})
test('presentation / carry the same past tick into bodies and gait, cut across teleports and never write back',()=>{
  const w=new World(def)
  try{
    const view=new Presentation(w),key='frequency.ball'
    w.advance(8)
    w.run({type:'move',forward:.7,right:.7,orient:'travel'})
    w.advance(7)
    const from=w.actor.p,ball=w.position(key)
    view.remember(w.physics.mutable)
    w.step()
    const state=w.save(),next=w.position(key)
    assert.ok(dist(view.at(0).actor.p,from)<.0001)
    assert.ok(dist(view.position(key,next),ball)<.0001)
    const mid=view.at(.5)
    assert.ok(Math.abs(dist(mid.actor.p,from)-dist(mid.actor.p,w.actor.p))<.0001)
    assert.ok(Math.abs(dist(view.position(key,next),ball)*2-dist(next,ball))<.0001)
    assert.deepEqual(w.save(),state)
    view.remember(w.physics.mutable)
    w.run({type:'travel',id:'frequency.far'})
    assert.ok(w.actor.p[0]>29)
    assert.strictEqual(view.at(.16),w.state)
    w.load(state)
    assert.strictEqual(view.at(.87),w.state)
    assert.strictEqual(view.at(1),w.state)
  }finally{w.dispose()}
})
test('presentation / cyclic phases and angles take the short arc across the wrap',()=>{
  const w=new World(def)
  try{
    const view=new Presentation(w)
    w.advance(21)
    w.actor.facing!.yaw=Math.PI-.03
    w.actor.stride=.993
    view.remember(w.physics.mutable)
    w.step()
    w.actor.facing!.yaw=-Math.PI+.03
    w.actor.stride=.009
    const mid=view.at(.5)
    assert.ok(Math.abs(wave(mid.actor.facing!.yaw-Math.PI))<.001)
    assert.ok(Math.abs(mid.actor.stride!-.001)<1e-5)
    const q=view.rotation('frequency.ball',[0,0,0,-1])
    assert.ok(Math.abs(Math.hypot(...q)-1)<.0001)
    assert.ok(Math.abs(q[3])>.999)
  }finally{w.dispose()}
})
