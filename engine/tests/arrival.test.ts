// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {startupMeter} from '../src/app/arrival'

test('only verified first-frame assets and assembled models advance the loading meter',()=>{
  const values:number[]=[]
  const meter=startupMeter({small:{bytes:1},large:{bytes:7},deferred:{bytes:512}},['small','small','large'],2,v=>values.push(v))
  meter.decoded('deferred')
  meter.decoded('small')
  meter.decoded('small')
  meter.assembled()
  meter.decoded('large')
  meter.assembled()
  meter.assembled()
  assert.deepEqual(values,[15,22,71,78])
})
test('maps without GLBs still complete the same loading phase',()=>{
  const values:number[]=[]
  const meter=startupMeter({world:{bytes:3}},['world'],0,v=>values.push(v))
  meter.decoded('world')
  assert.deepEqual(values,[78])
})
