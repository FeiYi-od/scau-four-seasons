// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {foldedPaving} from '../src/content/foldedPaving'

const s=surfaceFor(compile(loadSources('campus'),'campus'))!
const relief=s.layers!.relief!
const plan=relief.spec.groundEdges!
if(Array.isArray(plan)||!plan.folded)throw Error('Missing signed pavement donors')
const bundle=plan.folded,retired=relief.entries!.retiredSides

test('retire only collapsed pavement chords, preserving each live wall in order',()=>{
  let old=0,kept=0,whole=0
  const active=new Set([...s.pages.values()].flat())
  for(const [id,n,faces] of bundle.pages){
    const {row}=retired.get(id)!
    const prior=s.triangles(row,true),next=[]
    assert.equal(prior.length,n*9)
    const removed=new Set(faces.map(([i])=>i))
    old+=n
    for(let i=0;i<n;i++)if(!removed.has(i))next.push(...prior.subarray(i*9,i*9+9))
    if(!next.length){
      assert(!active.has(row),id)
      whole++
    }else{
      assert(active.has(row),id)
      assert.deepEqual(s.triangles(row),new Float32Array(next),id)
      kept+=next.length/9
    }
  }
  assert.deepEqual([bundle.pages.length,old,kept,whole],[30,3060,2992,6])
  assert.deepEqual(retired.get('surface.wall-ground.21.-9')?.drop,[[0,6]])
  assert.deepEqual(retired.get('surface.wall-ground.1.12')?.drop,[[5,2]])
})

test('an unsigned donor edit never discards a neighbouring obstacle',()=>{
  const view=Object.create(s,{layers:{value:{relief:{spec:{groundEdges:{folded:structuredClone(bundle)}}}}}})
  view.layers.relief.spec.groundEdges.folded.pages[0][2][0][0]++
  assert.throws(()=>foldedPaving(view),/Stale paving projections/)
  assert.deepEqual(foldedPaving(Object.create(s,{layers:{value:undefined}})),[])
})
