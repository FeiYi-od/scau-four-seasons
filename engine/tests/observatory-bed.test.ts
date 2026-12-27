// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {pavingAdditions} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const page='c4d17d1313187fe9',chunk=10,recipe='tools/terrain_survey/observatory_apron.py#fit_bed'
const record=s.layers!.relief!.fan(page,chunk)!

test('Observatory / one seated joint on the two original stone parents with intact outer edges',()=>{
  const read=geometryReader(def),pages=new SpatialPages(def.atlas!,'.')
  const {ink}=pages.blocks(pages.locate({page,chunk,sourceFace:480}))[chunk]
  assert(ink instanceof Uint8Array)
  const edits=pavingAdditions(record,ink)
  assert.deepEqual([...edits!.keys()],[479,480])
  for(const [sourceFace,corner] of [[479,1],[480,0]]){
    const face={page,chunk,sourceFace}
    assert.deepEqual(edits!.get(sourceFace),{recipe})
    const result=read({schema:1,face,limit:1})
    assert(result.available&&result.selected?.structural)
    assert.equal(result.selected.placement?.recipe,recipe)
    assert.deepEqual(result.selected.structural.triangle[corner],[-774.1,10.012,-306.5])
    const [,old,patch]=record[7].find(([id])=>id===sourceFace)!
    const expected=old.slice()
    expected[3*corner+1]-=274
    assert.deepEqual(patch,expected)
  }
  // Old packets have neither parent. One parent alone would open the joint.
  const partial=structuredClone(record)
  partial[7]=partial[7].filter(([i])=>i!==479)
  assert.throws(()=>pavingAdditions(partial),/Stale paving bed/)
  partial[7]=partial[7].filter(([i])=>i!==480)
  assert.equal(pavingAdditions(partial),undefined)
  const bad=ink.slice()
  bad[12*480+11]^=1
  assert.throws(()=>pavingAdditions(record,bad),/Changed paving bed weight/)
})

test('Observatory / walk to and from the right-hand urn beside the original cheek wall',async()=>{
  await ready()
  const world=new World(def,true)
  try{
    for(const [x,z] of [[-773.5,-306.5],[-773.65,-306.95]]){
      const walk=traverse(world,[x,s.height(x,-303),-303],[x,s.height(x,z),z])
      assert.equal(walk.stage,'complete',walk.error)
      assert.equal(walk.air,0)
      assert.deepEqual(walk.blockedBy,[])
      assert.deepEqual(walk.supports,['surface.ground.-25.-10'])
      assert(walk.rise<.012)
    }
  }finally{world.dispose()}
})
