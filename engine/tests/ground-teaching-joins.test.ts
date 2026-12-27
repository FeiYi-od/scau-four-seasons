// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {rimReplacement,type RimBlock} from '../src/content/groundRims'
import {teachingJoins} from '../src/content/teachingJoins'
import {finishRims} from '../src/view/grounds/groundRims'

const north='392b4363ceab0055',west='16ab5ab8b30be437'
const join='tools/terrain_survey/teaching_joins.py#close'
const additive='tools/terrain_survey/ground_rims.py#compile_rims'
// The northern lip with its own parent, half-millimetre lattice and paint.
const block:RimBlock=[north,62,52409,470,470,500,[[179,179,4097437685,[
  2494,-3984,-17616,800,-3842,-14400,2460,-3874,-14915,
  2494,-3984,-17616,2460,-3874,-14915,2460,-3874,-14914
]]]]

test('Teaching entrance / bound original and child positions, pitch, parent and colour',()=>{
  const p=new Int16Array(9*470),ink=new Uint8Array(12*470)
  p.set([2493,-3984,-17616,800,-3842,-14400,2460,-3874,-14915],9*179)
  ink.set([168,125,107,0,168,125,107,0,168,125,107,0],12*179)
  const run=()=>finishRims(block,52409,[470,-665,6,-104,.0005,0],p,ink)
  const {parents,position,ink:paint}=run()
  assert.deepEqual(parents,Uint32Array.of(179))
  assert.deepEqual(position.slice(-18),Int16Array.from(block[6][0][3]))
  assert.deepEqual(paint.slice(-12),ink.slice(179*12,180*12))
  assert.deepEqual(position.slice(179*9,180*9),Int16Array.from(Array(3).fill([2493,-3984,-17616]).flat()))
  assert.equal(rimReplacement(block)?.cut(178),false)
  assert.equal(teachingJoins(block)?.recipe(179,0,179),join)
  for(const a of [p,ink]){
    const i=179*(a===p?9:12)
    a[i]++
    assert.throws(run,/Stale ground opening/)
    a[i]--
  }
  for(const field of [2,3,4,5] as const){
    const changed=structuredClone(block)
    changed[field]++
    assert.throws(()=>rimReplacement(changed),/Unverified teaching/)
  }
  const changed=structuredClone(block)
  changed[6][0][3][0]++
  assert.throws(()=>rimReplacement(changed),/Unverified teaching/)
})

test('Teaching entrance / legacy strips keep their own recipe and do not retire unrelated parents',()=>{
  const raw=gunzipSync(readFileSync('public/campus/relief.bin.gz'))
  const header=JSON.parse(raw.subarray(4,4+raw.readUInt32LE(0)).toString())
  const blocks:RimBlock[]=header.relief.groundEdges.rims
  const bank=blocks.find(r=>r[0]===west&&r[1]===26)!
  const entries=blocks.filter(b=>teachingJoins(b))
  const changed=structuredClone(bank)
  changed[6][0][3][0]++
  assert.throws(()=>rimReplacement(changed),/Unverified teaching/)
  if(!bank[6].some(([i])=>i===208)){
    assert.deepEqual(bank[6].map(([i])=>i),[206,213,216])
    assert.equal(entries.length,0)
    assert.equal(rimReplacement(bank),undefined)
    return
  }
  assert.equal(entries.length,6)
  let retired=0,original=0,joined=0,street=0
  for(const b of entries){
    const {cut,recipe}=teachingJoins(b)!
    for(const [i,parent,,positions] of b[6]){
      if(cut(parent))retired++
      for(let j=0;j<positions.length/9;j++){
        if(recipe(parent,j,i)===join)joined++
        else if(recipe(parent,j,i)==='tools/terrain_survey/profile_courses.py#close'){
          assert.deepEqual([b[0],b[1],i,parent,cut(parent)],[north,31,4,4,false])
          street++
        }else original++
      }
    }
  }
  const streetBlock=entries.find(b=>b[0]===north&&b[1]===31)!
  assert.equal(street,8)
  const independent=structuredClone(streetBlock)
  independent[6]=independent[6].filter(r=>r[1]!==4)
  assert(teachingJoins(independent)?.cut(31))
  const prior=structuredClone(streetBlock)
  prior[6]=prior[6].filter(r=>[4,36,37].includes(r[1]))
  assert.equal(teachingJoins(prior),undefined)
  const altered=structuredClone(streetBlock)
  altered[6][0][3][0]++
  assert.throws(()=>teachingJoins(altered),/Unverified teaching/)
  assert.equal(retired,29)
  assert.equal(original,57)
  assert.equal(joined,66)
  const mixed=teachingJoins(bank)!
  assert.equal(mixed.cut(213),false)
  assert.equal(mixed.recipe(216,9,216),additive)
  assert.equal(mixed.recipe(216,10,216),join)
})
