// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {FanBlock} from '../src/content/relief'
import {stairPaving} from '../src/content/stairPaving'
import seals from '../src/content/stairPaving.json'

const world=compile(loadSources('campus'),'campus')
const s=surfaceFor(world)!,pages=new SpatialPages(world.atlas!,'.')
const ribbon=():FanBlock=>['84ee78a3b7b105c5',27,2676,55,55,0,[],[
  [7,[17600,827,0,6000,61,0,17600,822,200],[17600,832,0,6000,61,0,17600,828,200]]
]]

test('Qilin North / use the actual fine-band sidewalk and reject altered vertices and paint',()=>{
  const r=ribbon()
  const b=pages.blocks(pages.locate({page:r[0],chunk:r[1],sourceFace:7}))[27]
  assert(b.ink instanceof Uint8Array)
  assert.deepEqual(Array.from(b.position.slice(63,72)),r[7][0][1])
  assert.equal(stairPaving(r,b.ink)?.size,1)
  const changed=b.ink.slice()
  changed[84]++
  assert.throws(()=>stairPaving(r,changed),/Changed stair approach paint/)
  for(const index of [1,2] as const){
    const next=ribbon()
    next[7][0][index][1]++
    assert.throws(()=>stairPaving(next),/Changed stair approach mesh/)
  }
  const moved=ribbon()
  moved[2]++
  assert.throws(()=>stairPaving(moved),/Incomplete stair approach/)
  const other=ribbon()
  other[1]++
  assert.equal(stairPaving(other),undefined)
})

test('Signed approaches / resolve every original WSP ordinal and the entire active set together',()=>{
  let installed=0,count=0,south=0,paths=0,pathFaces=0
  for(const [page,chunk,fragment,n,panels] of seals as [string,number,number,number,number[][]][]){
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    assert.equal(block.fragment,fragment)
    assert.equal(block.part[0],n)
    assert(block.ink instanceof Uint8Array)
    for(const [i,paint] of panels){
      const swatch=paint===5?[121,123,119,5]:paint===0xaa947a?[170,148,122,0]:[181,173,153,0]
      if(paint===0xaa947a)pathFaces++
      assert.deepEqual(Array.from(block.ink.slice(12*i,12*i+12)),[...swatch,...swatch,...swatch])
      count++
    }
    const record=s.layers?.relief?.fan(page,chunk)
    if(record&&stairPaving(record,block.ink)){
      if(['52fdcd7997f935ef','58f860ed6e6602ea','12afaf359b5a4ddb'].includes(page))south++
      else if(panels.every(([,paint])=>paint===0xaa947a))paths++
      else installed++
      const ids=new Set(panels.map(row=>row[0]))
      const patches=record[7].filter(([i])=>ids.has(i))
      assert.equal(patches.length,ids.size)
      for(const [,old,patch] of patches){
        assert.equal(patch.length%18,9)
        assert.notDeepEqual(patch,old)
      }
    }
  }
  assert.equal(count-pathFaces,197)
  assert.equal(pathFaces,22)
  // Keep earlier complete assemblies readable during a clean rebake.
  assert(installed===0||installed===seals.length-11)
  assert(south===0||(south===7&&installed===seals.length-11))
  assert(paths===0||(paths===4&&south===7))
})

test('Maker 18 south / retain the original curb alignment and stay south of every depot cell',()=>{
  const page='52fdcd7997f935ef',chunk=7
  const b=pages.blocks(pages.locate({page,chunk,sourceFace:317}))[chunk]
  assert.deepEqual(b.part.slice(0,5),[1544,1088,-2,698,.002])
  const record=s.layers?.relief?.fan(page,chunk)
  if(!record||!stairPaving(record))return
  assert.equal(record[7].length,209)
  assert.deepEqual(record[6],[]) // No automatic joins on this source page.
  const ids=new Set(record[7].map(r=>r[0]))
  assert(ids.has(317)&&ids.has(1142))
  assert(!ids.has(279)&&!ids.has(323)&&!ids.has(333))
  for(const [i,old,patch] of record[7]){
    for(const points of [old,patch])
      for(let offset=2;offset<points.length;offset+=3)
        assert(698+.002*points[offset]>=688.25)
    if(b.ink[12*i+3]===4){
      assert.equal(patch.length,9)
      for(let j=0;j<9;j++)
        if(j%3===1)assert(patch[j]<=old[j])
        else assert.equal(patch[j],old[j])
    }
  }
  const bad=structuredClone(record)
  const road=bad[7].find(r=>r[0]===317)!
  road[2][2]=-24000 // Z 650 m, inside the depot
  assert.throws(()=>stairPaving(bad),/Changed stair approach mesh/)
})
