// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {digest} from '../../../src/authoring/storage'
import type {GradedPart} from '../../../src/content/relief'

const prior='ed8f2e896bf31da120e64e6e92c17cd3b95ae7b106ae285cff102fcdf3efd8c6'
const joined='253f36e238f3721432bcec0732bddd2556cc91af57bd70faaf88bd6f5e97c307'

// The return replaces four vertical adjustments with five XYZ joints.
// Vertex 1851 was still at its original height. The other four retain
// their old source XYZ in the seam table. Recheck the whole pre-join
// grade, including the rows untouched by the seam, for either packet.
export function priorObservatoryGrade(part:GradedPart):GradedPart{
  if(!('weld' in part)){
    assert.equal(digest(part),prior,'Unverified observatory apron')
    return part
  }
  assert.equal(digest(part),joined,'Unverified observatory return')
  const {weld,...base}=part
  assert(weld?.length===5)
  const levels=[10321,10218,10091,9969]
  const rows=base.rows.slice()
  for(const [k,level] of levels.entries()){
    const [id,x,y,z]=weld[k+1]
    rows.push([id,x,y,z,level])
  }
  rows.sort((a,b)=>a[0]-b[0])
  const restored={...base,rows}
  assert.equal(digest(restored),prior,'Changed observatory apron')
  return restored
}
