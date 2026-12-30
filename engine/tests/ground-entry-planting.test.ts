// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {planterSeat} from '../src/content/entrance'
import {treeID,treeOrigins,treePoint} from '../src/adapters/treeIdentity'
import {skins} from '../scripts/inspection/entries/skins'
import {treeRoots} from '../scripts/inspection/library/tree-roots'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const origins=treeOrigins(s),pages=new Map(def.atlas!.pages.map(p=>[p[11],p]))

test('Approach planting / historic ID and live coordinates resolve to one trunk, not the previous kerb',()=>{
  for(const [row,owner,x,z,tx,tz] of [
    [16060,614119172,-467.2,210.4,-467.2,209.1],
    [10675,205495147,745.9,440.5,746.47,440.15],
  ]){
    const original=treeID(x,z),live=treeID(Math.fround(tx),Math.fround(tz)),record=origins.get(row)!
    assert.equal(record.id,original)
    assert.equal(record.alias,live)
    assert.equal(record.owner,'campus.plot.'+owner)
    const p=treePoint(s,original)!
    assert.deepEqual(p,treePoint(s,live))
    assert.deepEqual(p,Array.from(s.trees.slice(row*6,row*6+3)))
    assert.ok(Math.hypot(p[0]-tx,p[2]-tz)<.0001)
  }
  const [x,y,z]=treePoint(s,treeID(-467.2,210.4))!
  assert.equal(z,s.trees[16061*6+2])
  assert.ok(Math.abs(y-s.height(x,z))<.001)
  const pavement=skins([-470,206,-464,213],-2.6,.8,true)
  for(let k=0;k<20;k++){
    const angle=k*Math.PI/10,u=x+.25*Math.sin(angle),v=z+.25*Math.cos(angle)
    const stone=pavement(u,v,c=>c===0xaeaa9900)
    assert.ok(Number.isFinite(stone)&&pavement(u,v,c=>c===0x72757505)<stone)
    assert.ok(s.levels(u,v).every(r=>!r.id.startsWith('surface.relief-steps-')))
  }
})

test('Zhiyuan / soil supports the full trunk above the walkway, without turning the planter into a step',()=>{
  const row=treeRoots(def).rows[10675],seat=row.planter!
  assert.equal(Math.abs(row.soilResidual!),0)
  assert.ok(row.residual!==null&&row.residual>.45)
  assert.equal(row.contact,'surface.trunk.23.13')
  assert.equal(row.p[1],-1.766)
  assert.ok(planterSeat(seat,[74647,44015],pages))
  assert.ok(!planterSeat(seat,[74590,44050],pages))
  assert.ok(!planterSeat({...seat,y:seat.y+1},[74647,44015],pages))
  assert.ok(!planterSeat({...seat,address:['bad',15,14163,2105]},[74647,44015],pages))
  const bed=skins([745,436,748,442],-2.9,-1.5,true)
  for(let i=0;i<12;i++){
    const x=row.p[0]+.275*Math.sin(i*Math.PI/6),z=row.p[2]+.275*Math.cos(i*Math.PI/6)
    assert.ok(Math.abs(bed(x,z,n=>n===0x56423200)-row.p[1])<.001)
    assert.ok(!s.levels(x,z).some(r=>Math.abs(r.y-row.p[1])<.1))
  }
})
