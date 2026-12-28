// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {priorObservatoryGrade} from '../scripts/inspection/relief/observatoryGrade'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'

const campus=compile(loadSources('campus'),'campus')
const parts=surfaceFor(campus)!.layers!.relief!.spec.graded!
const road=parts.find(p=>p.part==='hseast-road_mesh-0')!

test('Observatory / recover all 1,649 signed vertical adjustments without changing the source',()=>{
  const copy=structuredClone(road),original=priorObservatoryGrade(road)
  assert.deepEqual(road,copy)
  assert.equal(original.rows.length,1649)
  assert.equal(original.weld,undefined)
  assert.equal(priorObservatoryGrade(original),original)
  assert.throws(()=>priorObservatoryGrade({...original,rows:original.rows.slice(1)}))
  assert.throws(()=>priorObservatoryGrade({...original,weld:[]}))
  assert.throws(()=>priorObservatoryGrade({...road,sha256:'0'.repeat(64)}))
  const weld=road.weld
  if(weld){
    assert.equal(road.rows.length,1645)
    assert.deepEqual(weld.map(row=>row[0]),[1851,1852,1853,1854,1855])
    copy.weld![1][5]++
    assert.throws(()=>priorObservatoryGrade(copy))
    assert.throws(()=>priorObservatoryGrade({...road,weld:weld.slice(1)}))
  }
})
