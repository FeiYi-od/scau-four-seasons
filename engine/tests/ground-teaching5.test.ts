// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {groundCourses} from '../src/view/grounds/lanes'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,relief=s.layers!.relief!
const west='b605f66b80d689f3',south='6a014eaeda065c35',fine='ea33fa1ba04080a2'

test('Runhua / keep both sides of the original curb with ground and expose fitted child addresses',()=>{
  const read=geometryReader(def)
  for(const [page,chunk,sourceFace]of [[west,8,251],[west,15,340],[south,4,236],[south,9,52]] as const){
    const fan=relief.fan(page,chunk)!
    const panel=approachPanels(relief,page,chunk)!.get(sourceFace)!
    assert.equal(panel.placement.recipe,'tools/terrain_survey/teaching5_bed.py#fit_bed')
    assert.equal(panel.placement.status,'fitted')
    for(const child of [0,panel.added]){
      const result=read({schema:1,face:{page,chunk,sourceFace,child}})
      assert(result.available&&result.selected?.structural)
      assert.equal(result.selected.tile.sourceFace,sourceFace)
      assert.equal(result.selected.tile.child,child)
    }
    const changed=structuredClone(fan)
    changed[7].find(row=>row[0]===sourceFace)![2][1]++
    assert.throws(()=>bedPanels(changed),/Stale paving bed/)
  }
  assert(groundCourses(relief.spec.entries,relief)(fine,1)?.includes(39))
})

test('Runhua / test the wedge through its full width and both sides of the lawn and stone seam',()=>{
  const skin=skins([687,-274,725,-251],-14,-8)
  const check=(x:number,z:number)=>{
    const y=skin(x,z,c=>c>>>8===0xaeaa99||c===0x99b76104)
    const h=s.height(x,z)
    assert(Math.abs(y-h)<.026,[x,z,y,h].join(' '))
  }
  // These two spots originally put feet 714.7 mm above grass and
  // 293.5 mm below the plaza, although each had just one live support.
  // Include the shared north corner and the other side of the old crop.
  check(722,-270)
  for(let x=719.6;x<=724;x+=.1)for(let z=-272.4;z<=-268;z+=.1)check(x,z)
  check(718,-266)
  check(724,-255.5)
  for(let i=1;i<20;i++)for(let j=1;j<20-i;j++)
    check(688.6+.1*(i+j)/20,-255.6-(3.9*i+3.1*j)/20)
  for(let x=690;x<724;x+=.125)for(let z=-254.4;z<=-252.9;z+=.125)check(x,z)
  for(let x=714.5;x<=723;x+=.125)for(let z=-268;z<-256;z+=.125)check(x,z)
})

test('Runhua / the old projected curb no longer stops the player, the facade remains solid',async()=>{
  await ready()
  const w=new World(def,true)
  const at=(x:number,z:number):Vec=>[x,s.height(x,z),z]
  try{
    for(const [x1,z1,x2,z2]of [
      [677,-267.8,678.6,-267.8],[677,-264.2,678.6,-264.2],[677,-271.7,678.6,-271.7],
      [687.88,-257.15,688.97,-257.15],[688.8,-254.2,688.35,-258.3]
    ]){
      const a=at(x1,z1),b=at(x2,z2)
      for(const [from,to]of [[a,b],[b,a]]){
        const run=traverse(w,from,to)
        assert.equal(run.stage,'complete',JSON.stringify([from,to,run.error,run.end]))
        assert.equal(run.air,0)
        assert(run.rise<.025)
      }
    }
    const wall=traverse(w,at(687.88,-259.3),at(689.7,-259.3))
    assert.equal(wall.error,'blocked')
    assert(wall.blockedBy.some(row=>row.id==='surface.wall-urban.21.-9'))
  }finally{w.dispose()}
})
