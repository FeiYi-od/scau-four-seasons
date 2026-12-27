// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {compile} from '../src/content/compiler'
import {dingyingSide as id,retireDingyingSide} from '../src/content/dingyingKerb'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor,type ContactPage} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {traverse} from '../scripts/inspection/entries/replay'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!
const page='d7276bd282ea2425',layer=s.layers!.relief!,archive=layer.entries!.retiredWalls
const block=layer.groundEdges?.rims?.get(page,4)
const signed=block?.[6].find(([i])=>i===212)
const live=()=>[...s.pages.values()].flat().filter(r=>r.key===id)
const row=archive.get(id)??live()[0]

test('Dingying / five prior cuts keep their district, one false side belongs to the new kerb',()=>{
  const reader=new GeometryPlacements(s,world.atlas!)
  assert.equal(row.length,6)
  assert.deepEqual(Array.from(s.triangles(row),v=>Math.round(100*v)),[-49440,-65,11020,-49440,-34,11020,-49450,82,8800])
  for(let i=0;i<5;i++){
    const q=reader.contact({id,sourceFace:i})
    assert.equal(q.placement?.site,'center-dingying')
    assert.equal(q.retired,true)
  }
  const last=reader.contact({id,sourceFace:5})
  if(!signed){
    assert.equal(archive.has(id),false)
    assert.equal(last.activeFace,0)
    assert.equal(reader.contact({id,activeFace:0}).sourceFace,5)
    return
  }
  assert.equal(last.placement?.site,'relief')
  assert.equal(last.activeFace,null)
  assert.equal(last.retired,true)
  assert.throws(()=>reader.contact({id,activeFace:0}),/out-of-range/)
  assert.deepEqual(live(),[])
})

test('Dingying / a changed side, kerb or district cannot drop even one page',{skip:!signed},()=>{
  const snapshot=new Map([[s.cell(-494.4,110.2),[row]],[s.cell(-494.5,88),[row]]])
  const view=Object.create(s,{pages:{value:new Map(snapshot)},layers:{value:Object.create(s.layers!)}}) as typeof s
  const tried=new Map<string,ContactPage>()
  const raw=s.triangles(row).slice(),entries=structuredClone(block!)
  const edge=entries[6].find(([i])=>i===212)!
  const owner=s.layers!.cuts!.sites.find(r=>r.site==='center-dingying')!
  Object.assign(view.layers!,{relief:{groundEdges:{rims:{get:()=>entries}}},cuts:{sites:[owner]}})
  view.triangles=()=>raw
  function untouched(){
    assert.throws(()=>retireDingyingSide(view,tried),/Dingying/)
    assert.deepEqual(view.pages,snapshot)
    assert.equal(tried.size,0)
  }
  edge[3][4]++
  untouched()
  edge[3][4]--
  const y=raw[4]
  raw[4]+=.01
  untouched()
  raw[4]=y
  Object.assign(view.layers!,{cuts:{sites:[{...owner,physical:[]}]}})
  untouched()
  Object.assign(view.layers!,{cuts:{sites:[owner]}})
  retireDingyingSide(view,tried)
  assert.equal(tried.get(id),row)
  assert.equal(view.pages.size,0)
})

test('Dingying / cross both ends of the walk and follow the slope, still stop at the house',{skip:!signed},async()=>{
  await ready()
  const w=new World(world,true)
  const at=(x:number,z:number):Vec=>[x,s.height(x,z),z]
  const walk=(from:Vec,to:Vec)=>{
    const r=traverse(w,from,to)
    assert.equal(r.stage,'complete',JSON.stringify([from,to,r.error,r.end]))
    assert.equal(r.air,0)
    assert.ok(r.rise<.01)
    assert.deepEqual(r.blockedBy,[])
  }
  try{
    for(const x of [-494.43,-494.2,-494.66,-493.2])walk(at(x,88.3),at(x,110.92))
    for(const z of [96.3,99.72,107.4,110.1])walk(at(-495.15,z),at(-492.88,z))
    walk(w.position('district.dingying.entry'),at(-491.94,99.72))
    const solid=traverse(w,at(-494.65,94.5),at(-509,94.5))
    assert.equal(solid.error,'blocked')
    assert.ok(solid.end.p[0]>-499&&solid.end.p[0]<-497)
    assert.ok(solid.blockedBy.some(q=>q.id==='surface.central-dingying-shell.-16.2'))
  }finally{w.dispose()}
})
