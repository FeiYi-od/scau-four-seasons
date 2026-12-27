// SPDX-License-Identifier: MIT
// Adapted from yc5991, scau-wushan #54 (2b91ba37). See ../bag/NOTICE.md.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {bagRules,newDay,withinReach} from '../bag/campusBag'
import * as inventory from '../inventory/inventory'
const {dayAction,restock}=bagRules(inventory)

test('campus bag / navigate with authored entrances, basement pin and campus clock',async()=>{
  await ready()
  const w=new World(compile(loadSources('campus'),'campus'))
  try{
    w.step()
    const start=w.save(),day=newDay()
    assert.equal(day.stashes.length,19)
    for(const site of day.stashes){
      w.load(start)
      const id=site.anchor??'navigation.pin'
      if(!site.anchor)w.run({type:'pin',p:site.p})
      assert.ok(w.space.route({id}).reachable,site.name)
      if(site.anchor){
        assert.ok(w.space.route({id},'travel').allowed,site.name)
        w.run({type:'travel',id})
        w.advance(12)
        assert.ok(withinReach(w,site),site.name)
        if(site.anchor==='huashan.bridge'){
          dayAction(day,'gather','',site)
          assert.equal(day.bag.camera,1)
          assert.equal(day.bag.film,2)
          const id=w.tools.find(e=>e.grip?.tool==='camera')!.id
          w.run({type:'equip',id});w.advance(26)
          assert.equal(w.actor.held,id)
          w.run({type:'aim',raised:true});w.advance(32)
          assert(w.run({type:'activate'}).some(e=>e.type==='camera.captured'))
          w.run({type:'drop'});w.advance(24)
          assert.equal(w.actor.held,null)
        }
      }else{
        assert.equal(w.actor.destination,'navigation.pin')
        assert.equal(withinReach(w,site),false)
      }
    }
    w.load(start)
    delete day.stashes[0].items.bar
    w.run({type:'time',hour:23.9999999})
    const events=w.run({type:'cycle',pace:'fast'})
    assert.equal(restock(day,events),1)
    assert.equal(day.stashes[0].items.bar,1)
  }finally{w.dispose()}
})
