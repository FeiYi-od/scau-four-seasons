// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {removedTreads,retiredSupport} from '../scripts/campus/retired_steps.mjs'

test('removed treads / only a retired upward step material owns a grid sample',()=>{
  const triangles=new Uint8Array(42*4),view=new DataView(triangles.buffer)
  for(let face=0;face<4;face++){
    const v=[[-1,-1,face],[2,-1,face],[-1,2,face]]
    if(face===2)v.reverse()
    for(const [j,p] of v.entries()){
      const at=42*face+14*j
      p.forEach((n,i)=>view.setInt16(at+2*i,n,true))
      view.setUint32(at+6,face===3?0xa19f9700:0xa19f9728)
    }
  }
  const groups=[[3,0,0,0,1,1,1,1],[9,0,0,0,7,1,1,1]]
  const rows=removedTreads(groups,triangles,[4,[[1,3]]],4)
  assert.equal(rows.length,1)
  assert.deepEqual([rows[0].group,rows[0].face,rows[0].y],[1,1,8])
  assert.deepEqual(removedTreads(groups,triangles,[4,[]],4),[])
  assert.throws(()=>removedTreads(groups,triangles,[3,[]],4),/mismatch/)
})

test('removed treads / a live bridge, water or different supported height wins',()=>{
  const t=[{x:0,z:0,y:8,group:1,face:2,cut:[1,3]}]
  const grade={rise:()=>1,zijing:()=>null,pavement:{surface:(_x,_y,b)=>b+.25},
    detail:{steps:{height:()=>8},relief:{contact:(_x,_y,h)=>h},support:()=>8}}
  const api={rideTerrain:{surface:()=>5}},con={surface:(_x,_y,h)=>h,lake:()=>null}
  const rows=()=>retiredSupport(t,grade,api,null,con,'synthetic').rows
  assert.equal(rows()[0].after,6250)
  grade.zijing=()=>10
  assert.equal(rows().length,0)
  grade.zijing=()=>null
  con.lake=()=>0
  assert.equal(rows().length,0)
  con.lake=()=>null
  grade.detail.support=()=>9
  assert.equal(rows().length,0)
})
