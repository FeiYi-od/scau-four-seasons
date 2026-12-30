// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import {walks} from '../scripts/inspection/hs48/traverse'

const stops={
  piaoxiang73:'飘香路北门',heyuan77:'荷园',house15:'15号楼',
  sanjiao89:'三角市便民站',heishan90:'黑山南巷'
}
test('Five district arrivals have live aliases, ground, navigation and walkable approaches in both directions',async()=>{
  await ready()
  const d=compile(loadSources('campus'),'campus')
  const w=new World(d,true)
  try{
    w.advance(30)
    for(const [key,alias] of Object.entries(stops)){
      const id='district.'+key+'.arrival'
      const e=d.entities.find(e=>e.id===id)!
      assert.ok(e.anchor?.travel&&e.anchor.aliases?.includes(alias),id)
      const path=d.paths.find(r=>r.id==='walk.'+id)!
      assert.equal(path.destination,id)
      assert.deepEqual(path.points.at(-1),e.p)
      const route=w.space.route({id},'walk')
      assert.ok(route.reachable&&dist(route.points.at(-1)!,e.p)<.06,id+' route')
      assert.ok(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'),id)
      w.advance(30)
      assert.ok(w.actor.grounded&&dist(w.actor.p,e.p)<.06,id+' landing '+w.actor.p)
      const runs=walks(w,new Map([[key,path.points]]))
      assert.equal(runs.length,2)
      for(const {back,error,events,air,meters} of runs){
        const where=key+(back?' return':' outbound')
        assert.equal(error,'',where+' '+error+' '+events.join(','))
        assert.deepEqual(events,[],where)
        assert.equal(air,0,where)
        assert.ok(meters>.5,where)
      }
    }
  }finally{w.dispose()}
})
