// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {mapComponents} from '../src/adapters/mapComponents'

import {componentSource} from './map-source'
const live=compile(loadSources('campus'),'campus')
const baseline=componentSource(live,['campus.dorm9'],['dorm9'])
const sha256='d828ac8dcda1a907fc8958ce16bbab712ad0f613e6fbacba06f868b0a48b2912'
const dorm9={path:'models/dorm9.glb.gz',sha256,bytes:19256646,rawBytes:51406988,nodes:292,triangles:3309432,instances:1559}
const world={...baseline,models:{...baseline.models,dorm9}}
const point=[902.4156109039895,-.5687517419811339,455.67852637980127]
const glb={node:'taishan-dorm-09.191ec8fe5600630e2111',sourceId:'taishan-dorm-09.8dc2b91c16ba3708b22b',
  primitive:0,ordinal:25,face:81,sha256}

function find(q:object,d:typeof baseline=world){
  const r=mapComponents(d,{schema:1,...q})
  assert.ok(r.available)
  return r
}

test('Dorm 9 / the optional R79 page requires its exact mounted model',()=>{
  const stale={...baseline,models:{...baseline.models,dorm9:{...dorm9,sha256:'1'.repeat(64)}}}
  for(const d of [baseline,stale]){
    const r=find({site:'TS-021'},d)
    assert.equal(r.total,0)
    assert.deepEqual(r.pages,[])
    assert.throws(()=>find({hit:{glb,point}},d),/unlinked-model-pick/)
  }
  const r=find({site:'205502451'})
  assert.equal(r.total,1559)
  assert.deepEqual(r.pages,['taishan-dorm-09'])
  assert.throws(()=>find({site:'205502451',cursor:r.next},baseline),/stale-cursor/)
})

test('Dorm 9 / identify floor, span, and room-scale props before attaching actions',()=>{
  const seats=find({site:'TS-021',floor:3,room:'305',role:'seat'})
  assert.equal(seats.total,4)
  assert.equal(find({site:'TS-021',floor:4,room:'305'}).total,0)
  for(const item of seats.items){
    assert.equal(item.source.room,'305')
    assert.deepEqual(item.source.floors,[3])
    assert.match(item.source.previewHost!,/^dorm9\.room\.chair[1-4]$/)
    assert.equal(item.binding.reason,'source-only')
    assert.deepEqual(item.binding.capabilities,[])
    assert.deepEqual(item.source.contacts,[])
  }
  const cup=find({site:'taishan-dorm-09',query:'305',role:'cup'}).items[0]
  assert.match(cup.name,/保温杯/)
  assert.equal(find({around:{center:cup.id,radius:.1},role:'cup'}).items[0].id,cup.id)
  assert.equal(find({room:'305',role:'computer'}).total,3)
  const top=find({floor:8,site:'TS-021',role:'stair'})
  assert.equal(top.total,2)
  assert.ok(top.items.every(i=>i.source.floors?.join(',')==='7,8'))
})

test('Dorm 9 / resolve one real GPU instance and reject forged or stale hit fields',()=>{
  const item=find({hit:{glb,point}}).items[0]
  assert.equal(item.name,'泰九 · 304 · 墙身及双窗')
  assert.equal(item.id,glb.sourceId)
  assert.equal(item.source.room,'304')
  assert.equal(find({id:item.source.template}).items[0].source.mesh,item.source.mesh)
  assert.equal(find({hit:{glb:{...glb,sourceId:undefined},point}}).items[0].id,item.id)
  for(const patch of [{ordinal:26},{face:648},{primitive:99},{sha256:'other'}]){
    assert.throws(()=>find({hit:{glb:{...glb,...patch},point}}),/unlinked-model-pick/)
  }
  assert.throws(()=>find({hit:{glb,point:[0,0,0]}}),/model-pick-position/)
})

test('Dorm 9 / the installed seats resolve to the actual contacts and capabilities in this pack',()=>{
  assert.equal(live.models.dorm9.sha256,sha256)
  const seats=find({site:'TS-021',floor:3,room:'305',role:'seat'},live)
  assert.equal(seats.total,4)
  for(const item of seats.items){
    const host=live.entities.find(e=>e.id===item.source.previewHost)
    assert.ok(host?.body)
    assert.deepEqual(item.source.contacts,[host.id])
    assert.equal(item.binding.host,host.id)
    assert.equal(item.binding.collision,host.body.shape)
    assert.deepEqual(item.binding.capabilities,host.seat?['sit']:[])
  }
})
