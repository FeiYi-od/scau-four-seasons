// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {rimReplacement,type RimBlock} from '../src/content/groundRims'
import {secondEntrance} from '../src/content/teachingJoins'

test('Second teaching entrance / surveyed turf is replaceable, both tread tops and the earlier strip remain',()=>{
  const raw=gunzipSync(readFileSync('public/campus/relief.bin.gz'))
  const header=JSON.parse(raw.subarray(4,4+raw.readUInt32LE(0)).toString())
  const block=(header.relief.groundEdges.rims as RimBlock[]).find(r=>r[0]==='b7ee4a7a8d1382cf'&&r[1]===11)!
  const previous=structuredClone(block)
  previous[6]=previous[6].filter(([id])=>id===1719)
  assert.equal(previous[6].length,1)
  assert.equal(rimReplacement(previous),undefined)
  const changed=structuredClone(block)
  changed[6][0][3][0]++
  assert.throws(()=>rimReplacement(changed),/Unverified second teaching/)
  if(block[6].length===1){
    assert.deepEqual(previous,block)
    return
  }
  const plan=secondEntrance(block)!
  assert.equal(block[6].length,18)
  assert.equal(block[6].filter(([,id])=>plan.cut(id)).length,15)
  for(const [at,id,,coords] of block[6]){
    assert.equal(at,id)
    assert.equal(plan.cut(id),![182,183,1719].includes(id))
    assert.equal(plan.recipe(id),id===1719?'tools/terrain_survey/ground_rims.py#compile_rims':
      'tools/terrain_survey/teach2_entrance.py#close')
    const n=coords.length/9
    if(plan.cut(id))assert.equal(n,id===1716?5:id===807?2:1)
    for(let i=0;i<n*9;i+=9){
      const [x,,z,a,,b,c,,d]=coords.slice(i,i+9)
      const area=(b-z)*(c-x)-(a-x)*(d-z)
      if(id===182||id===183)assert.equal(area===0,true)
      if(plan.cut(id))assert(area>0)
    }
  }
  const missing=structuredClone(block)
  missing[6].splice(3,1)
  assert.throws(()=>rimReplacement(missing),/Unverified second teaching/)
})
