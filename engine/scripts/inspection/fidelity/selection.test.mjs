// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {subset,choose} from './selection.mjs'

test('only the verified face runs are omitted, including boundaries and wide buffers',()=>{
  assert.deepEqual([...subset(6,[[0,1],[2,2],[5,1]])],[3,4,5,12,13,14])
  assert.equal(subset(2,[[0,2]]).length,0)
  const big=subset(22000,[[0,21999]])
  assert.ok(big instanceof Uint32Array)
  assert.deepEqual([...big],[65997,65998,65999])
  for(const mask of [[],[[2,0]],[[6,1]],[[-1,1]],[[2,2],[3,3]],[[5,1],[1,2]]]){
    assert.throws(()=>subset(6,mask))
  }
})
test('the closer mesh does not oscillate at walking speed',()=>{
  assert.equal(choose('delivered',.5,'mid'),null)
  assert.equal(choose('auto',6.3,'mid'),'near')
  assert.equal(choose('auto',7.2,'near'),'near')
  assert.equal(choose('auto',7.2,'mid'),'mid')
  assert.equal(choose('mid',5,'near'),'mid')
  assert.equal(choose('auto',8.2,'near'),'mid')
  assert.equal(choose('auto',36.7,'mid'),'mid')
  assert.equal(choose('auto',36.7,null,false),null)
  assert.equal(choose('auto',39,'mid',false),null)
})
