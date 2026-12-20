// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SiteCuts,type Renewal,type SiteCut} from '../src/content/siteCuts'
import type {Page,ContactRow} from '../src/content/surface'

const page='b0788cc09005782e',hash='8'.repeat(64)
const pages=[[0,0,0,49,0,0,0,1,1,1,512,page]] as Page[]
const part={page,chunk:3,fragment:9,faces:4,lower:[]}
const old:SiteCut={site:'dorm9',asset:'dorm9',sha256:hash,physical:[],grid:[],
  render:[{...part,drop:[[1,1]],lower:[[0,1,-3]]}]}
const survey:Renewal={schema:1,geometry:hash,contact:hash,ledger:hash,
  entries:[{row:115,stationSha256:hash,site:'south-xiangyuan'}],
  render:[{...part,drop:[[2,2]]}],physical:[{id:'surface.wall-ground.-19.9',faces:3,drop:[[1,1]]}]}
const rows:ContactRow[]=[[-19,9,'wall-ground',3,-1,1,0,2]]
const geometry=()=>Int16Array.from({length:36},(_,i)=>i)

test('Two source owners share a WSP fragment but never share a retired triangle',()=>{
  const cuts=new SiteCuts([old],pages,survey)
  assert.equal(cuts.sites.length,1)
  assert.equal(cuts.all.length,2)
  const coarse=geometry(),detail=geometry()
  cuts.render(page,3,9,coarse,true)
  cuts.render(page,3,9,detail)
  assert.equal(coarse[1],-3)
  assert.deepEqual(coarse.slice(9,18),geometry().slice(9,18))
  assert.deepEqual([...detail.slice(9,18)],[9,10,11,9,10,11,9,10,11])
  assert.deepEqual(coarse.slice(18),detail.slice(18))
  assert.deepEqual([...coarse.slice(27)],[27,28,29,27,28,29,27,28,29])
  assert.throws(()=>cuts.render(page,3,8,geometry()))
})
test('A survey retirement never impersonates a GLB and cuts only signed physical addresses',()=>{
  const cuts=new SiteCuts([],pages,survey)
  assert.equal(cuts.sites.length,0)
  cuts.mount(new Int16Array(),rows)
  assert.throws(()=>cuts.mount(new Int16Array(),[]))
  const v=Float32Array.from(geometry().slice(0,27))
  const expected=[...v.slice(0,9),...v.slice(18)]
  assert.deepEqual([...cuts.physical(survey.physical[0].id,v)],expected)
  assert.throws(()=>cuts.physical(survey.physical[0].id,new Float32Array(9)))
})
test('Reject overlaps, changes of frame or source, edits and unsurveyed wall namespaces',()=>{
  for(const change of [
    (r:Renewal)=>{r.ledger='bad'},
    (r:Renewal)=>{r.entries.push(r.entries[0])},
    (r:Renewal)=>{r.render[0].drop=[[1,1]]},
    (r:Renewal)=>{r.render[0].drop=[[0,1]]},
    (r:Renewal)=>{r.render[0].fragment++},
    (r:Renewal)=>{r.render[0].lower=[[0,0,1]]},
    (r:Renewal)=>{r.physical[0].id='surface.building.-19.9'},
    (r:Renewal)=>{r.entries=[]},
    (r:Renewal)=>{r.physical[0].drop=[[3,1]]}
  ]){
    const r=structuredClone(survey)
    change(r)
    assert.throws(()=>new SiteCuts([old],pages,r))
  }
})
