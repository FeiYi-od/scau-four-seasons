// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {simulationKey} from '../src/content/compatibility'
import {loadSources} from '../src/content/load'
import {exactArrival,linkedEntrances,matchesPlace,placeMatcher} from '../src/content/places'
import {surfaceFor} from '../src/content/surface'
import {mapModels} from '../src/adapters/mapModels'
import {catalog} from '../scripts/inspection/library/catalog'
import {searchLibrary} from '../src/adapters/mapLibrary'
import {dist,look} from '../src/kernel/math'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {planTransfer} from '../src/systems/transfer'
import {beforeArt} from './fixtures/preArt'

await ready()
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!
const ids=['entry','gallery','court','terrace'].map(k=>'district.art24.'+k)
const plot='campus.plot.613986253'

test('LS-027 / one replacement, four playable arrivals, source register and real bench parts',()=>{
  const host=d.entities.find(e=>e.id===plot)!
  assert.deepEqual(host.plot!.entries,ids)
  const defs=new Map(d.entities.map(e=>[e.id,e]))
  const linked=linkedEntrances(host,defs)
  assert.deepEqual(linked.map(e=>e.id),ids)
  assert.equal(linked[0].anchor?.shortLabel,'东侧正门')
  const renamed={...d,entities:d.entities.map(e=>e.id===ids[0]?{...e,anchor:{...e.anchor!,shortLabel:'正门'}}:e)}
  assert.equal(simulationKey(d),simulationKey(renamed))
  for(const query of ['艺术学院','24 号楼','二十四号楼','LS027','粤汉路正门','艺术学院正门']){
    assert.deepEqual(linked.filter(exactArrival(query)).map(e=>e.id),[ids[0]])
  }
  assert.deepEqual(linked.filter(exactArrival('艺术学院中庭')).map(e=>e.id),[ids[2]])
  defs.delete(ids[1])
  assert.deepEqual(linkedEntrances(host,defs).map(e=>e.id),[ids[0],...ids.slice(2)])
  assert.equal(d.entities.filter(e=>e.view?.asset==='art24').length,1)
  const site=mapModels(d,{schema:1,layer:'sites',id:'LS-027'})
  assert(site.available)
  assert.deepEqual(site.items.map(r=>r.id),['history-art-college-24'])
  const library=catalog(d,'.','art24')
  const parts=searchLibrary(library,d,{schema:1,layer:'sources',asset:'art24',floor:1,role:'seat'})
  const seats=d.entities.filter(e=>e.id.startsWith('district.art24.bench.'))
  assert.equal(seats.flatMap(e=>e.seat!.slots).length,7)
  assert.deepEqual(new Set(seats.flatMap(e=>e.seat!.slots.map(q=>q.source))),new Set(parts.items.map(q=>q.id)))
  const cut=s.layers!.cuts!.sites.find(c=>c.asset==='art24')!
  assert.equal(cut.retainRootSplits,true)
  assert.equal(cut.trees!.length,1)
  assert.equal(cut.trees![0][0],12694)
  assert.deepEqual([...s.trees.slice(12694*6,12694*6+3)].map(v=>Math.round(v*100)),cut.trees![0].slice(4))
  // The older film reconstruction had a second court 337 mm above
  // this landing. Check the entire approach even below the signed deck.
  for(let x=-600;x>=-638;x-=.5){
    const levels=s.levels(x,-263.15)
    assert(!levels.some(l=>l.id.startsWith('surface.hs2-east-art-')),JSON.stringify({x,levels}))
  }
  // The closed parts must not leak fake lobby or basement supports.
  for(const [x,z] of [[-644.8,-271.24],[-645,-241],[-626.8,-275.06],[-619.6,-271.24]]){
    const levels=s.levels(x,z)
    assert(!levels.some(l=>l.id.includes('art24-floor')),JSON.stringify(levels))
    assert(!levels.some(l=>l.id.includes('613986253')&&!l.id.includes('art24-')))
  }
})

test('LS-027 / names, travel, unobstructed landing and every directed route',()=>{
  const w=new World(d)
  try{
    for(const name of ['艺术学院','二十四号楼','24号楼','陈瑞球林满珍伉俪大楼','LS-027'])
      assert(matchesPlace(d,w.defs.get(ids[0])!,placeMatcher(name)),name)
    for(const start of [d.spawn,...ids]){
      if(start!==d.spawn){
        assert(w.run({type:'travel',id:start},'agent').some(e=>e.type==='actor.travelled'))
        w.advance(40)
        assert(dist(w.actor.p,w.position(start))<.04&&w.actor.grounded,start)
        assert.match(w.physics.support(w.actor.p)!.id,/^surface\.art24-/)
        assert(!w.physics.standBlocker(w.actor.p,['player']))
      }
      for(const id of ids)if(id!==start){
        const route=w.space.route({id},'walk')
        assert(route.reachable&&route.arrival&&dist(route.arrival,w.position(id))<.01,start+' → '+id)
        if(start===ids[0]&&id===ids[3])assert(route.points.some(q=>q[1]>8&&q[0]>-619))
      }
    }
  }finally{w.dispose()}
})

test('LS-027 / both benches, sit, reload and stand at all seven places',()=>{
  const w=new World(d,true),empty=w.save()
  try{
    for(const e of d.entities.filter(q=>q.id.startsWith('district.art24.bench.')))for(const slot of e.seat!.slots){
      w.load(empty)
      const id=e.id+'.'+slot.id,seat=w.seats.resolve(id)!
      w.physics.ensure(seat.p)
      const a=planTransfer(w.physics,{p:seat.p,yaw:seat.yaw,pitch:0},'stand',seat.host,id,seat.p,seat.yaw)
      assert(a,id)
      w.run({type:'visit',p:a.walk,yaw:look(a.walk,seat.p)},'agent')
      w.advance(18)
      w.run({type:'sit',id},'agent')
      w.advance(190)
      assert.equal(w.actor.seated?.slot,id)
      assert.equal(w.resume(w.save()),'exact')
      w.run({type:'stand'},'agent')
      w.advance(180)
      assert(!w.actor.seated&&!w.actor.transition&&w.actor.grounded,id)
    }
  }finally{w.dispose()}
})

test('LS-027 / only the signed site and its exact predecessor can extend previous approvals',()=>{
  const inputs=loadSources('campus')
  const rule=inputs.find(i=>i.atlas)!.upgrades!.find(r=>r.district?.asset==='art24')!
  assert.deepEqual(rule.from,[beforeArt])
  const sites=d.upgrades!.filter(r=>r.from.includes(beforeArt))
  assert.equal(sites.length,1)
  assert(!sites[0].relief&&!sites[0].repark)
  const previous=rule.district!.previousRelief
  rule.district!.previousRelief='e'.repeat(64)
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-district/)
  rule.district!.previousRelief=previous
  rule.from=['f'.repeat(64)]
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-district/)
})
