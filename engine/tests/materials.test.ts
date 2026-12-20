// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {material,response,type Surface} from '../src/content/materials'
import type {Entity,Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Playback} from '../src/kernel/replay'
import {dist} from '../src/kernel/math'
import type {Fact} from '../src/kernel/events'

await ready()
function studio(entities:Entity[]=[],wall=-6){
  const pack:Pack={schema:1,id:'acoustic',map:'acoustic',spawn:'acoustic.at',title:'材料台',entities:[
    {id:'acoustic.at',name:'起点',p:[0,0,4.3],anchor:{target:[0,1.62,-5]}},
    {id:'acoustic.stage',name:'木地台',p:[0,-.15,3],body:{mode:'fixed',shape:'box',size:[16,.3,6],surface:'wood'}},
    {id:'acoustic.yard',name:'石地',p:[0,-.15,-6],body:{mode:'fixed',shape:'box',size:[16,.3,12],surface:'stone'}},
    {id:'acoustic.wall',name:'墙',p:[0,.75,wall],body:{mode:'fixed',shape:'box',size:[16,1.5,.4]}},...entities
  ]}
  return compile([{file:'stage/room.json',data:pack}],'acoustic')
}
const item=(id:string,surface:Surface,x:number,restitution?:number):Entity=>({
  id:'acoustic.'+id,p:[x,2.1,2],name:id,body:{mode:'dynamic',shape:'ball',radius:.1,mass:.65,surface,
    ...(restitution!==undefined?{restitution}:{})}})
function impact(e:Fact){
  const d=e.data!
  return {id:e.subject,other:e.target,source:e.origin,at:d.at as number[],speed:Number(d.speed),energy:Number(d.energy),
    surface:d.surface,target:d.otherSurface,normal:d.normal as number[],contact:Number(d.normalSpeed),impulse:Number(d.impulse)}
}
test('materials / real bounce, impact point, normal, energy and explicit overrides share the authored surface',()=>{
  const def=studio([item('high','rubber',-3),item('soft','cloth',-1),item('muted','rubber',1,0),item('jump','cloth',3,.88)])
  const w=new World(def)
  try{
    const peaks:Record<string,number>={}
    for(let i=0;i<125;i++){
      w.step()
      for(const k of ['high','soft','muted','jump']){
        const p=w.position('acoustic.'+k)
        if(i>63)peaks[k]=Math.max(peaks[k]||0,p[1])
      }
    }
    assert.ok(peaks.jump>peaks.high+.23&&peaks.high>.92&&peaks.soft<.23,JSON.stringify(peaks))
    assert.ok(Math.abs(peaks.soft-peaks.muted)<.015)
    const hits=w.events.since(0,{type:'body.impact'}).events.map(impact)
    for(const k of ['high','soft','muted','jump']){
      const h=hits.find(x=>x.id==='acoustic.'+k)!
      const msg=JSON.stringify(h)
      assert.equal(h.other,'acoustic.stage')
      assert.equal(h.source,'physics')
      assert.equal(h.surface,k==='high'||k==='muted'?'rubber':'cloth')
      assert.equal(h.target,'wood')
      assert.equal(def.index[h.other!].file,'stage/room.json')
      assert.ok(Math.abs(h.at[1])<.035&&h.normal?.[1]>.99,msg)
      assert.ok(h.speed>5.7&&h.speed<6.5&&Math.abs(h.speed-h.contact)<.001,msg)
      assert.ok(h.impulse>2.9&&Math.abs(h.energy-.5*.65*h.speed**2)<.001,msg)
    }
    assert.ok(hits.find(e=>e.id==='acoustic.high')!.impulse>hits.find(e=>e.id==='acoustic.soft')!.impulse)
    assert.equal(response({surface:'rubber',friction:0}).friction,0)
    assert.equal(response({surface:'glass'}).friction,material.glass.friction)
    assert.deepEqual(response(),{surface:'solid',restitution:.04,friction:.65})
  }finally{w.dispose()}
})
test('footfalls / left and right events on physical support continue in phase through restore and replay',()=>{
  // Long enough to hear a full stride after a ballistic jump at jogging pace.
  const def=studio([],-8),w=new World(def),copy=new World(def),play=new World(def)
  try{
    w.advance(10)
    w.run({type:'move',forward:1,right:0,orient:'travel'})
    w.advance(123)
    const first=w.save()
    copy.load(first)
    for(const actor of [w,copy]){
      actor.advance(51)
      actor.run({type:'jump'})
      actor.advance(255)
    }
    const original=w.events.since(0,{type:'actor.footstep'}).events
    assert.ok(original.length>=8)
    for(const [i,e] of original.entries()){
      const d=e.data!,point=d.at as [number,number,number]
      assert.equal(d.foot,i%2?'left':'right')
      assert.ok(Math.abs(point[1])<.001)
      assert.equal(e.target,point[2]>0?'acoustic.stage':'acoustic.yard')
      assert.equal(d.surface,point[2]>0?'wood':'stone')
      assert.equal(d.depth,0)
      assert.equal(d.water,undefined)
      assert.ok(Number(d.speed)>.05&&Number(d.speed)<3.02)
    }
    assert.deepEqual(new Set(original.map(e=>e.data!.surface)),new Set(['wood','stone']))
    const landed=w.events.since(0,{type:'actor.landed'}).events
    assert.equal(landed.length,1)
    assert.equal(landed[0].data!.surface,'stone')
    assert.ok(!original.some(e=>e.tick>first.state.tick+51&&e.tick<landed[0].tick))
    const resume=original.find(e=>e.tick>=landed[0].tick)!
    assert.ok(resume.tick-landed[0].tick>=26&&resume.tick-landed[0].tick<=34)
    const replay=new Playback(play,w.recording)
    while(replay.remaining)replay.advance(Math.min(5,replay.remaining))
    const feet=(s:World)=>s.events.since(first.seq,{type:'actor.footstep'}).events
    for(const actor of [copy,play]){
      assert.ok(dist(actor.actor.p,w.actor.p)<.003)
      assert.deepEqual(feet(actor).map(e=>[e.tick,e.data!.foot,e.target]),feet(w).map(e=>[e.tick,e.data!.foot,e.target]))
    }
    const seq=w.save().seq
    w.advance(124)
    assert.equal(w.events.since(seq,{type:'actor.footstep'}).events.length,0,'pushing a wall should not run the step clock')
    const bad=w.save()
    bad.state.actor.stride=1
    assert.throws(()=>copy.load(bad),/invalid-stride/)
  }finally{w.dispose();copy.dispose();play.dispose()}
})
