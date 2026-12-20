// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import type {Renewal} from '../src/content/siteCuts'
import type {Vec} from '../src/content/schema'
import {checkR78Walk,r78Candidates,r78Flights,r78Ledger,r78Routes} from '../scripts/inspection/ascent/r78'
import ledger from '../scripts/inspection/ascent/r78-retired.json'

const entries=r78Candidates.filter(c=>c.course!==null)
const spec:Renewal={schema:1,geometry:ledger.geometry,contact:ledger.contact,
  ledger:r78Ledger,entries,render:[],physical:[]}

test('R78 only projects signed visible tread addresses, excludes the internal staircase at TS4',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json')
  assert.equal(meta.geometry.sha256,spec.geometry)
  assert.equal(meta.contact.sha256,spec.contact)
  const pages=new SpatialPages(meta,'.')
  const face:Parameters<typeof r78Flights>[0]=(page,chunk,sourceFace,kind)=>{
    const block=pages.blocks(pages.locate({page,chunk,sourceFace}))[chunk]
    const {position,part:[count,x,y,z,step],ink}=block
    assert.ok(sourceFace<count)
    const triangle=[0,3,6].map((j):Vec=>{
      const k=j+sourceFace*9
      return [x+step*position[k],y+step*position[k+1],z+step*position[k+2]]
    })
    return {face:{page,chunk,sourceFace,kind,triangle},red:ink[12*sourceFace]}
  }
  const {faces,evidence,supports}=r78Flights(face,spec,new Map())!
  assert.equal(faces.length,1419)
  assert.equal(evidence.routes.length,10)
  assert.equal(supports.length,15)
  assert.equal(faces.filter(f=>f.kind==='r78-d3east').length,72)
  const outside=faces.filter(f=>f.kind==='r78-d4east')
  assert.equal(outside.length,18)
  assert.ok(outside.every(f=>f.sourceFace>=471&&f.sourceFace<=492))
  assert.equal(new Set(faces.map(f=>[f.page,f.chunk,f.sourceFace].join('/'))).size,faces.length)
  assert.deepEqual(evidence.candidates.filter(c=>!c.mounted).map(c=>c.row),[102])
  assert.deepEqual(r78Routes.flatMap(t=>t.rows).sort((a,b)=>a-b),entries.map(c=>c.row))
  const door=spec.entries.find(e=>e.row===8)!
  const only=r78Flights(face,{...spec,entries:[door]},new Map())!
  assert.deepEqual(only.faces,outside)
  assert.throws(()=>r78Flights(face,{...spec,entries:[door],render:[{
    page:outside[0].page,chunk:outside[0].chunk,faces:999,fragment:0,drop:[[471,1]],lower:[]
  }]},new Map()),/overlapping-tread/)
})

test('old maps, mismatched upstream models and incomplete through routes cannot activate R78 steps',()=>{
  const fail=():never=>{throw Error('unexpected read')}
  const pages=new Map()
  assert.equal(r78Flights(fail,undefined,pages),undefined)
  for(const key of ['geometry','contact','ledger'])
    assert.throws(()=>r78Flights(fail,{...spec,[key]:'0'.repeat(64)},pages),/source-mismatch/)
  const door=entries.find(c=>c.row===8)!
  for(const entries of [[{...door,site:'ts-dorm-08'}],[{...door,stationSha256:'0'.repeat(64)}],
    [door,door],[r78Candidates.find(c=>c.row===102)!]]){
    assert.throws(()=>r78Flights(fail,{...spec,entries},pages),/retirement-mismatch/)
  }
  assert.throws(()=>r78Flights(fail,{...spec,entries:[entries[0]]},pages),/incomplete-course/)
  pages.set(0,[{kind:door.previous}])
  assert.throws(()=>r78Flights(fail,spec,pages),/retirement-mismatch/)
  assert.throws(()=>checkR78Walk('ts3',[[1,0,0,0,true,'surface.ascent-r78-d3east.27.16']]),/missing-r78/)
  assert.throws(()=>checkR78Walk('xyas',[[1,0,0,0,true,'surface.ground.0.0']]),/missing-r78/)
})
