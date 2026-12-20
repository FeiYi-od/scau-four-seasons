// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {compile} from '../src/content/compiler'
import {surfaces} from '../src/content/materials'
import type {Fact} from '../src/kernel/events'
import {ambience,cueFor,type Sole} from '../src/systems/acoustics'
import {makeSole,soleRate} from '../src/app/audio/soles'
import {swash} from '../src/app/audio/water'
import {dropRate,rainTrack} from '../src/app/audio/rain'
import {canopyRate,groveVoice} from '../src/app/audio/wildlife'

await ready()
const booth=compile([{file:'room',data:{schema:1,map:'room',id:'room',spawn:'room.start',title:'Foley',entities:[
  {id:'room.path',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[30,.2,30],surface:'stone'}},
  {id:'room.start',name:'Mic',p:[0,0,0],anchor:{target:[0,1.6,-2]}}
]}}],'room')
const step:Fact={type:'actor.footstep',origin:'physics',subject:'player',id:50,tick:71}
const rms=(a:Float32Array)=>Math.sqrt(a.reduce((sum,x)=>sum+x*x,0)/a.length)

test('foley / real steps select contact, direction, speed, eight variations and a quiet stop',()=>{
  const w=new World(booth)
  try{
    w.advance(10)
    assert.equal(ambience(w).motion,0)
    w.run({type:'move',forward:1,right:0})
    w.advance(191)
    const hits=w.events.since(0,{type:'actor.footstep'}).events
    assert(hits.length>3)
    const old=w.save(),cues=hits.map(hit=>cueFor(w,hit)!)
    assert(cues.every(c=>c.sole?.surface==='stone'&&c.sole.style==='heel'))
    assert(new Set(cues.map(c=>c.sole!.index)).size>1)
    assert.equal(ambience(w).bearing,w.actor.yaw)
    assert(ambience(w).motion!>.3)
    const walk=(data:Record<string,number|string>,tick=0)=>cueFor(w,{...step,tick,
      data:{...data,at:w.actor.p,surface:'wood'}})!.sole!
    const variants=Array.from({length:80},(_,i)=>walk({speed:2.9},i*35).index)
    assert.equal(new Set(variants).size,8)
    const run=walk({speed:5.3})
    assert.equal(run.style,'run')
    assert(run.speed>walk({speed:1.35}).speed)
    assert.equal(walk({speed:2,lateral:1.7}).style,'cut')
    assert.equal(walk({speed:1,longitudinal:-1}).style,'toe')
    assert.deepEqual(old,w.save())
    w.run({type:'move',forward:0,right:0})
    w.advance(46)
    assert(ambience(w).motion!<.001)
  }finally{w.dispose()}
})

test('foley / each material and gait is deterministic, finite and fades out',()=>{
  const w=new World(booth)
  try{
    w.advance(10)
    const styles:Sole['style'][]=['heel','toe','cut','run']
    for(const surface of surfaces){
      const sole=cueFor(w,{...step,data:{surface,speed:2.9}})!.sole!
      assert.equal(sole.surface,surface)
      for(const style of styles){
        const a=makeSole({...sole,style,index:0}),b=makeSole({...sole,style,index:1})
        assert.deepEqual(makeSole({...sole,style,index:0}),a)
        assert.notDeepEqual(a,b)
        assert.equal(a.length,Math.round(soleRate*.34))
        assert(rms(a)>.001&&rms(a)<.22)
        assert.equal(a[0],0)
        assert(Math.abs(a.at(-1)!)<.0001)
      }
    }
    assert.equal(cueFor(w,{...step,data:{surface:'unlabelled'}})!.sole!.surface,'solid')
  }finally{w.dispose()}
})

test('foley / independent sparse tapes have quiet joins, no shared loop and reproducible calls',()=>{
  const periods=new Set<number>()
  for(const night of [false,true])for(const near of [false,true]){
    const s=groveVoice(night,near)
    assert.deepEqual(groveVoice(night,near),s)
    assert(s.length>10*canopyRate)
    periods.add(s.length)
    assert.equal(s[0],0)
    assert.equal(s.at(-1),0)
    const silent=s.reduce((n,v)=>n+Number(v===0),0)/s.length
    assert(silent>.5&&silent<.99)
    assert(rms(s)>.005&&rms(s)<.18)
  }
  assert.equal(periods.size,4)
})

test('foley / water displacement has an attack and distinct falling drops',()=>{
  for(const style of ['entry','stroke','wade'] as const){
    const render=(variation:number)=>swash({style,gain:1,variation})
    const x=render(1)
    assert.deepEqual(x,render(1))
    assert.notDeepEqual(x,render(2))
    assert(x.every(v=>Number.isFinite(v)&&Math.abs(v)<.9))
    assert.equal(x[0],0)
    assert.equal(x.at(-1),0)
    assert(rms(x)>.005)
    if(style!=='wade')assert(rms(x.subarray(7200,9910))>.002)
  }
})

test('foley / near rain has two independent, finite and intermittent channels',()=>{
  const left=rainTrack(true),right=rainTrack(false)
  assert.notEqual(left.length,right.length)
  for(const channel of [left,right]){
    assert(channel.length>dropRate*6)
    assert(channel.every(v=>Number.isFinite(v)&&Math.abs(v)<.85))
    const body=rms(channel)
    assert(body>.02&&body<.08)
    let high=0,low=1
    for(let i=0;i<channel.length-800;i+=800){
      const level=rms(channel.subarray(i,i+800))
      high=Math.max(high,level)
      low=Math.min(low,level)
    }
    assert(high>2*body&&low<.45*body)
  }
  assert.deepEqual(rainTrack(true),left)
})
