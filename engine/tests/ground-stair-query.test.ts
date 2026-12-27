// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {geometryReader} from '../src/adapters/mapGeometry'
import {Rays,type Observation} from '../scripts/qa/support-pages'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!
const layer=surface.layers?.relief
test('Songshan 11 / verge returns keep each original grass top and signed WSP parent',()=>{
  const page='36cbcacad1c164b5',chunk=8
  const profile=approachPanels(layer,page,chunk)
  if(!profile?.has(1772))return // Older path assembly before the four returns.
  const sample=layer!.fan(page,chunk)!
  const read=geometryReader(world)
  for(const [sourceFace,n] of [[1772,18],[1782,6],[1783,10],[1747,8]]){
    const [,old,patch]=sample[7].find(r=>r[0]===sourceFace)!
    assert.deepEqual(patch.slice(0,9),old)
    assert.equal(profile.get(sourceFace)?.added,n)
    const q=read({schema:1,face:{page,chunk,sourceFace,child:n}})
    assert(q.available&&q.selected?.material.paint===4)
    assert.equal(q.selected.tile.sourceFace,sourceFace)
  }
  for(const remove of [false,true]){
    const bad=structuredClone(sample)
    const i=bad[7].findIndex(r=>r[0]===1772)
    if(remove)bad[7].splice(i,1)
    else bad[7][i][2][10]++
    const stale={fan:()=>bad,file:layer!.file}
    assert.throws(()=>approachPanels(stale,page,chunk),/geometry-approach-(address|side)/)
  }
})
const spots:[string,number,number,number,Vec][]=[
  ['bf42f3f3bcc2ba45',18,398,15,[1123.201755,-13.4176,-530.4035]],
  ['3017366fbec78485',16,191,1,[-21.300802,-.2457,-50.39838]],
  ['6c6a39798a729aaa',25,200,24,[241.386598,-3.625,-173.7732]],
  ['499c600c843e7e34',15,427,1,[63.5,-.6855,-174.28435]],
  ['9b6281fdb8939ffd',5,234,23,[-109.5,1.4902,341.3]],
  ['9b6281fdb8939ffd',11,485,25,[-89.125,3.0538,349.25]],
  ['52fdcd7997f935ef',7,317,23,[1090.87763,-3.388811,690.71016]],
  ['36cbcacad1c164b5',8,336,10,[-201.214333,10.226667,-31.702333]],
  ['3ad7f039f3124c64',58,0,14,[-201.214333,10.233,-31.927333]]
]

test('Stair approaches / pick, agent and support rays share the signed child and its original WSP parent',()=>{
  const taps:Observation[]=spots.map(([, , , ,p])=>({tick:2,p,part:'feet',faces:[]}))
  const read=geometryReader(world)
  const active=!!approachPanels(layer,spots[0][0],spots[0][1])
  if(active)new Rays(world,taps,false).read()
  for(const [i,[page,chunk,sourceFace,child,point]] of spots.entries()){
    const tile={page,chunk,sourceFace,child}
    const panels=approachPanels(layer,page,chunk)
    const path=page==='36cbcacad1c164b5'||page==='3ad7f039f3124c64'
    if(!active||((page==='52fdcd7997f935ef'||path)&&!panels)){
      // A map without these fans may still have unrelated edits in the block.
      assert.equal(panels,undefined)
      assert.throws(()=>read({schema:1,face:tile}),/geometry-child-out-of-range/)
      continue
    }
    const signed=panels?.get(sourceFace)
    assert(signed&&child<=signed.added)
    const at=read({schema:1,face:tile})
    assert(at.available&&at.selected?.structural)
    const selected=at.selected
    assert.deepEqual(selected.placement,signed.placement)
    const paint=path?0:5
    assert.equal(selected.material.paint,paint)
    if(path){
      assert.equal(signed.placement.recipe,'architecture-entry-1-966503348')
      assert.equal(signed.placement.way,'854849146.0')
      assert(Math.abs(surface.height(point[0],point[2])-point[1])<.002)
    }
    const triangle=at.selected.structural.triangle
    const q=read({schema:1,hit:{point,tile:{page,chunk,sourceFace,triangle}}})
    assert(q.available&&q.selected)
    assert.equal(q.selected.tile.child,child)
    assert.deepEqual(q.selected.rendered?.distanceToStructure,[0,0,0])
    const first=q.layers.find(l=>l.tile.page===page&&l.tile.chunk===chunk&&l.tile.sourceFace===sourceFace)
    assert(first&&Math.abs(first.y-point[1])<.0002)
    const ray=taps[i].faces.find(f=>world.atlas!.pages[f.page]?.[11]===page&&f.chunk===chunk&&f.face===sourceFace)
    assert(ray&&ray.kind===paint&&Math.abs(ray.y-first.y)<.0002)
    let invalid=signed.added+1
    const suffix=layer?.groundEdges?.rims?.get(page,chunk)?.[6].filter(r=>r[1]===sourceFace)
    if(suffix?.length){
      // This 4 mm kerb return shares *one* WSP address with the stair
      // approach. The pre-existing 44 pavement panels must not move.
      assert.deepEqual([page,chunk,sourceFace,signed.added],['9b6281fdb8939ffd',5,234,44])
      assert.deepEqual(suffix,[[3457,234,1766740598,[-8000,-7718,-17743,-10200,-7837,-17700,-10200,-7841,-17700]]])
      const edge=read({schema:1,face:{...tile,child:invalid}})
      assert(edge.available&&edge.selected?.structural)
      assert.deepEqual(edge.selected.rim,{asset:layer!.file.path,sha256:layer!.file.sha256,
        recipe:'tools/terrain_survey/ground_rims.py#compile_rims',donor:3457,stamp:1766740598,index:0})
      const {triangle}=edge.selected.structural
      assert.deepEqual(triangle.map(v=>v.map(n=>Math.round(n*1000))),
        [[-112000,1282,342257],[-114200,1163,342300],[-114200,1159,342300]])
      const picked=read({schema:1,hit:{point:triangle[0],tile:{page,chunk,sourceFace,triangle}}})
      assert(picked.available&&picked.selected?.tile.child===45)
      invalid++
    }
    assert.throws(()=>read({schema:1,face:{...tile,child:invalid}}),/geometry-child-out-of-range/)
  }
})
