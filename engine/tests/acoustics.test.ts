// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {compile} from '../src/content/compiler'
import type {Pack,Vec} from '../src/content/schema'
import {surfaces} from '../src/content/materials'
import type {Fact} from '../src/kernel/events'
import {ambience,cueFor,placement} from '../src/systems/acoustics'
import {StrikeImpact} from '../src/view/strikeImpact'

await ready()
const ear:Vec=[0,1.61,0]
const box:Pack={id:'booth',map:'booth',schema:1,spawn:'booth.start',title:'听音室',entities:[
  {id:'booth.floor',name:'地板',p:[0,-.1,0],body:{shape:'box',mode:'fixed',size:[50,.2,50],surface:'wood'}},
  {id:'booth.start',name:'听众',p:[0,0,0],anchor:{target:[0,1.61,-3]}},
  {id:'booth.screen',name:'屏障',p:[0,1.2,-2],body:{shape:'box',mode:'fixed',size:[3,2.4,.086],surface:'metal'}},
  {id:'booth.ball',name:'球',p:[3,2,1],body:{shape:'ball',mode:'dynamic',mass:.6,radius:.14,surface:'rubber'}}
]}
const def=compile([{file:'booth',data:box}],'booth')
const make=(at:Vec):Fact=>({id:18,tick:7,origin:'physics',type:'body.impact',subject:'booth.ball',
  target:'booth.floor',data:{speed:5.26,at,impulse:3.9,normalSpeed:3.41,surface:'rubber',otherSurface:'wood'}})
test('only contact gives a visible hit and kicks have a lower, longer body than punches',()=>{
  const w=new World(def),fx=new StrikeImpact()
  try{
    const strike=(type:string,kind:string):Fact=>({id:5,tick:0,origin:'player',subject:'player',
      type,target:'booth.screen',data:{kind,at:[0,1.2,-1.9],dir:[0,0,-1],speed:6}})
    fx.contact(strike('melee.missed','punch'))
    assert(!fx.mesh.visible)
    for(const type of ['melee.blocked','melee.hit']){
      const punch=strike(type,'punch'),kick=strike(type,'kick')
      const a=cueFor(w,punch)!,b=cueFor(w,kick)!
      const light=a.parts.find(p=>p.kind==='tone')!,heavy=b.parts.find(p=>p.kind==='tone')!
      assert(heavy.hz<light.hz&&heavy.duration>light.duration)
      fx.contact(punch)
      assert(fx.mesh.visible&&fx.mesh.position.z> -1.9)
      fx.draw(.15)
      assert(!fx.mesh.visible)
      fx.contact(kick)
      fx.draw(.15)
      assert(fx.mesh.visible)
      fx.draw(.05)
      assert(!fx.mesh.visible)
    }
  }finally{w.dispose()}
})

test('hearing / listener yaw flips sides, range and a real occluder change tone without changing the impact',()=>{
  const w=new World(def)
  try{
    w.advance(10)
    const e=make([4,1.6,0]),right=cueFor(w,e)!
    assert.ok(right.pan>.89&&!right.occluded)
    const blocked=cueFor(w,make([0,1.6,-4]))!
    assert.ok(blocked.occluded&&blocked.gain<right.gain*.4&&blocked.cutoff<right.cutoff*.12)
    assert.equal(cueFor(w,make([80,0,0])),undefined)
    assert.deepEqual(cueFor(w,e),right)
    w.run({type:'look',yaw:Math.PI,pitch:0})
    const left=cueFor(w,e)!
    assert.deepEqual(left.parts,right.parts)
    assert.ok(left.pan<-.89)
    assert.ok(placement(ear,0,[9,1.6,0]).gain<right.gain)
    assert.ok(placement(ear,0,[0,1.6,4]).cutoff<placement(ear,0,[0,1.6,-4]).cutoff)
    const untouched=w.save()
    cueFor(w,e);ambience(w)
    assert.deepEqual(w.save(),untouched)
  }finally{w.dispose()}
})
test('hearing / all surfaces respond independently to a dry step, rain, wading and normal velocity',()=>{
  const w=new World(def)
  try{
    w.advance(90)
    const hit=w.events.since(0,{type:'body.impact'}).events[0]
    assert.ok(cueFor(w,hit)!.pan>.64)
    const step:Fact={id:6,tick:8,origin:'physics',type:'actor.footstep',subject:'player',target:'booth.floor'}
    const dry=surfaces.map(surface=>cueFor(w,{...step,data:{surface,speed:1.56,foot:'left'}})!)
    assert.equal(new Set(dry.map(d=>d.sole!.body)).size,surfaces.length)
    const rain=cueFor(w,{...step,data:{speed:1.56,foot:'right',wet:.72}})!
    const water=cueFor(w,{...step,data:{speed:1.56,foot:'left',wet:1,depth:.23}})!
    assert.ok(rain.pan>0&&water.pan<0&&dry[0].parts.length<rain.parts.length&&rain.parts.length<water.parts.length)
    const slide=make([4,.1,.27]),loud=cueFor(w,slide)!
    slide.data!.normalSpeed=.27;slide.data!.impulse=.18
    assert.ok(loud.parts[0].level>cueFor(w,slide)!.parts[0].level)
    assert.equal(cueFor(w,{...step,type:'actor.travelled'}),undefined)
    const air=ambience(w)
    w.state.weather.covered=true
    assert.ok(ambience(w).wind<air.wind*.3)
  }finally{w.dispose()}
})
