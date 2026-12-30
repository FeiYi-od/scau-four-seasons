// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {RoadPlanner} from '../src/systems/roadPlanner'
import {roadLinks} from '../scripts/inspection/sitefit/roadLinks'
import {replayLinks,selectLinks} from '../scripts/inspection/sitefit/roadLinksReplay'
import {roadSources} from '../scripts/inspection/sitefit/roadLinksSupport'

test('Huashan / walk from the south landing of 45 onto both arms of Huashan Road and back',async()=>{
  const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!
  const {links}=roadLinks(new RoadPlanner(s,game.entities),roadSources(),{ids:['1062376773.0']})
  const junction=links.find(r=>r.key==='1062376773.0|613986269.0#0')
  assert(junction)
  const approach=junction.a.arms[0]
  const [x,z]=approach.xz
  const paving=s.levels(x,z).find(p=>p.id.startsWith('surface.hsreal-lower-paving.'))
  assert(paving&&paving.y>s.height(x,z)+.20)
  assert(Math.abs(s.roadHeight(x,z)-paving.y)<.005,'selected soil under the stair landing')
  assert.equal(junction.state,'shared')
  const [result]=await replayLinks(game,[junction])
  assert.equal(result.turns?.length,2)
  for(const {first} of result.turns!){
    assert.equal(first?.stage,'complete')
    assert.equal(first?.air,0)
    assert(first?.forward.reachable&&first.reverse.reachable)
    assert(first.nearest.every(m=>m!==null&&m<.3))
  }
})

test('Huashan / walk from both road arms through the west entrance of 7 and back',async()=>{
  const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!
  const {links}=roadLinks(new RoadPlanner(s,game.entities),roadSources(),{ids:['hs.link.d07.2']})
  const junction=links.find(r=>r.key==='852603770.0|hs.link.d07.2#0')
  assert(junction)
  assert.equal(junction.state,'shared')
  const [result]=await replayLinks(game,[junction])
  assert.deepEqual(result.turns?.map(t=>t.dirs[0]).sort(),[-1,1])
  // Both plans succeeded even when a parked scooter blocked the walk.
  // Require one uninterrupted trip to the spur and back from each arm.
  for(const {first} of result.turns!){
    assert(first)
    assert.deepEqual(first.blockedBy,[])
    assert.equal(first.stage,'complete')
    assert.equal(first.air,0)
    assert(first.forward.reachable&&first.reverse.reachable)
    assert(first.nearest.length&&first.nearest.every(m=>m!==null&&m<.3))
  }
})

test('road links / replay the two approaches without projecting a bridge frame onto a low path',async()=>{
  const game=compile(loadSources('campus'),'campus'),src=roadSources()
  const report=roadLinks(new RoadPlanner(surfaceFor(game)!,game.entities),src,{ids:['188244779.0','884012022.0']})
  const input=JSON.parse(JSON.stringify({world:game.version,base:src.sha256,...report}))
  const choices=['188244779.0|931675664.0#0','871061288.0|884012022.0#0']
  const chosen=selectLinks(game,input,choices,src)
  assert.throws(()=>selectLinks(game,{...input,world:'stale'},choices,src),/world/)
  assert.throws(()=>selectLinks(game,input,['missing'],src),/junction/)
  assert.throws(()=>selectLinks(game,input,[choices[0],choices[0]],src),/distinct/)
  const stale=structuredClone(input)
  stale.links.find((r:{key:string})=>r.key===choices[0]).a.xz[1]+=.02
  assert.throws(()=>selectLinks(game,stale,choices,src),/Stale junction/)
  const [side,street]=await replayLinks(game,chosen)
  assert.equal(side.turns?.length,2)
  for(const turn of side.turns!){
    assert.equal(turn.first?.error,'blocked')
    assert.match(turn.first!.blockedBy[0].id,/^surface\.zijing-frame\./)
    assert(turn.back)
  }
  assert.equal(street.turns?.length,2)
  for(const turn of street.turns!){
    assert.equal(turn.first?.stage,'complete')
    assert.equal(turn.first?.air,0)
    assert.deepEqual(turn.first?.blockedBy,[])
    assert(turn.first?.nearest.every(v=>v!==null&&v<.3))
  }
})

test('Huashan / shifted junctions still connect the dorm walks in both directions',async()=>{
  // The old contact coordinates no longer overlap the new ones. Dorm 8
  // now reaches the opposite spur via two staggered turns on the same
  // street. Its 18.93 m connecting strip is sampled in hs2-hall.test.ts.
  // The seventh changed contact (dorm 7) has its own parked-bike test.
  const expected=new Map([
    ['1207094779.0|871201139.0#0',2],
    ['693383718.0|871201139.0#0',2],
    ['614119191.0|865860590.0#0',2],
    ['614119191.0|hs.path.d02-03#0',2],
    ['871201137.0|hs.path.d17-court#0',4],
    ['871201137.0|hs.path.d17-s#0',4]
  ])
  const game=compile(loadSources('campus'),'campus')
  const ids=['871201139.0','614119191.0','871201137.0']
  const {links}=roadLinks(new RoadPlanner(surfaceFor(game)!,game.entities),roadSources(),{ids})
  const chosen=links.filter(r=>expected.has(r.key))
  assert.deepEqual(new Set(chosen.map(r=>r.key)),new Set(expected.keys()))
  for(const row of await replayLinks(game,chosen)){
    assert.equal(row.state,'shared',row.key)
    assert.equal(row.turns?.length,expected.get(row.key),row.key)
    for(const {first} of row.turns!){
      assert(first,row.key)
      assert.equal(first.stage,'complete',row.key)
      assert.equal(first.air,0,row.key)
      assert(first.forward.reachable&&first.reverse.reachable,row.key)
      assert(first.nearest.length&&first.nearest.every(m=>m!==null&&m<.3),row.key)
    }
  }
})
