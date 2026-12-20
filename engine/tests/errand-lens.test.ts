// SPDX-License-Identifier: MIT
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Vec} from '../src/content/schema'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {dist,look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {Playback} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {photograph,type PhotoFrame} from '../src/systems/errands/photograph'

await ready()
const campus=compile(loadSources('campus'),'campus')
const frame:PhotoFrame={landmark:'district.ruting',camera:'kit.camera',water:'campus.water.m304.p276',
  center:[-357.8465,-6.9,453.6885],radius:4.97,height:8.5}
function world(t:TestContext){
  const w=new World(campus)
  t.after(()=>w.dispose())
  return w
}
function play(w:World,c:Cmd,ticks=1){
  const facts=w.run(c)
  const error=facts.find(f=>f.type==='command.rejected')
  assert(!error,JSON.stringify(error))
  if(ticks>1)w.advance(ticks-1)
  return facts
}
function shoot(w:World,location:string|Vec,zoom:number,pitch:number,yaw?:number){
  if(typeof location==='string')play(w,{type:'travel',id:'district.'+location},30)
  else play(w,{type:'visit',p:location,yaw:yaw??look(location,frame.center),pitch},30)
  play(w,{type:'look',yaw:yaw??look(w.actor.p,frame.center),pitch},70)
  if(!w.actor.held)play(w,{type:'equip',id:frame.camera},26)
  play(w,{type:'aim',raised:true},32)
  play(w,{type:'zoom',value:zoom},6)
  const shot=play(w,{type:'activate'}).find(e=>e.type==='camera.captured')
  assert(shot)
  return {shot,...photograph(w,shot,frame)}
}

test('lens / both approaches and the opposite shore work at several focal lengths',t=>{
  const w=world(t)
  assert(dist(w.position(frame.landmark),frame.center)>8,'model origin is on the approach')
  for(const [id,zoom,pitch] of [
    ['ruting.east',1,.02],['ruting.east',2,.02],['ruting.west',1,.02],
    ['poyang.south',2,.054],['poyang.court',4,.034]
  ] as const){
    const shot=shoot(w,id,zoom,pitch)
    assert(shot.ok&&shot.water>=4&&shot.coverage>.19&&shot.coverage<.7,JSON.stringify(shot))
  }
})

test('lens / diagnose a reversed view, cropped roof or base, excessive zoom, distance and proximity',t=>{
  const w=world(t)
  // A planted wrist cannot always follow a head turn. On the steps the
  // player faces the pavilion, while the actual 4x lens misses it.
  const glance=shoot(w,'poyang.upper',4,-.039)
  assert.equal(glance.reason,'turn')
  assert(Math.abs(w.actor.yaw-look(w.actor.p,frame.center))<.005)
  assert.equal(shoot(w,'poyang.south',1,.025,-1.02).reason,'turn')
  assert.match(shoot(w,'ruting.east',1,-.38).tip,/亭顶/)
  assert.match(shoot(w,'ruting.east',1,.41).tip,/亭脚/)
  assert.equal(shoot(w,'ruting.east',4,.02).reason,'crop')
  assert.equal(shoot(w,'ruting.entry',1,.41).reason,'near')
  assert.equal(shoot(w,'ruyuan.stone',1,0).reason,'far')
})

test('lens / a foreground tree masks the roof, a step sideways clears it, zoom can exclude the water',t=>{
  const w=world(t)
  const hidden=shoot(w,[-325.90,-11.06,400.55],2,.033)
  const at=hidden.shot.data!.at as Vec
  const hit=w.physics.cast(at,frame.center,.008,['player',frame.camera])
  assert(hit?.id.startsWith('surface.trunk.')&&hit.distance<2.5)
  assert.equal(hidden.reason,'blocked')
  assert(shoot(w,'poyang.court',2,.034).ok)
  // With the deck across the middle, water is still visible beside it.
  assert(shoot(w,[-330.05,-10.7,456.68],1,.061).ok)
  const bank:Vec=[-329.05,-10.87,455.68]
  assert.equal(shoot(w,bank,2,.065).reason,'water')
  assert(shoot(w,bank,1,.065).ok)
})

test('lens / a low foreground obstacle can hide the posts while leaving the roof clear',t=>{
  const rail:Entity={id:'test.rail',name:'护栏',p:[-332.35,-8.78,459.88],
    body:{mode:'fixed',shape:'box',size:[.1,1.8,1.05]}}
  const site={...campus,entities:[...campus.entities,rail]}
  registerSurface(site,surfaceFor(campus)!)
  const w=new World(site)
  t.after(()=>w.dispose())
  const exposure=shoot(w,'ruting.east',1,.02)
  const at=exposure.shot.data!.at as Vec
  assert(!w.physics.cast(at,frame.center,.008,['player',frame.camera]))
  assert.equal(exposure.reason,'blocked')
})

test('lens / replay evaluates the actual physical shutter, with no browser or camera-state writes',t=>{
  const w=world(t),copy=world(t)
  const {shot,...original}=shoot(w,'poyang.south',2,.054)
  assert(original.ok)
  const replay=new Playback(copy,structuredClone(w.recording))
  replay.advance(replay.remaining)
  const second=copy.events.since(0).events.find(e=>e.type==='camera.captured')
  assert(second)
  assert.deepEqual(photograph(copy,second,frame),original)
  play(w,{type:'look',yaw:-1,pitch:-.5},76)
  const before=w.save(),tiles=w.physics.stream!.stats
  assert.deepEqual(photograph(w,shot,frame),original)
  for(const invalid of [{type:'device.triggered'},{subject:'town.wen'},{target:'kit.toy'},
    {origin:'rule' as const},{data:{...shot.data,q:[0,0,0,0]}},{data:{...shot.data,fov:NaN}}])
    assert.equal(photograph(w,{...shot,...invalid},frame).reason,'camera')
  assert(!photograph(w,shot,{...frame,water:'district.eastpool.lanes'}).ok)
  assert.deepEqual(w.physics.stream!.stats,tiles)
  assert.deepEqual(w.save(),before)
})
