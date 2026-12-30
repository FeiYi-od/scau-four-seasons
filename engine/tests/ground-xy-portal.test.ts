// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {settleEntranceGrass} from '../src/content/xiyuanPortal'
import {look,plane} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Rays,type Observation} from '../scripts/qa/support-pages'
import {Section} from '../scripts/qa/support-section'

const def=compile(loadSources('campus'),'campus')
const door='campus.xy.stairdoor'
await ready()

test('Xiyuan / only a save on the retired transfer mark follows the new entrance',()=>{
  const w=new World(def,true),copy=new World(def,true)
  const from='2a3de9de61b2b36ef992ba6a3b558e9588110d349c4d8cfe07c77c63409d8903'
  const p:Vec=[-1112.310791015625,2.397338743209839,-453.1434020996094]
  const old={p,yaw:look(p,[-1115.7495,3.707,-456.6591]),pitch:.08}
  try{
    w.run({type:'travel',id:door})
    w.advance(54)
    const save=w.save()
    save.version=save.compatibility=from
    Object.assign(save.state.actor,structuredClone(old))
    save.state.lastSafe=structuredClone(old)
    save.state.actor.returnPoint=structuredClone(old)
    const input=structuredClone(save)
    assert.equal(copy.resume(save),'upgrade')
    assert.deepEqual(save,input)
    for(const pose of [copy.actor,copy.actor.returnPoint!,copy.state.lastSafe]){
      assert(plane(pose.p,w.actor.p)<.001)
      assert(Math.abs(pose.p[1]-w.actor.p[1])<.035)
      assert(Math.abs(pose.yaw-w.actor.yaw)<.001)
    }
    copy.request({type:'move',forward:1,right:0,sprint:false,orient:'travel'})
    copy.advance(145)
    assert(plane(copy.actor.p,w.actor.p)>2.8)
    save.state.actor.yaw=-1.13
    assert.equal(copy.resume(save),'upgrade')
    assert.equal(copy.actor.yaw,-1.13)
    const adjacent=w.save()
    adjacent.version=adjacent.compatibility=from
    adjacent.state.actor.returnPoint={...old,p:[p[0]+.21,p[1],p[2]]}
    assert.equal(copy.resume(adjacent),'upgrade')
    assert(plane(copy.actor.returnPoint!.p,old.p)<.25)
    assert(plane(copy.actor.p,w.actor.p)<.001)
  }finally{w.dispose();copy.dispose()}
})

test('Xiyuan / the arrival camera leads through the entrance before the landing obstruction',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:door})
    w.advance(54)
    const start=w.actor.p
    assert.ok(w.actor.grounded)
    const samples:Observation[]=[]
    w.request({type:'move',forward:1,right:0,sprint:false,orient:'travel'})
    for(let i=0;i<393;i++){
      const events=w.step()
      assert(!events.some(e=>/^(actor\.(recovered|travelled|landed)|command\.rejected)$/.test(e.type)))
      if(!(i%3))samples.push({tick:w.state.tick,part:'feet',p:[...w.actor.p],faces:[]})
    }
    assert(w.actor.grounded&&plane(start,w.actor.p)>8)
    const section=new Section(samples)
    new Rays(def,samples,false,undefined,section).read()
    assert.deepEqual(section.hits,[])
    const front=w.physics.cast([-1120.62,3,-456.25],[-1121.7,3,-457.38],.04,[],true)
    assert(front?.id.startsWith('surface.xy-portal-louvre.'),front?.id)
  }finally{w.dispose()}
})

test('Xiyuan / the visible planter seats feet and blades and meets the high walk',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:door})
    w.advance(54)
    const taps:Observation[]=[]
    for(const side of [.05,.3,.5,.7,.95]){
      for(let i=1;i<20;i++){
        const t=i/20
        taps.push({tick:i,part:'feet',faces:[],p:[-1113.554+1.3235*t-1.308*side,2.4,-452.506-1.418*t-1.223*side]})
      }
    }
    new Rays(def,taps,false).read()
    for(const tap of taps){
      const top=tap.faces.find(f=>f.rgb===0x849258)
      const support=w.physics.support(tap.p,.6,.8,['player'])
      assert(top&&support&&support.id.startsWith('surface.xy-portal-garden.'))
      assert(Math.abs(support.y-top.y)<.003)
    }
    const blade=(y:number)=>settleEntranceGrass(-1112.2305,y,-453.924,0x69824a)
    assert(Math.abs(blade(2.989)-blade(2.899)-.09)<.0001)
    assert(Math.abs(blade(2.899)-2.493)<.001)
    assert.equal(settleEntranceGrass(-1112.2305,2.899,-453.924,0x888888),2.899)
    assert.equal(settleEntranceGrass(-1120,2.899,-454,0x849258),2.899)
    for(const d of [1.03,1.22,1.4]){
      const sill=w.physics.support([-1113.554+1.3235*d-.654,2.49,-452.506-1.418*d-.6115])
      assert(sill&&Math.abs(sill.y-2.49)<.012)
    }
  }finally{w.dispose()}
})
