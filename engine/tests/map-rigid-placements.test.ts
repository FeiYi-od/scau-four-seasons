// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Elevations,type ElevationSpec} from '../src/content/elevation'
import type {Page} from '../src/content/surface'

const pages:Page[]=[[0,0,0,2,0,0,0,8,4,8,150,'one'],[0,0,1,1,0,0,0,8,4,8,98,'two']]
const bytes=Buffer.alloc(8+2*6+8+6)
bytes.writeUInt32LE(0,0);bytes.writeUInt16LE(2,4)
for(let i=0;i<6;i++)bytes.writeInt16LE(1000+i,8+i*2)
bytes.writeUInt32LE(8,20);bytes.writeUInt16LE(1,24)
for(let i=0;i<3;i++)bytes.writeInt16LE(90+i,28+2*i)
function plan():ElevationSpec{return {schema:1,parts:[['a.b','portico-1','walls',2,1,0]],mesh:[1,2],contact:[1,1],
  bounds:[],translations:[[0,100,-52,[[0,1,500],[1,1,2000]]]]}}

test('One placed assembly keeps the same offset across mixed WSP units, slices and original wall bodies',()=>{
  const t=new Elevations(plan(),pages,bytes)
  const a=new Int16Array(18),b=new Int16Array(9),c=new Float32Array(18)
  t.adjust('one',0,a)
  t.adjust('one',1,b)
  t.contact.apply(7,c,.01)
  assert.deepEqual(b,a.subarray(9))
  for(let j=0;j<3;j++){
    assert.deepEqual([...a.slice(j*3,j*3+3)],[2000,1000+j,-1040])
    assert.deepEqual([...b.slice(j*3,j*3+3)],[500,1003+j,-260])
    assert.deepEqual([...c.slice(9+j*3,12+j*3)].map(n=>Math.round(n*100)),[100,90+j,-52])
  }
  assert.ok(c.slice(0,9).every(v=>v===0))
  assert.equal(t.component('one',1)?.id,'a.b.portico-1')
  assert.equal(t.margin('one'),Math.hypot(100,-52)/100)
  assert.equal(t.margin('two'),0)
  assert.equal(t.contact.part(8),0)
  const legacy=plan()
  delete legacy.translations
  const old=new Int16Array(9)
  new Elevations(legacy,pages,bytes).adjust('one',1,old)
  assert.equal(old[0],0)
  assert.equal(old[1],1003)
})
test('Reject partial, duplicated, mistargeted, out-of-range or inexact group placements',()=>{
  for(const change of [
    (a:ElevationSpec)=>a.translations![0][3].pop(),
    (a:ElevationSpec)=>a.translations!.push(a.translations![0]),
    (a:ElevationSpec)=>a.translations![0][3][1][0]=0,
    (a:ElevationSpec)=>a.translations![0][0]=2,
    (a:ElevationSpec)=>a.translations![0][1]=304,
    (a:ElevationSpec)=>a.translations![0][3][0][2]=3000,
    (a:ElevationSpec)=>a.parts[0][5]=1
  ]){
    const q=plan()
    change(q)
    assert.throws(()=>new Elevations(q,pages,bytes))
  }
  const t=new Elevations(plan(),pages,bytes)
  assert.throws(()=>t.adjust('one',1,new Int16Array(9).fill(32760)),/mesh range/)
})
