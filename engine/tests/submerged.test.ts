// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pool,move} from './pool'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {dist} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'

await ready()

for(const round of [true,false])for(const depth of [1.98,2.98])for(const lob of [true,false]){
  test('water grip / '+(round?'sphere':'cuboid')+' / '+depth+' m / '+(lob?'throw':'release'),()=>{
    const def=pool(round),w=new World(def)
    try{
      const prop=w.defs.get('load')!,a=w.actor,pos=()=>w.position('load')
      w.advance(18);w.run({type:'grab',id:'load'});w.advance(80)
      assert.equal(a.held,'load')
      w.run(move(1));w.advance(228)
      w.run(move(0));w.advance(195)
      assert(a.water?.swimming&&!a.water.submerged)
      assert(pos()[1]>.075)
      let gap=0,step=0
      w.request(move(.56,-1))
      for(let i=0;i<230&&(a.water?.depth??0)<depth;i++){
        const at=pos()
        w.step()
        gap=Math.max(gap,dist(pos(),w.carryPoint(prop)))
        step=Math.max(step,dist(pos(),at))
      }
      assert(a.water?.submerged&&a.water.depth>=depth)
      assert.equal(a.held,'load')
      assert(gap<.115&&step<.052,JSON.stringify({gap,step}))
      assert(pos()[1]<-.48&&pos()[1]-a.p[1]<1.4)
      if(depth>2.5){
        w.run(move(0,-1));w.advance(90)
        assert(a.grounded)
        const stored=JSON.parse(JSON.stringify(w.save()))
        w.load(stored)
        assert.equal(w.actor.held,'load')
        assert(dist(pos(),w.carryPoint(prop))<.036)
      }
      const under=pos()
      w.run(lob?{type:'throw',charge:.19}:{type:'drop'})
      assert.equal(w.actor.held,null)
      w.run(move(0,1));w.advance(32)
      assert(pos()[1]>under[1])
      w.advance(385)
      assert(!w.actor.water?.submerged&&w.actor.water?.swimming)
      assert(pos()[1]>-.035&&pos()[1]<.22)
      const rows=w.events.since(0).events
      assert(!rows.some(e=>['command.rejected','actor.recovered','grip.lost'].includes(e.type)))
      if(depth<2.5)assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    }finally{w.dispose()}
  })
}
