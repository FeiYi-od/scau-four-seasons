// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {economicsSide as id,fitRetiredSides,type RetiredSide} from '../src/content/retiredSides'
import {surfaceFor,type ContactPage} from '../src/content/surface'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!
const row=s.pages.get(s.cell(56.4,408.3))!.find(p=>p.key===id)!
const prior=s.triangles(row,true)

function fixture(){
  const retiredSides=new Map<string,RetiredSide>(),changes=new Map<ContactPage,Float32Array>()
  const pages=new Map([[1,[row]],[2,[row,{...row,key:'next'}]]])
  const layers=Object.create(s.layers!)
  const relief=Object.create(s.layers!.relief!)
  Object.assign(relief,{entries:{retiredWalls:new Map(),retiredSides}})
  Object.assign(layers,{relief})
  const view=Object.create(s,{pages:{value:pages},layers:{value:layers}}) as typeof s
  view.triangles=(r,old)=>!old&&changes.has(r)?changes.get(r)!:s.triangles(r,true)
  return {pages,changes,retiredSides,view,fit:(rows:RetiredSide[])=>fitRetiredSides(view,changes,retiredSides,rows)}
}

test('whole page leaves all physics tiles and all seven source addresses stay queryable',()=>{
  const {pages,changes,retiredSides,view,fit}=fixture()
  fit([{row,drop:[[0,7]]}])
  assert.equal(changes.size,0)
  assert.equal(pages.has(1),false)
  assert.deepEqual(pages.get(2)?.map(r=>r.key),['next'])
  assert.deepEqual(view.triangles(retiredSides.get(id)!.row,true),prior)
  const reader=new GeometryPlacements(view,world.atlas!)
  for(let i=0;i<7;i++){
    const ref=reader.contact({id,sourceFace:i})
    assert.equal(ref.placement?.site,'relief')
    assert.equal(ref.activeFace,null)
  }
  assert.throws(()=>reader.contact({id,activeFace:0}),/out-of-range/)
})

test('active spans skip earlier omissions in both directions',()=>{
  const {view,fit,changes}=fixture()
  fit([{row,drop:[[1,2],[4,1]]}])
  const retained=[0,3,5,6],reader=new GeometryPlacements(view,world.atlas!)
  assert.equal(changes.get(row)!.length,36)
  for(const [activeFace,sourceFace]of retained.entries()){
    assert.equal(reader.contact({id,activeFace}).sourceFace,sourceFace)
    assert.equal(reader.contact({id,sourceFace}).activeFace,activeFace)
    assert.deepEqual(changes.get(row)!.slice(activeFace*9,activeFace*9+9),prior.slice(sourceFace*9,sourceFace*9+9))
  }
})

test('invalid runs, duplicates and support pages are refused before unloading anything',()=>{
  const {fit,pages,retiredSides}=fixture()
  const bad:RetiredSide[]=[{row,drop:[[6,2]]},{row,drop:[[2,3],[4,2]]},{row,drop:[]},
    {row,drop:[[0,0]]},{row:{...row,support:true},drop:[[0,1]]}]
  for(const item of bad)assert.throws(()=>fit([item]),/Invalid/)
  const all:RetiredSide={row,drop:[[0,7]]}
  assert.throws(()=>fit([all,all]),/Invalid/)
  assert.equal(retiredSides.size,0)
  assert.equal(pages.get(1)?.[0],row)
})
