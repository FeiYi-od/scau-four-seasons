// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {plane} from '../src/kernel/math'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {postcard,enterWorld} from '../src/app/entry'

await ready()
const campus=compile(loadSources('campus'),'campus')

test('entry / all 28 published landmarks arrive at the intended walkable stop',()=>{
  const w=new World(campus)
  const aliases:Record<string,string>={arena:'arena.point.plaza','arena-north':'arena.point.north','arena-garage':'arena.garage.entry',
    xiyuan:'campus.xy.street',jiaosan:'campus.js.north',huashan:'campus.hs.front'}
  try{
    const routes='arena gate hall no5 library red lake ningyin zijing engineering library-north faculty liuyi chashan teach1 teach2 sixth bamboo yogurt q34 ts13 ts7 cafe xiyuan jiaosan huashan arena-north arena-garage'.split(' ')
    for(const fragment of routes){
      const id=aliases[fragment]??'campus.'+fragment
      enterWorld(w,fragment)
      assert(plane(w.actor.p,w.defs.get(id)!.p)<.32,fragment+' missed '+id+' at '+w.actor.p.join(','))
    }
    const red=w.defs.get('campus.red')!
    w.physics.ensure(red.p)
    const floor=w.physics.support(w.landing(red).p,.28,.34)
    assert.ok(floor?.id.startsWith('surface.architecture-steps-'))
    assert(Math.abs(floor!.y-red.p[1])<.001)
    enterWorld(w,'campus.xy.dining')
    assert(plane(w.actor.p,w.defs.get('campus.xy.dining')!.p)<.32)
  }finally{w.dispose()}
})

test('entry / an interior with the same suffix cannot take over a published campus link',()=>{
  const w=new World(campus)
  try{
    for(const fragment of ['dorm9.hall','hall','dorm9.hall','campus.hall']){
      enterWorld(w,fragment)
      const target=w.defs.get(fragment==='hall'?'campus.hall':fragment)!
      assert(plane(w.actor.p,target.p)<.32,fragment)
      assert(Math.abs(w.actor.p[1]-target.p[1])<.32,fragment)
    }
  }finally{w.dispose()}
})

test('entry / legacy location carries season, minute and yaw into the new clock, and replays',()=>{
  const w=new World(campus)
  try{
    enterWorld(w,'here_-11299_4009_54_2_690')
    assert(plane(w.actor.p,[-1129.9,0,-400.9])<=5.21,JSON.stringify(w.actor.p))
    assert(Math.abs(w.actor.yaw+54*Math.PI/180)<1e-5)
    assert.equal(w.state.weather.season,'autumn')
    assert(Math.abs(w.state.hour-11.5)<.001)
    assert.equal(w.state.weather.cycle?.holdTime,false)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
    w.run({type:'back'})
    assert(plane(w.actor.p,w.defs.get(campus.spawn)!.p)<.32)
  }finally{w.dispose()}
})

test('entry / malformed links, blocked height and outside points cannot warp the player',()=>{
  for(const fragment of ['here_-11299_4009_54_0_690\n','here_99999_0_0_0_900','here_1_1_1_4_900',
    'here_1_1_1_0_0','here_1_1__0_690','here_0_1_0_0_1440','here_'+'0'.repeat(80),'__proto__','constructor'])
    assert.equal(postcard(fragment),undefined)
  const w=new World(campus)
  try{
    const p=[...w.actor.p] as [number,number,number]
    for(const fragment of ['here_-88888_0_0_0_900','constructor','','src/../../x'])enterWorld(w,fragment)
    for(const [x,y,z] of [[p[0],p[1]+68,p[2]],[9000,0,0]]){
      const events=w.run({type:'visit',p:[x,y,z],yaw:0})
      assert(!events.some(e=>e.type==='actor.travelled'))
      assert(plane(w.actor.p,p)<.01)
    }
  }finally{w.dispose()}
})
