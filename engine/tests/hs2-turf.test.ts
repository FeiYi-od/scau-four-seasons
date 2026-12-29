// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {bedHuashanTurf} from '../src/view/grounds/hs2Turf'
import seams from '../src/view/grounds/hs2Turf.json'

test('Huashan / the half-mm turf keys cover the pool drive and only lower the surveyed lawn layer',()=>{
  // The pool gate, old stair apron and upper bend extend beyond the
  // original campus window. Decode their coordinates in half-mm units.
  let key=0,gate=false,apron=false,bend=false
  for(const [step,from,to] of seams){
    assert(step>0&&to<from)
    key+=step
    const x=Math.floor(key/2**20)/2000-1363,z=(key%2**20)/2000-600
    if(x< -1350){
      if(z< -170)gate=true
      else if(z> -80)bend=true
      else apron=true
    }
    // One matching vertex, a different grade at the same XZ and a
    // coincident vertex with the wrong finish. Millimetre fragments
    // must round a half-mm limit down, never up towards the pavement.
    for(const units of [1,2]){
      const p=new Int16Array([0,0,0, 0,1,0, 0,0,0])
      const ink=new Uint8Array([153,183,97,4, 153,183,97,4, 153,183,97,0])
      bedHuashanTurf(p,ink,x,from/2000,z,units/2000)
      assert.deepEqual([...p],[0,Math.floor((to-from)/units),0, 0,1,0, 0,0,0],x+','+z)
    }
  }
  assert(gate&&apron&&bend,'missing pool drive turf')
})
