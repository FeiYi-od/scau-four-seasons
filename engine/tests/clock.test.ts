// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {HZ,checkCommand} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {startCycle,tickSky} from '../src/systems/clock'
import {fairWeather} from '../src/systems/weather'

await ready()
const map=compile(loadSources('campus'),'campus')
test('clock / a dry start, cloud at 30 s, downpour by 60 s with causal events, save and replay',()=>{
  const w=new World(map),copy=new World(map)
  try{
    assert.deepEqual(w.conditions.forecast,{mode:'overcast',seconds:30})
    assert.equal(w.state.hour,8)
    w.advance(30*HZ-1)
    assert.equal(w.state.weather.mode,'clear')
    w.step()
    assert.equal(w.state.weather.mode,'overcast')
    w.advance(24*HZ)
    assert(w.state.weather.rain>0&&w.state.weather.rain<1)
    assert(w.state.hour>8.89&&w.state.hour<8.91)
    const rain=w.state.weather.rain,hour=w.state.hour
    w.run({type:'cycle',pace:'paused'})
    w.advance(78)
    assert.equal(w.state.hour,hour)
    assert.equal(w.state.weather.rain,rain)
    w.run({type:'cycle',pace:'normal'})
    copy.load(w.save())
    for(const world of [w,copy])world.advance(7*HZ)
    assert.equal(w.state.weather.rain,1)
    assert.deepEqual(w.events.since(0,{type:'time.hour'}).events.map(e=>e.data?.hour),[9])
    assert.deepEqual(copy.state.weather,w.state.weather)
    const last=w.events.since(0,{type:'weather.changed'}).events.at(-1)!
    assert.equal(last.data?.mode,'rain')
    assert(last.cause)
    assert.deepEqual(replay(map,w.recording).snapshot,w.save())
  }finally{w.dispose();copy.dispose()}
})
test('clock / time and weather can be pinned independently and resumed by a player or author',()=>{
  const w=new World(map)
  try{
    assert(checkCommand({type:'cycle',pace:'warp'}))
    w.run({type:'time',hour:7.75})
    w.advance(HZ*2)
    assert.equal(w.state.hour,7.75)
    assert.equal(w.conditions.forecast?.seconds,28)
    w.run({type:'cycle',pace:'fast'},'agent')
    w.run({type:'weather',mode:'overcast',seconds:0})
    w.advance(HZ)
    assert(Math.abs(w.state.hour-(7.75+(HZ+2)*6/(60*HZ)))<1e-8)
    assert.equal(w.conditions.forecast,null)
    w.run({type:'cycle',pace:'fast'},'agent')
    assert.deepEqual(w.conditions.forecast,{mode:'rain',seconds:8})
    w.advance(8*HZ)
    assert.equal(w.state.weather.mode,'rain')
    for(const issue of [{pace:'hurry'},{day:-1},{elapsed:1e9},{phase:1e6},{holdTime:4}]){
      const bad=w.save()
      Object.assign(bad.state.weather.cycle!,issue)
      assert.throws(()=>w.load(bad),/invalid-cycle/)
    }
  }finally{w.dispose()}
})
test('clock / deterministic midnight and hour rollover at 60× and 360× independent of host time',()=>{
  for(const pace of ['normal','fast'] as const){
    const s={hour:16.4,weather:{...fairWeather(),cycle:{...startCycle(),pace}}}
    const plan=map.sky!.cycle!
    for(let i=0;i<HZ*plan.daySeconds/(pace==='fast'?6:1);i++)tickSky(s,plan,HZ)
    assert(Math.abs(s.hour-16.4)<1e-9)
    assert.equal(s.weather.cycle.day,1)
  }
})

test('campus / one minute of active play advances one clock hour, including midnight',()=>{
  const plan=map.sky!.cycle!,weather={...fairWeather(),cycle:startCycle()}
  const s={hour:23,weather}
  for(let i=0;i<60*HZ-1;i++)tickSky(s,plan,HZ)
  assert(s.hour>23.999&&s.hour<24)
  tickSky(s,plan,HZ)
  assert.equal(s.hour,0)
  assert.equal(weather.cycle.day,1)
  for(let i=0;i<60*HZ;i++)tickSky(s,plan,HZ)
  assert.equal(s.hour,1)
})
