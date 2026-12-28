// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {FanBlock} from '../src/content/relief'
import {stairPaving} from '../src/content/stairPaving'
import {surfaceFor} from '../src/content/surface'
import marks from '../src/content/yanshanRoad.json'

const world=compile(loadSources('campus'),'campus')
const pages=new SpatialPages(world.atlas!,'.')
const layer=surfaceFor(world)!.layers!.relief!
const page='cf5a2af8654481d1'

test('Yanshan / retain source paint and the two original road edges',()=>{
  const old=[8950,-5567,5700,7500,-5527,6300,10400,-5602,6050]
  const patch=[...old,7500,-5527,6300,10375,-5602,6075,10400,-5602,6050,
    10400,-5602,6050,10375,-5602,6075,13250,-5656,5850]
  const record:FanBlock=[page,10,8254,1813,1823,2,[],[[242,old,patch]]]
  const b=pages.blocks(pages.locate({page,chunk:10,sourceFace:242}))[10]
  assert(b.ink instanceof Uint8Array)
  assert(stairPaving(record,b.ink)?.has(242))
  assert.equal(stairPaving([page,10,8254,1813,1823,0,[],[]]),undefined)
  const damaged=b.ink.slice()
  damaged[242*12+3]=4
  assert.throws(()=>stairPaving(record,damaged),/paint/)
  const broken=structuredClone(record)
  broken[7][0][2][17]++
  assert.throws(()=>stairPaving(broken),/mesh/)
  const moved=structuredClone(record)
  moved[2]++
  assert.throws(()=>stairPaving(moved),/Incomplete/)
})

test('Yanshan / query every assembled surface by WSP parent and active child',()=>{
  const inspect=geometryReader(world)
  let count=0,added=0
  for(const [page,chunk,fragment,n,parents]of marks as [string,number,number,number,number[][]][]){
    const b=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    assert(b.ink instanceof Uint8Array)
    assert.equal(b.fragment,fragment)
    assert.equal(b.part[0],n)
    const row=layer.fan(page,chunk)
    const readings=approachPanels(layer,page,chunk)
    if(!row||!stairPaving(row,b.ink)){
      assert.equal(readings,undefined)
      continue
    }
    assert(readings)
    assert.deepEqual([...readings.keys()],parents.map(([face])=>face))
    for(const [sourceFace,panel]of readings){
      assert.equal(panel.placement.way,'188244789.0')
      assert.equal(panel.placement.status,'fitted')
      for(let child=0;child<=panel.added;child++){
        const result=inspect({schema:1,face:{page,chunk,sourceFace,child}})
        assert(result.available&&result.selected)
        assert.deepEqual(result.selected.placement,panel.placement)
        assert.equal(result.selected.tile.child,child)
        assert.equal(result.selected.tile.sourceFace,sourceFace)
      }
      count++
      added+=panel.added
    }
  }
  // Unmodified maps have neither road sheet and keep the old source addresses.
  assert.deepEqual([count,added],count?[5,8]:[0,0])
})
