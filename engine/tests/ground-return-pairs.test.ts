// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {checkRimReturns} from '../scripts/inspection/sitefit/rimReturns'
import {unpack} from '../src/content/surface'
import type {RimBlock} from '../src/content/groundRims'

// Real 1 mm WSP coordinates. The old and corrected pairs have identical
// vertices, number of triangles and sum of unsigned areas.
const a=[-1800,1070,9400],b=[-370,1141,9370],c=[-1800,978,9400],d=[-370,1058,9370]
const block=(...faces:number[][]):RimBlock=>['2950f329a51f6197',15,5791,196,1352,1000,[[1116,91,1481073900,faces.flat()]]]

test('Ground returns / reject the missing lower wedge, independently of winding',()=>{
  assert.throws(()=>checkRimReturns([block(a,c,b,b,d,a)]),/Overlapping ground returns 2950f329a51f6197\/15 .*source 91/)
  assert.throws(()=>checkRimReturns([block(a,b,c,a,d,b)]),/Overlapping ground returns/)
  assert.deepEqual(checkRimReturns([block(a,d,c,b,d,a)]),{sides:2,pairs:1})
  assert.deepEqual(checkRimReturns([block(c,b,a,b,c,d)]),{sides:2,pairs:1})
})

test('Ground returns / separate levels, tapering ends and point contact are valid',()=>{
  const e=[a[0],a[1]+6,a[2]],f=[b[0],b[1]+6,b[2]]
  assert.deepEqual(checkRimReturns([block(a,d,c,b,d,a,e,f,a,b,f,a)]),{sides:4,pairs:6})
  assert.deepEqual(checkRimReturns([block(a,a,b,b,b,b,a,b,[a[0]+1,a[1],a[2]])]),{sides:0,pairs:0})
  assert.deepEqual(checkRimReturns([block(a,b,d),block(a,b,d)]),{sides:2,pairs:0})
})

test('Ground returns / compare across parent changes in one encoded fragment',()=>{
  const first=block(a,b,d)
  first[6].push([1123,92,1481073900,[...a,...c,...b]])
  assert.throws(()=>checkRimReturns([first]),/source 91 .* and 92/)
})

test('Ground returns / all installed original WSP fragments have disjoint side pairs',()=>{
  const {header}=unpack<{relief:{groundEdges:{rims:RimBlock[]}}}>(gunzipSync(readFileSync('public/campus/relief.bin.gz')))
  const {sides,pairs}=checkRimReturns(header.relief.groundEdges.rims)
  assert(sides>0&&pairs>0)
})
