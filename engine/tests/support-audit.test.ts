// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assess,piercing} from '../scripts/qa/support-audit'
import {trace} from '../scripts/qa/support-tracks'
import {Section} from '../scripts/qa/support-section'
import type {Face,Observation} from '../scripts/qa/support-pages'
import {ready} from '../src/kernel/physics'
import {box,lab} from '../scripts/qa/loose'

function floor(y:number,face=0):Face{
  return {page:0,chunk:0,kind:0,face,rgb:0,area:8,vertices:[0,y,0,0,y,4,4,y,0],y,up:1}
}
function foot(y:number,z=1,tick=1):Observation{
  return {tick,part:'feet',p:[.2,y,z],support:'surface.floor.0.0',y:2,faces:[floor(-2,2),floor(2.01),floor(7,3)]}
}

test('support audit / nearest stratum, immersion, free flight and external models remain separate',()=>{
  const q=foot(2.012),metric=assess(q)
  assert.equal(metric.face?.y,2.01)
  assert(Math.abs(metric.error!-.01)<1e-8&&Math.abs(metric.actual!-.012)<1e-8)
  assert.equal(assess({...q,faces:[]}).kind,'unmatched')
  assert.equal(assess({...q,y:undefined}).kind,'no-ray')
  assert.equal(assess({...q,air:true}).kind,'air')
  assert.equal(assess({...q,wet:true,air:true}).kind,'water')
  assert.equal(assess({...q,support:'platform'}).kind,'external')
})

test('support audit / feet must actually cross the same broad, upward-facing geometry',()=>{
  const from=foot(2.07),to={...foot(1.96),air:true,y:undefined}
  assert.equal(piercing(from,to).length,1)
  assert.equal(piercing(from,{...to,faces:[floor(2.01,1)]}).length,0)
  assert.equal(piercing(from,{...to,faces:[{...floor(2.01),up:.05}]}).length,0)
  assert.equal(piercing(from,{...to,faces:[{...floor(2.01),area:.008}]}).length,0)
  assert.equal(piercing(from,{...to,wet:true}).length,0)
  assert.equal(piercing(from,{...to,part:'front'}).length,0)
  assert.equal(piercing(from,{...to,air:false}).length,1)
  assert.equal(piercing(from,{...to,air:false,y:1.95}).length,0)
})

test('support audit / an actual vertical sheet is detected once in either winding, with no invented teleport segment',()=>{
  const runs=[[foot(0,.05,1),foot(0,-.05,2)],[foot(0,-.05,1),foot(0,.05,2)]]
  for(const run of runs){
    const s=new Section(run)
    s.project(-1,0,0,1,0,0,0,2,0,()=>'panel')
    s.project(-1,3,0,1,3,0,0,5,0,()=>'above')
    s.project(0,0,0,0,2,0,0,1,0,()=>'collapsed')
    assert.equal(s.hits.length,1)
    assert.equal(s.hits[0].source,'panel')
    assert.equal(s.hits[0].fraction,.5)
    assert.deepEqual(s.hits[0].at,[.2,.88,0])
  }
  const warp=new Section([foot(0,5,1),foot(0,-5,2)])
  warp.project(-1,0,0,0,2,0,1,0,0,()=>'sheet')
  assert.equal(warp.hits.length,0)
})

test('support audit / a synthetic input trial stops at the authored wall and a rejected arrival is not counted as motion',async()=>{
  await ready()
  const def=lab([box('wall',[0,1,-2],[6,2,.08])],[0,.015,0])
  const before=structuredClone(def)
  const walk=trace(def,'start',0,150,5)
  assert(!walk.outcome&&walk.end![2]>-1.72&&walk.end![2]<-1.5)
  assert.equal(walk.samples.length,31)
  assert(walk.events.some(e=>e.type==='actor.blocked'&&e.target==='wall'))
  assert.equal(trace(def,'absent',0,15,5).outcome,'travel')
  assert.deepEqual(structuredClone(def),before)
})
