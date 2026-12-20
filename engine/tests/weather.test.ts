// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Precipitation} from '../src/view/precipitation'
import {clock,timeLeft} from '../src/ui/icons'
import {weatherIcon} from '../src/ui/weather'
import {solar} from '../src/systems/solar'
import {replay} from '../src/kernel/replay'
import {checkCommand} from '../src/kernel/protocol'
import {fairWeather} from '../src/systems/weather'

await ready()
test('clock / boundary rounding is consistent for both digits and day rollover',()=>{
  assert.equal(timeLeft(59.2),'1:00')
  assert.equal(timeLeft(60.1),'1:01')
  assert.equal(timeLeft(-.1),'0:00')
  assert.equal(clock(16.999),'17:00')
  assert.equal(clock(23.9999),'00:00')
  const w=fairWeather()
  assert.equal(weatherIcon(w,20),'moon')
  assert.equal(weatherIcon({...w,mode:'rain'},8),'rain')
})

test('season / local solar noon, direction and varying length of daylight',()=>{
  const site={latitude:23.16,longitude:113.353,utcOffset:8}
  const winter=solar(12.5,'winter',site),summer=solar(12.5,'summer',site)
  assert(winter.sunrise>summer.sunrise&&winter.sunset<summer.sunset)
  assert(winter.elevation<47&&summer.elevation>86)
  assert(winter.direction[2]>.5)
  assert(solar(8,'spring',site).direction[0]>.7)
  assert(solar(16,'spring',site).direction[0]<-.7)
  assert(Math.abs(Math.hypot(...summer.direction)-1)<1e-8)
  assert(Math.abs(solar(winter.noon,'winter',site).direction[0])<1e-8)
  for(const latitude of [-90,90])assert(Number.isFinite(solar(0,'winter',{...site,latitude}).sunset))
})

test('season / another map triggers a season through a rule, propagates it and replays the same sun',()=>{
  const sources=loadSources('workshop')
  const data={schema:1,map:'workshop',id:'hillside',title:'山间',entities:[],rules:[
    {id:'hillside.fog',on:{type:'time.changed'},do:[{op:'season',value:'winter'}]},
    {id:'hillside.change',on:{type:'season.changed',where:{season:'winter'}},do:[{op:'flag',key:'ice',value:true}]}
  ]}
  const pack={file:'season.json',data}
  const def=compile([...sources,pack],'workshop'),w=new World(def)
  try{
    assert(checkCommand({type:'season',value:'fog'}))
    assert.throws(()=>compile([...sources,{...pack,data:{...data,sky:{latitude:10,longitude:0,utcOffset:0}}}],'workshop'))
    w.run({type:'time',hour:8},'agent')
    w.advance(3)
    assert.equal(w.conditions.weather.season,'winter')
    assert.equal(w.state.flags.ice,true)
    const sun=w.conditions.sun
    w.run({type:'season',value:'summer'},'agent')
    assert(sun.elevation<w.conditions.sun.elevation)
    assert.equal(w.events.since(0,{type:'season.changed'}).events.length,2)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    const bad=w.save()
    Object.assign(bad.state.weather,{season:'impossible'})
    assert.throws(()=>w.load(bad),/invalid-weather/)
  }finally{w.dispose()}
})

test('weather / the render grid is local, respects storeys, and has no simulation authority',()=>{
  const w=new World(compile(loadSources('campus'),'campus'))
  const view=new Precipitation(new T.Scene(),w,true),tint=new T.Color()
  try{
    w.run({type:'weather',mode:'rain',seconds:.2})
    w.advance(20)
    for(const id of ['campus.hs.lobby','campus.hs.sky','campus.hs.yard','arena.point.court','arena.point.plaza']){
      w.run({type:'travel',id})
      const state=w.save(),active=[...w.physics.stream!.active.keys()]
      const levels=w.conditions.weather.covered
      for(let n=0;n<16;n++){
        view.update(tint)
        assert.ok(view.metrics.coverageQueries<=88)
        assert.equal(view.metrics.sky,levels?0:1,id)
      }
      assert.equal(view.metrics.coverageQueries,0)
      assert.equal(view.pending,0)
      assert.deepEqual([...w.physics.stream!.active.keys()],active)
      assert.deepEqual(w.save(),state)
    }
    w.run({type:'weather',mode:'clear',seconds:.2})
    w.advance(45);view.update(tint)
    assert.equal(view.metrics.rain,false)
    assert.ok(view.metrics.wet>0)
  }finally{w.dispose()}
})
