// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {geometrySection} from '../src/adapters/mapGeometrySection'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {veterinaryFootings} from '../src/content/veterinaryFootings'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {traverse} from '../scripts/inspection/entries/replay'
import type {Vec} from '../src/content/schema'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!
const cuts=s.layers!.cuts!,survey=cuts.renewal!,elevation=s.layers!.elevation!
const pages=new SpatialPages(atlas,'.'),placements=new GeometryPlacements(s,atlas)
const name='veterinary918104239-footings',main='144d046c1671f696'
const site=cuts.all.find(r=>r.site===name)!

test('Veterinary / both strips end below the existing walk on either side of the steps',()=>{
  // Camera hits on the two old level caps. Resolve the active split stone
  // through the same query used by the map editor.
  for(const [x,z,face] of [[-1196.758,-592.274,40],[-1195.946,-591.85,47],[-1194.753,-587.357,29],
      [-1194.181,-587.458,58],[-1192.611,-582.299,11],[-1192.445,-583.380,70],[-1192.976,-584.74,64]]){
    const {layers}=geometrySection(def,pages,placements,{schema:1,point:[x,2.94,z]})
    const beam=layers.find(r=>r.tile.page===main&&r.tile.sourceFace===face)
    const path=layers.find(r=>r.tile.page==='3b1e156dbffcd536'&&r.tile.chunk===16&&r.material.paint===0)
    assert(path&&beam,JSON.stringify([x,z,layers.map(e=>[e.tile.sourceFace,e.y])]))
    assert(path.y-beam.y>=.005,JSON.stringify({x,z,face,beam:beam.y,paving:path.y}))
    assert.equal(beam.placement?.site,name)
    assert(beam.rawY&&beam.rawY>path.y&&Math.abs(beam.rawY-2.969)<1e-10)
  }
})

test('Veterinary / corrected end caps exactly match the side corners in both detail modes',()=>{
  assert.deepEqual([site.grid,site.physical],[[],[]])
  const tops=new Map<string,number>(),ends=new Map<string,number>()
  for(const {page,chunk,fragment,lower} of site.render){
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const [,x,y,z,q]=block.part,p=block.position.slice()
    assert.equal(q,.0005)
    elevation.adjust(page,fragment,p)
    const before=p.slice(),keep=p.slice()
    cuts.render(page,chunk,fragment,p)
    cuts.render(page,chunk,fragment,keep,true)
    assert.deepEqual(keep,p)
    const expected=before.slice()
    for(const [i,old,to] of lower){
      assert.equal(y*2000+old,5938)
      assert(to<old&&old-to<=164)
      expected[3*i+1]=to
      const id=Math.floor(i/3)
      assert.deepEqual([...block.ink.slice(id*12,id*12+4)],[126,119,106,41])
      assert.equal(placements.edit(block,id)?.placement.status,'lowered')
      const key=(2000*x+p[3*i])+','+(2000*z+p[3*i+2]),map=page===main?tops:ends
      const h=y*2000+to
      if(map.has(key))assert.equal(map.get(key),h)
      map.set(key,h)
    }
    assert.deepEqual(p,expected)
    if(page===main)for(const first of [52,82,88])
      assert.deepEqual(p.slice(first*9,(first+6)*9),before.slice(first*9,(first+6)*9))
    for(const d of [0,1,2]){
      const moved=before.slice()
      moved[3*lower[0][0]+d]++
      assert.throws(()=>cuts.render(page,chunk,fragment,moved),/veterinary footing/)
    }
  }
  assert.equal(tops.size,48)
  assert.deepEqual(ends,tops)
  for(const key of ['ledger','geometry','contact'])
    assert.equal(veterinaryFootings({...survey,[key]:'b'.repeat(64)},elevation),undefined)
  assert.throws(()=>veterinaryFootings(survey,{owner:()=>undefined,component:()=>undefined}),/veterinary entrance/)
})

test('Veterinary / walk both ends and the original flight, keep the facade and column solid',async()=>{
  await ready()
  const w=new World(def,true),at=(x:number,z:number):Vec=>[x,s.height(x,z),z]
  try{
    for(const [a,b] of [[at(-1197.23,-593.43),at(-1194.9,-587.91)],
        [at(-1196.71,-592.6),at(-1194.58,-587.93)],[at(-1190.9,-578.47),at(-1192.81,-583.01)]]){
      const run=traverse(w,a,b)
      assert.equal(run.stage,'complete')
      assert.equal(run.air,0)
      assert.deepEqual(run.blockedBy,[])
    }
    const steps=traverse(w,at(-1198.17,-583.03),[-1193.91,3.58,-585])
    assert.equal(steps.stage,'complete')
    assert(steps.supports.includes('surface.architecture-entry-1-918104239.-38.-19'))
    for(const [a,b] of [[at(-1197.32,-591.33),at(-1193.85,-592.95)],[at(-1197,-589.44),at(-1195.46,-585.93)]]){
      const solid=traverse(w,a,b)
      assert.equal(solid.error,'blocked')
      assert(solid.blockedBy.some(h=>h.id==='surface.wall-walls.-38.-19'))
    }
  }finally{w.dispose()}
})
