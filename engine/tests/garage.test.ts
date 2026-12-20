// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'
import {Garage} from '../src/ui/garage'
import type {View} from '../src/view/scene'

await ready()
const campus=compile(loadSources('campus'),'campus')
const phone=(w:World)=>new Garage(w,{} as View)

test('garage / suggestions follow actual parked bodies and moving across campus does not save a preference',t=>{
  const w=new World(campus,true),garage=phone(w)
  t.after(()=>w.dispose())
  w.advance(24)
  const check=(id:string)=>{
    const first=vehicleDirectory(w)({limit:1}).items[0]
    const seen=w.events.seq,at=w.state.tick,placed=w.position(id)
    garage.open()
    assert.equal(garage.current,id)
    assert.equal(first.id,id)
    assert.deepEqual(first.position,placed)
    assert.ok(first.distance<40)
    assert.equal(w.events.seq,seen)
    assert.equal(w.state.tick,at)
  }
  check('fleet.blue')
  w.physics.object('fleet.blue').setEnabled(false)
  garage.open()
  assert.equal(garage.current,'fleet.cycle')
  w.physics.object('fleet.blue').setEnabled(true)
  w.run({type:'debug.place',id:'fleet.blue',p:[112,.9,507]},'debug')
  check('fleet.cycle')
  w.run({type:'travel',id:'errand.west'})
  check('fleet.cart')
  w.run({type:'travel',id:'district.qilin37.entry'})
  check('fleet.stock.152')
})

test('garage / selected model, navigation, boarding, active ride and saved history keep precedence',t=>{
  const w=new World(campus),garage=phone(w)
  t.after(()=>w.dispose())
  w.advance(24)
  const chosen='fleet.yellow',next='fleet.stock.002'
  garage.open(chosen)
  garage.open()
  assert.equal(garage.current,chosen)
  w.run({type:'mark',id:next})
  garage.open()
  assert.equal(garage.current,next)
  w.run({type:'unmark'})
  garage.open()
  assert.equal(garage.current,chosen)
  w.run({type:'summon',id:next})
  w.advance(18)
  w.run({type:'use'})
  assert.equal(w.actor.transition?.host,next)
  garage.open()
  assert.equal(garage.current,next)
  w.advance(w.actor.transition!.duration+3)
  assert.equal(w.actor.riding,next)
  garage.open()
  assert.equal(garage.current,next)
  w.run({type:'use'})
  w.advance(210)
  assert.equal(w.actor.riding,null)
  w.run({type:'travel',id:'errand.west'})
  w.advance(30)
  assert.equal(vehicleDirectory(w)({limit:1}).items[0].id,'fleet.cart')
  if(w.actor.helmet)w.run({type:'stow'})
  assert(!w.actor.destination&&!w.actor.preferred&&!w.actor.helmet)
  w.load(w.save())
  const restored=phone(w)
  restored.open()
  assert.equal(restored.current,next)
})
