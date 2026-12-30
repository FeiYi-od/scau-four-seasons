// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {fitQilinPortal} from '../src/content/qilinPortal'
import type {ContactPage} from '../src/content/surface'

function fixture(){
  const page:ContactPage={key:'surface.wall-ground.13.-6',kind:'wall-ground',length:43,x:0,z:0,offset:0}
  const data=new Float32Array(43*9)
  data.set([437.4,-12.45,-182.3,437.4,-11.87,-182.3,436.05,-12.16,-186.5,
    434.7,-12.44,-190.7,436.05,-11.87,-186.5,436.05,-12.16,-186.5,
    436.05,-11.87,-186.5,434.7,-11.86,-190.7,434.7,-12.44,-190.7],40*9)
  const s={pages:new Map([[1,[page]]]),cell:()=>1,triangles:()=>data}
  const plan:NonNullable<Parameters<typeof fitQilinPortal>[1]>={
    recipes:['tools/terrain_survey/qilin_portal.py#fit'],
    coarse:[[771099,-1193,-1201],[772699,-1210,-1206],[772700,-1186,-1202],[772701,-1195,-1203],
      [774301,-1211,-1205],[774302,-1194,-1203],[775902,-1210,-1206],[775903,-1193,-1203]],
    blocks:[{page:'ee2b5d48a328e41b',chunk:6,fragment:2803,size:960,edits:[
      [954,[121,123,119,5],[-18600,126,-14300,-19950,-68,-18500,-18600,-454,-14300],[-32,-68,-454],0],
      [957,[121,123,119,5],[-21300,-444,-22700,-19950,-68,-18500,-19950,131,-18500],[-444,-68,-44],0],
      [958,[121,123,119,5],[-19950,-68,-18500,-18600,126,-14300,-19950,131,-18500],[-68,-32,-44],0],
      [959,[121,123,119,5],[-19950,131,-18500,-21300,136,-22700,-21300,-444,-22700],[-44,2,-444],0]
    ]}]
  }
  return {s,page,data,plan,changes:new Map<ContactPage,Float32Array>()}
}

test('Qilin / keep the existing wall, move only its three high corners',()=>{
  const {s,page,data,plan,changes}=fixture()
  fitQilinPortal(s,undefined,changes)
  fitQilinPortal(s,{...plan,recipes:[]},changes)
  assert.equal(changes.size,0)
  fitQilinPortal(s,plan,changes)
  const next=changes.get(page)!
  assert.equal(next.length,data.length)
  const moved=Array.from(next.keys()).filter(k=>next[k]!==data[k])
  assert.deepEqual(moved,[40*9+4,41*9+4,42*9+1,42*9+4])
  assert.deepEqual(moved.map(k=>Math.round(next[k]*100)),[-1203,-1204,-1204,-1200])
  assert.throws(()=>fitQilinPortal(s,plan,changes),/portal wall/)
})

test('Qilin / reject a stale, unpaired or support-bearing wall before publishing',()=>{
  const {s,page,data,plan,changes}=fixture()
  page.support=true
  assert.throws(()=>fitQilinPortal(s,plan,changes),/portal wall/)
  page.support=false
  data[42*9+7]+=.01
  assert.throws(()=>fitQilinPortal(s,plan,changes),/portal wall/)
  plan.blocks[0].edits[0][3][0]++
  assert.throws(()=>fitQilinPortal(s,plan,changes),/portal lip/)
  plan.coarse.pop()
  assert.throws(()=>fitQilinPortal(s,plan,changes),/portal survey/)
  assert.equal(changes.size,0)
})
