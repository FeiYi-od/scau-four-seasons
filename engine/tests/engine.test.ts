// SPDX-License-Identifier: MIT
// The same controller, addon and ordinary commands must run on both maps.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {mountAddon} from '../src/content/addons'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {eventCatalog} from '../src/kernel/catalog'
import {forward,vadd,look,plane} from '../src/kernel/math'
import type {Cmd} from '../src/kernel/protocol'
import type {Pack} from '../src/content/schema'

await ready()
const sources=loadSources()
const maps={campus:compile(sources,'campus'),workshop:compile(sources,'workshop')}
function run(w:World,cmd:Cmd,n=1){
  const batch=w.run(cmd,'agent')
  const denial=batch.find(e=>e.type==='command.rejected')
  assert(!denial,JSON.stringify({cmd,denial}))
  if(n>1)w.advance(n-1)
}
function takeBreak(w:World){
  w.advance(20)
  const app=w.apps.list(w.state).find(a=>a.id==='roam.guide')!
  const item=app.entries.find(e=>e.cmd.type==='action')!
  app.entries.length=0
  run(w,{type:'invoke',id:item.id})
  const start=w.events.since(0,{type:'activity.started',origin:'agent'}).events.at(-1)!
  assert.deepEqual(w.events.trace(start.id).path.map(e=>e.type),['command.requested','app.invoked','activity.started'])
  const id=w.actor.destination!,slots=w.defs.get(id)!.seat!.slots
  const seat=w.seats.resolve(id+'.'+slots[Math.floor(slots.length/2)].id)!
  const p=vadd(seat.p,forward(seat.yaw),1.22)
  for(let i=0;i<330;i++){
    const d=plane(w.actor.p,p)
    if(d<.20)break
    w.request({type:'look',yaw:look(w.actor.p,p),pitch:0},'agent')
    run(w,{type:'move',forward:Math.min(1,d),right:0},5)
  }
  run(w,{type:'move',forward:0,right:0},30)
  assert(plane(w.actor.p,p)<.38)
  run(w,{type:'sit',id},300)
  assert.equal(w.actor.seated?.host,seat.host)
  assert.equal(w.state.challenge?.stage,1)
  assert.equal(w.describeActor().permissions.jump.recover,'stand')
  return seat
}
for(const name of ['campus','workshop'] as const){
  test(name+' / one addon, different models, repeatable event-driven controls and removal',()=>{
    const def=maps[name],w=new World(def)
    try{
      const seat=takeBreak(w)
      run(w,{type:'stand'},240)
      assert.equal(w.state.flags['roam.breaks'],1)
      assert.equal(w.state.challenge,null)
      const fact=w.events.since(0,{type:'state.changed',where:{key:'roam.breaks',value:{gte:1,lte:1}}}).events.at(-1)!
      assert.deepEqual(w.events.trace(fact.id).path.map(e=>e.type),
        ['command.requested','transfer.started','seat.vacated','activity.waypoint','activity.completed','state.changed'])
      assert.equal(w.events.since(0,{type:'seat.vacated',where:{host:'unknown'}}).events.length,0)
      assert.deepEqual(replay(def,w.recording).snapshot,w.save())
      assert.equal(w.explain('roam.guide.rest')?.source.file,'content/addons/roam.json')
      assert(def.refs[seat.host].includes('roam.rest'))
      assert(w.events.since(0).events.every(e=>eventCatalog(def)[e.type]))
      const without=compile(sources,name,{disabled:['roam']})
      assert(!without.actions.some(a=>a.id==='roam.rest'))
      assert(!without.apps?.some(a=>a.id==='roam.guide'))
      assert(!without.index['roam.guide.rest'])
      assert.deepEqual(without.entities,def.entities)
    }finally{w.dispose()}
  })
}
test('installation checks role capabilities, unused bindings and unknown event fields at compile time',()=>{
  const link=JSON.parse(readFileSync('content/installs/workshop.roam.json','utf8'))
  const raw=JSON.parse(readFileSync('content/addons/roam.json','utf8'))
  const base=sources.filter(s=>!s.mount)
  const build=()=>compile([...base,mountAddon(link,raw,'install','addon')],'workshop')
  link.bindings.seat='workshop.entry'
  assert.throws(build,/incompatible-binding/)
  link.bindings.seat='workshop.bench'
  raw.ports.extra='zone'
  assert.throws(build,/missing-binding/)
  delete raw.ports.extra
  raw.content.rules[0].on.where={stageTypo:1}
  assert.throws(build,/unknown-event-field/)
  raw.content.rules[0].on={type:'activity.finished'}
  assert.throws(build,/unknown-event/)
  raw.content.rules[0].on={type:'activity.completed'}
  raw.content.apps[0].entries[0].cmd={type:'debug.pose',p:[0,0,0],yaw:0}
  assert.throws(build)
})
test('appearance changes preserve occupied slots, full revision gates replay and physical drift refuses migration',()=>{
  const w=new World(maps.workshop)
  const input=structuredClone(sources.filter(s=>(s.data as Pack).map==='workshop'))
  const bench=(input.find(s=>(s.data as Pack).id==='workshop')!.data as Pack).entities.find(e=>e.id==='workshop.bench')!
  try{
    takeBreak(w)
    const snap=w.save()
    bench.name='木长凳';bench.view!.color='#883399'
    bench.seat!.slots[1].source='repacked-asset-v2'
    const newer=compile(input,'workshop'),fresh=new World(newer)
    try{
      assert.notEqual(w.def.version,newer.version)
      assert.equal(w.def.compatibility,newer.compatibility)
      assert.throws(()=>fresh.load(snap),/incompatible-save/)
      assert.throws(()=>replay(newer,w.recording),/version-conflict/)
      assert.equal(fresh.resume(snap),'presentation')
      assert.deepEqual(fresh.actor.seated,w.actor.seated)
      run(fresh,{type:'stand'},180)
      assert.equal(fresh.state.flags['roam.breaks'],1)
    }finally{fresh.dispose()}
    bench.seat!.slots[1].at[0]+=.04
    const incompatible=new World(compile(input,'workshop'))
    try{
      const initial=incompatible.save()
      assert.throws(()=>incompatible.resume(snap),/incompatible-save/)
      assert.deepEqual(incompatible.save(),initial)
    }finally{incompatible.dispose()}
  }finally{w.dispose()}
})
test('free throw travels through a ring and completes a five-point challenge without debug commands',()=>{
  const w=new World(maps.campus)
  try{
    run(w,{type:'travel',id:'arena.point.court'},8)
    run(w,{type:'action',id:'sport.sprint'})
    for(let i=0;i<5;i++){
      w.advance(46)
      const shot=w.shot(.6,true)!
      run(w,{type:'throw',charge:shot.sweet},220)
    }
    const reward=w.events.since(0,{type:'activity.completed',subject:'sport.sprint'}).events.at(-1)!
    assert.deepEqual(w.events.trace(reward.id).path.map(e=>e.type),
      ['command.requested','grip.thrown','ring.scored','activity.progress','activity.completed'])
    assert.equal(w.state.flags.baskets,5)
    assert.equal(w.events.since(0,{type:'ring.scored',where:{count:{gte:4}}}).events.length,2)
    assert(w.events.since(0,{type:'body.impact',where:{speed:{gte:1}}}).events.some(e=>e.cause))
  }finally{w.dispose()}
})
test('weather, delayed effects and sparse cause chains survive a save without republishing rewards',()=>{
  const original=new World(maps.workshop),resumed=new World(maps.workshop)
  try{
    run(original,{type:'invoke',id:'roam.guide.shower'},120)
    assert(original.state.weather.rain>.3&&original.state.weather.rain<.5)
    assert.equal(original.state.flags['roam.raining'],false)
    const save=original.save()
    resumed.load(JSON.parse(JSON.stringify(save)))
    assert.equal(resumed.events.since(save.seq).events.length,0)
    original.advance(156);resumed.advance(156)
    assert.deepEqual(original.state.weather,resumed.state.weather)
    assert.equal(resumed.state.flags['roam.raining'],true)
    const effect=resumed.events.since(save.seq,{type:'state.changed',where:{value:true}}).events[0]
    const timeline=resumed.events.trace(effect.id)
    assert.equal(timeline.missing,null)
    assert.deepEqual(timeline.path.map(e=>e.type),['command.requested','app.invoked','weather.changing','weather.changed','state.changed'])
    const current=resumed.save()
    const bad=structuredClone(save)
    bad.state.weather.cause=bad.seq+1
    assert.throws(()=>resumed.load(bad),/invalid-weather/)
    bad.state.weather.cause=save.state.weather.cause
    bad.transient!.parents![0].cause=bad.transient!.parents![0].id
    assert.throws(()=>resumed.load(bad),/invalid-ancestors/)
    assert.deepEqual(resumed.save(),current)
    run(resumed,{type:'invoke',id:'roam.guide.sun'},6)
    const amount=resumed.state.weather.rain
    run(resumed,{type:'weather',mode:'mist',seconds:1})
    assert(amount>resumed.state.weather.rain&&resumed.state.weather.rain>.9)
    resumed.advance(90)
    assert.equal(resumed.state.weather.mist,1)
    assert.equal(resumed.state.flags['roam.raining'],false)
    assert.equal(resumed.events.since(0,{type:'weather.interrupted'}).events.length,1)
    assert.equal(resumed.run({type:'invoke',id:'roam.guide.sun'}).find(e=>e.type==='command.rejected')?.data?.reason,'app-unavailable')
  }finally{original.dispose();resumed.dispose()}
})
test('rain changes ground friction over time, cover follows the player, road dries after a shower',()=>{
  const w=new World(maps.campus)
  try{
    run(w,{type:'weather',mode:'rain',seconds:0},550)
    assert.equal(w.conditions.roadWetness,1)
    assert.equal(w.conditions.contact.support?.id,'arena.floor')
    run(w,{type:'travel',id:'arena.point.court'})
    assert.equal(w.conditions.roadWetness,0)
    assert.equal(w.conditions.weather.wet,1)
    assert(w.conditions.contact.roof)
    run(w,{type:'back'})
    assert.equal(w.conditions.roadWetness,1)
    run(w,{type:'weather',mode:'clear',seconds:0},900)
    assert(w.state.weather.wet<.8&&w.state.weather.wet>.7)
    assert.equal(w.events.since(0,{type:'shelter.entered'}).events.length,1)
  }finally{w.dispose()}
})
