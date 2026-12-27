// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {pavingAdditions} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const page='bf42f3f3bcc2ba45',chunk=11
const record=s.layers!.relief!.fan(page,chunk)!

test('Qilin 55 / the grass ridge follows the existing crossfall up to the planted lane',()=>{
  const skin=skins([1084,-580,1094,-558],-17,-12)
  const grass=(v:number)=>v===0x99b76104
  const lane=(v:number)=>v>=0xaeaa9964&&v<=0xaeaa9967
  for(const [x,z,y,surface] of [
    [1088,-561.4,-14.959,grass],[1088,-575.48,-15.5554,grass],
    [1089.1,-561.21,-14.17535,lane],[1089.1,-562.7,-14.202,lane]
  ] as const){
    assert(Math.abs(s.height(x,z)-y)<.0001)
    assert(Math.abs(skin(x,z,surface)-y)<.012)
  }
  // Float storage shifts an exact XZ edge by as much as 0.06 mm.
  for(const [x,z] of [[1088.4,-575.3],[1088.4,-571.3],[1092,-575.3]]){
    const u=Math.fround(x),v=Math.fround(z)
    assert(Math.abs(skin(u,v,lane)-skin(u,v,grass))<.001)
  }
})

test('Qilin 55 / the new sheet signs independently alongside the existing 54 frontage',()=>{
  const edits=pavingAdditions(record)!,recipe='tools/terrain_survey/qilin_lane.py#prepare'
  const lane=[...edits.keys()].filter(id=>edits.get(id)?.recipe===recipe)
  assert.equal(lane.length,22)
  assert(edits.get(330)?.recipe.endsWith('/qilin_bank.py#fit_bank'))
  // A root-only query intentionally points to the original WSP triangle.
  const read=geometryReader(def)
  for(const sourceFace of [382,401]){
    const patch=record[7].find(([id])=>id===sourceFace)![2]
    for(const child of [0,patch.length/9-1]){
      const hit=read({schema:1,face:{page,chunk,sourceFace,child},limit:1})
      assert(hit.available&&hit.selected?.structural)
      assert.equal(hit.selected.placement?.recipe,recipe)
      assert.equal(hit.selected.tile.child,child)
    }
  }
  const old=structuredClone(record)
  old[7]=old[7].filter(([id])=>id!==401)
  assert.throws(()=>pavingAdditions(old),/Stale paving bed/)
  old[7]=old[7].filter(([id])=>!lane.includes(id))
  assert.deepEqual(pavingAdditions(old)?.get(330),edits.get(330))
  const drift=structuredClone(record)
  drift[7].find(([id])=>id===382)![2][1]++
  assert.throws(()=>pavingAdditions(drift),/Stale paving bed/)
})

test('Qilin 55 / traverse the actual grass west of the wall and return without a recovery',async()=>{
  await ready()
  const world=new World(def,true)
  try{
    for(const x of [1087.85,1088.4,1089.1]){
      const trip=traverse(world,[x,s.height(x,-561.4),-561.4],[x,s.height(x,-577),-577])
      assert.equal(trip.stage,'complete',trip.error)
      assert.equal(trip.air,0)
      assert.deepEqual(trip.blockedBy,[])
      assert(trip.supports.every(id=>id.startsWith('surface.ground.')))
    }
  }finally{world.dispose()}
})
