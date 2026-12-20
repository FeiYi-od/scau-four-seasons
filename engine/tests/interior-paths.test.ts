// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {dist,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import evidence from '../scripts/campus/interior-paths.source.json'

const def=compile(loadSources('campus'),'campus')
const paths=def.paths.filter(p=>def.index[p.id].pack==='campus.interiors.paths')

test('interior paths / surveyed floors, anchors and terrace branch remain linked to the same assets',()=>{
  const anchors=new Map(def.entities.filter(e=>e.anchor?.travel).map(e=>[e.id,e.p]))
  for(const [id,digest] of Object.entries(evidence.assets))assert.equal(def.models[id].sha256,digest,id)
  assert.equal(paths.length,11)
  for(const p of paths){
    assert(p.walkOnly&&p.destination&&p.site)
    assert(dist(p.points.at(-1)!,anchors.get(p.destination)!)<.05,p.id)
  }
  const points=(id:string)=>paths.find(p=>p.destination===id)!.points
  const dorm=points('dorm9.balcony')
  assert.deepEqual(dorm,evidence.dorm9.slice(1))
  assert(plane(dorm[0],anchors.get('dorm9.south')!)<.35)
  const roof=points('east.roof'),branch=evidence.east.roof
  assert.equal(branch.status,'game-addition')
  assert.deepEqual(roof.slice(-branch.route.length),branch.route)
  assert.deepEqual(roof.at(-branch.route.length-1),evidence.east.upstairs[branch.branch])
  for(const stops of [
    ['dorm9.lobby','dorm9.hall','dorm9.room','dorm9.balcony'],
    ['east.landing','east.corridor','east.door','east.room'],['ts13.entry','ts13.aisle']
  ])for(let i=1;i<stops.length;i++){
    const prefix=points(stops[i-1])
    assert.deepEqual(points(stops[i]).slice(0,prefix.length),prefix)
  }
})

test('interior paths / return to a doorway follows the deck instead of the road beneath it',async()=>{
  await ready()
  const w=new World(def)
  try{
    w.run({type:'travel',id:'dorm9.balcony'},'agent')
    w.advance(27)
    const plan=w.space.navigation.to('dorm9.south')
    assert(plan.reachable&&!plan.approach)
    assert(dist(plan.points.at(-1)!,w.position('dorm9.south'))<.05)
    const end=plan.points.slice(-4)
    for(const p of end){
      assert.equal(w.physics.support(p,.15,.15)?.id,'dorm9.path')
      assert(!w.physics.standBlocker(p,['player']))
    }
  }finally{w.dispose()}
})
