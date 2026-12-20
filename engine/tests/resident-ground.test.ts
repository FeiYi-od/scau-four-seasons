// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
await ready()
test('a restored road still supports the first step when the last run unloaded that tile',()=>{
  const w=new World(compile(loadSources('campus'),'campus'))
  try{
    w.run({type:'travel',id:'campus.library'});w.advance(23)
    const start=w.save()
    for(let i=0;i<16;i++){
      w.load(start)
      w.run({type:'look',yaw:i*Math.PI/8,pitch:-.085})
      const floor=w.physics.support(w.actor.p,.02,.04)
      assert(floor&&Math.abs(floor.y-w.actor.p[1])<.025)
      assert(w.actor.grounded,'lost support on heading '+i)
      const id=i%3===0?'fleet.yellow':'fleet.blue'
      assert(!w.run({type:'summon',id}).some(f=>f.type==='command.rejected'))
      w.advance(9);w.run({type:'ride',id})
      w.advance((w.actor.transition?.duration??0)+4)
      assert.equal(w.actor.riding,id)
      w.run({type:'move',forward:1,right:0});w.advance(380)
    }
  }finally{w.dispose()}
})
