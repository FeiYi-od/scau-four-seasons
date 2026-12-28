// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {pavingAdditions} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'
import {alignJoints} from '../src/view/joints'
import {groundCourses} from '../src/view/grounds/lanes'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!,relief=s.layers!.relief!
const west='2f8d169b3efd43a5',east='a934f986fa240438',fine='2d26728a06e834c8'
const recipe='tools/terrain_survey/arena_plaza.py#fit_plaza'

test('Arena plaza / the four floating finishes meet the walk bed without lowering the bridge',()=>{
  const skin=skins([-82,566,76,614],-5,2)
  const stone=(v:number)=>v===0xaeaa9900||v>=0xaeaa9964&&v<=0xaeaa9967
  const lawn=(v:number)=>v===0x99b76104||v===0x89936f09
  for(const [x,z,y] of [[-52,573,-.965],[-57,574,-1.165],[-78,576.5,-3.06],[0,593,-1.025]]){
    assert(Math.abs(s.height(x,z)-y)<.0001)
    assert(Math.abs(skin(x,z,stone)-y)<.012,[x,z].join(','))
  }
  // The old parent starts at weight 100. The new corner at the grass
  // edge must carry the interpolated weight, not a copy of that corner.
  assert(Math.abs(skin(0,593,v=>v===0xaeaa9966)-s.height(0,593))<.002)
  assert(Math.abs(skin(-8,592,stone)-s.height(-8,592))<.025)
  // Opposing swatches share their original XZ edge, including the
  // planted tip whose earlier stone sat 63 mm below the old lawn.
  for(const [x,z]of [[-78,576.5],[-13.3,593],[-12,593],[0,593]]){
    assert(Math.abs(skin(x,z,stone)-skin(x,z,lawn))<.002,[x,z].join(','))
  }
  const deck=s.levels(72,610.5).find(level=>level.id.startsWith('surface.deck.'))
  assert(deck&&deck.y-s.height(72,610.5)>5)
  assert(Math.abs(skin(72,610.5,v=>v===0x797b7705)-deck.y)<.003)
})

test('Arena plaza / retain the full corner masks, source addresses and child ownership',()=>{
  const read=geometryReader(world),pages=new SpatialPages(world.atlas!,'.')
  for(const [page,chunk,sourceFace] of [[west,8,61],[west,16,154],[east,3,181],[fine,0,11]] as const){
    const record=relief.fan(page,chunk)!
    assert(record)
    const block=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]
    assert(block.ink instanceof Uint8Array)
    // The planted weights come from siteFit, after the original WSP is read.
    const p=block.position.slice(),ink=block.ink.slice(),[,x,y,z,q]=block.part
    s.layers?.elevation?.adjust(page,block.fragment,p)
    s.layers?.cuts?.render(page,chunk,block.fragment,p)
    s.layers?.roadbed?.render(page,chunk,block.fragment,p)
    alignJoints(s.shape.joins,p,x,y,z,q)
    s.layers?.fit?.render(page,chunk,block.fragment,p,ink)
    assert.deepEqual(pavingAdditions(record,ink)?.get(sourceFace),{recipe})
    const piece=approachPanels(relief,page,chunk)!.get(sourceFace)!
    assert.equal(piece.placement.way,undefined)
    for(const child of new Set([0,piece.added])){
      const hit=read({schema:1,face:{page,chunk,sourceFace,child}})
      assert(hit.available&&hit.selected?.structural)
      assert.equal(hit.selected.placement?.recipe,recipe)
      assert.equal(hit.selected.tile.child,child)
    }
    ink[sourceFace*12+11]^=1
    assert.throws(()=>pavingAdditions(record,ink),/Changed paving bed weight/)
    const bad=structuredClone(record)
    bad[7].find(([id])=>id===sourceFace)![2][1]++
    assert.throws(()=>pavingAdditions(bad),/Stale paving bed/)
  }
})

test('Arena plaza / only a signed plaza retains the small L1 joins at distance',()=>{
  const keep=groundCourses(undefined,relief)
  for(const [page,chunks] of [[fine,[0,9,10]],['55c2f347a3af042d',[19]],['c64a4bd15cb23dc8',[14]],
    ['e21960288486c5a8',[18]],['ef8652b8a390df06',[0]]] as const){
    for(const part of chunks)assert(keep(page,1)?.includes(part))
    assert(!groundCourses()(page,1))
    assert(!keep(page,2))
  }
  assert(!groundCourses(undefined,{fan:()=>undefined})(fine,1))
  assert.throws(()=>groundCourses(undefined,{fan:(p,c)=>p===west?relief.fan(p,c):undefined}),/Incomplete arena forecourt/)
})
