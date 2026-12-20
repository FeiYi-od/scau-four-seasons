// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import type {Pack,Entity} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import type {Fact} from '../src/kernel/events'
import type {Cmd} from '../src/kernel/protocol'
import {passTicks} from '../src/systems/hands'
import {cueFor,type Cue} from '../src/systems/acoustics'

await ready()
const kit:Pack=JSON.parse(readFileSync('content/packs/campus.kit.json','utf8'))
function toy(id:string,long:boolean,x:number):Entity{
  const e=kit.entities!.find(e=>e.grip?.tool==='blaster'&&(e.grip.handling?.stance==='long')===long)!
  return {id,name:id,p:[x,1,-3.7],grip:e.grip,body:e.body}
}
const room:Pack={schema:1,id:'foley',map:'foley',title:'道具试听',spawn:'foley.entry',entities:[
  {id:'foley.entry',name:'内景',p:[0,.1,0],anchor:{target:[0,1.7,-6],travel:true}},
  {id:'foley.floor',name:'地板',p:[0,0,1],body:{mode:'fixed',shape:'box',size:[18,.2,18],surface:'wood'}},
  {id:'foley.panel',name:'护面板',p:[0,1.45,-3.8],body:{mode:'fixed',shape:'box',size:[2.6,2.7,.16],surface:'metal'}},
  toy('foley.a',false,-3),toy('foley.b',false,3),toy('foley.c',true,2),
  {...toy('foley.old',false,-2),grip:{tool:'blaster',reach:.51}}
]}
const def=compile([{data:room,file:'room.json'}],'foley')
function bench(){
  const w=new World(def),sounds:Cue[]=[]
  w.advance(90)
  // Observe at dispatch, while the same physical hand still owns each item.
  w.events.subscribe(events=>{
    for(const e of events){
      const sound=cueFor(w,e)
      if(sound)sounds.push(sound)
    }
  })
  function go(cmd:Cmd){
    const events=w.run(cmd,'agent')
    assert(!events.some(e=>e.type==='command.rejected'),JSON.stringify(cmd))
  }
  return {w,sounds,go,heard:(label:string)=>sounds.filter(s=>s.label===label)}
}
const end=(s:Cue)=>Math.max(...s.parts.map(p=>p.delay+p.duration))

test('item audio / paired grips and real releases alternate in space without a second cue on the requests',()=>{
  const {w,go,sounds,heard}=bench()
  try{
    go({type:'equip',id:'foley.a',partner:'foley.b'})
    go({type:'aim',raised:true});w.advance(52)
    assert.deepEqual(sounds.map(s=>s.label),['grip.taken','grip.taken'])
    assert.deepEqual(sounds.map(s=>Math.sign(s.pan)),[1,-1])
    for(let i=0;i<4;i++){go({type:'activate'});w.advance(10)}
    const shots=heard('toy.launched')
    assert.deepEqual(shots.map(s=>s.id),w.events.since(0,{type:'toy.launched'}).events.map(e=>e.id))
    assert.deepEqual(shots.map(s=>Math.sign(s.pan)),[1,-1,1,-1])
    assert(shots.every(s=>Math.abs(s.pan)>.13&&end(s)<.14))
    assert(!heard('device.triggered').length)
    go({type:'reload'});w.advance(205)
    for(const label of ['toy.reloading','toy.ejected','toy.seating','toy.reloaded'])
      assert.deepEqual(heard(label).map(s=>Math.sign(s.pan)),[1,-1])
    const impact=heard('body.impact')[0]
    assert(impact.tick>shots[0].tick&&impact.distance>3&&!impact.occluded)
    assert(w.events.since(impact.id-1).events[0].target==='foley.panel')
    // All of these events are small hand movements or soft balls.
    for(const sound of sounds)for(const p of sound.parts){
      assert(p.level>0&&p.level<.24&&p.hz>0&&p.end>0)
      assert((p.attack??.009)+(p.hold??0)<p.duration)
    }
    go({type:'drop',hand:'right'});w.advance(40)
    go({type:'swap'});w.advance(passTicks)
    const from=heard('grip.passing')[0],to=heard('grip.swapped')[0]
    assert.equal(to.tick-from.tick,passTicks/2)
    assert(heard('grip.released')[0].pan>0&&from.pan<0&&to.pan>0)
  }finally{w.dispose()}
})

test('item audio / rotary shell, interrupted insert, actual latch and mid-exchange resume',()=>{
  const {w,go,sounds,heard}=bench()
  try{
    go({type:'equip',id:'foley.c'});go({type:'aim',raised:true});w.advance(52)
    go({type:'activate'});w.advance(26)
    const shot=w.events.since(0,{type:'toy.launched'}).events[0]
    const rotary=heard('toy.launched')[0],legacy=cueFor(w,{...shot,subject:'foley.old',data:undefined})!
    assert(rotary.parts[0].hz<legacy.parts[0].hz&&end(rotary)>end(legacy))
    assert(legacy.parts.every(p=>p.level>0&&p.hz>0))
    go({type:'reload'});w.advance(45);go({type:'cancel'});w.advance(138)
    assert.deepEqual(sounds.filter(s=>s.label.startsWith('toy.')).map(s=>s.label),
      ['toy.launched','toy.reloading','toy.ejected'])
    go({type:'reload'});w.advance(64)
    const saved=w.save(),resume=()=>{
      sounds.length=0;w.advance(97)
      return sounds.filter(s=>s.label.startsWith('toy.'))
    }
    const after=resume()
    assert.deepEqual(after.map(s=>s.label),['toy.seating','toy.reloaded'])
    assert.equal(after[1].tick,w.events.since(0,{type:'toy.reloaded'}).events[0].tick)
    assert.equal(Math.min(...after[1].parts.map(p=>p.delay)),0)
    w.load(saved)
    assert.deepEqual(resume(),after)
  }finally{w.dispose()}
})

test('item audio / rubber contact uses both collider orders, closing speed, room, material and ear direction',()=>{
  const {w}=bench()
  try{
    const round=[...w.defs.values()].find(e=>e.tags?.includes('softRound'))!
    const hit:Fact={type:'body.impact',id:711,tick:90,subject:round.id,target:'foley.panel',origin:'physics',
      data:{speed:11,normalSpeed:8,surface:'rubber',otherSurface:'metal',at:[2,1.3,0]}}
    const before=w.save(),metal=cueFor(w,hit)!
    const change=(data:Record<string,unknown>)=>cueFor(w,{...hit,data:{...hit.data,...data}})
    const reverse=cueFor(w,{...hit,subject:hit.target!,target:hit.subject,
      data:{...hit.data,surface:'metal',otherSurface:'rubber'}})
    assert.deepEqual(reverse,metal)
    assert(change({otherSurface:'cloth'})!.parts[0].level<metal.parts[0].level)
    assert(change({normalSpeed:1})!.parts[0].level<metal.parts[0].level)
    assert.equal(change({normalSpeed:.07}),undefined)
    assert.equal(change({at:[0,1.3,-50]}),undefined)
    const hidden=change({at:[0,1.3,-5]})!
    assert(hidden.occluded&&hidden.gain<metal.gain*.4&&hidden.cutoff<metal.cutoff)
    assert.deepEqual(w.save(),before)
    w.run({type:'look',yaw:Math.PI,pitch:0})
    const left=cueFor(w,hit)!
    assert(metal.pan>.8&&left.pan<-.8)
    assert.deepEqual(left.parts,metal.parts)
  }finally{w.dispose()}
})
