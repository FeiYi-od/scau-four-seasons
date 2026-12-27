// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {stairKind} from '../src/content/entrance'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {verifyYanshanPorch,yanshanKind,yanshanSite} from '../src/content/yanshanPorch'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {groundCourses} from '../src/view/grounds/lanes'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,layer=s.layers!.relief!
const key='b5db98fd-5ff4-4f73-a903-9dd04d2cda2a',host='campus.plot.'+key
const step='surface.relief-steps-'+key+'.',page='c78090533f3e60dc'
const west='63daae4a53747a5d',east='adcf20a865d16cf5'
const plan=layer.entries!.spec,site=layer.entries!.sites.get(yanshanKind)
const at=(u:number,d:number,y?:number):Vec=>{
  const x=-202.3555+.617091*u-.786892*d,z=-513.441+.786892*u+.617091*d
  return [x,y??s.height(x,z),z]
}

test('YS-115 / complete EAB identity, original stair treads and fitted fronts agree',()=>{
  assert(site&&yanshanSite(site))
  assert.equal(site.host,host)
  assert(stairKind('relief-steps-'+key))
  assert(!stairKind('relief-steps-'+key.slice(0,-1)+'b'))
  assert(!yanshanSite({...site,anchor:[page,12,6097,440]}))
  assert(!yanshanSite({...site,host:host.slice(0,-1)}))
  assert(!yanshanSite({...site,source:'src/campus/design.py#construction'}))
  const changed=structuredClone(plan)
  changed.coarse.find(([k])=>k===513018)![2]++
  assert.throws(()=>verifyYanshanPorch(changed),/porch grade/)
  const fragment=structuredClone(plan)
  fragment.blocks.find(b=>b.page===west&&b.chunk===25)!.edits[0][3][0]++
  assert.throws(()=>verifyYanshanPorch(fragment),/porch fronts/)
  const read=geometryReader(def)
  for(const [p,chunk,sourceFace,end] of [
    [page,12,439,4.848],[page,12,443,4.818],[page,12,447,4.698],
    [page,12,391,8.128],[west,25,15,4.818],[west,25,20,4.698],
    [west,26,8,7.843],[east,42,14,7.843]
  ] as const){
    const hit=read({schema:1,face:{page:p,chunk,sourceFace}})
    assert(hit.available&&hit.selected?.structural)
    const face=hit.selected
    assert(face.hosts.includes(host),'unclaimed '+[p,chunk,sourceFace])
    assert(Math.abs(Math.max(...hit.selected.structural.triangle.map(v=>v[1]))-end)<.0001)
    if(!face.component)assert.equal(face.placement?.recipe,site.source)
  }
  const details=groundCourses(plan,layer)
  for(const [p,k]of [[west,25],[west,26],[east,41],[east,42]]as const)
    assert(details(p,1)?.includes(k))
  for(const [p,k,id]of [[page,12,151],['08702ce57d5acbc0',6,141]]as const){
    const panel=approachPanels(layer,p,k)!.get(id)!
    assert.equal(panel.placement.recipe,'tools/terrain_survey/yanshan_porch_bed.py#fit_bed')
    const hit=read({schema:1,face:{page:p,chunk:k,sourceFace:id,child:panel.added}})
    assert(hit.available&&hit.selected?.structural)
    assert.deepEqual(hit.selected.placement,panel.placement)
    const fan=structuredClone(layer.fan(p,k)!)
    fan[7].find(([i])=>i===id)![2][1]++
    assert.throws(()=>bedPanels(fan),/Stale paving bed/)
  }
  // The previous walk shares a fragment, never the porch recipe.
  assert.equal(approachPanels(layer,page,12)!.get(172)!.placement.recipe,'tools/terrain_survey/walk_lips.py#fit_bed')
})

test('YS-115 / actual visible tread, contact and adjacent soil across z=-512',()=>{
  const skin=skins([-211,-521,-194,-503],4,6.8)
  const soil=(c:number)=>c===0x99b76104||c===0xaeaa9900
  for(let lane=-28;lane<=28;lane++){
    const u=lane*.1
    for(const [d,level,ink,width]of [
      [-1.15,4.848,0x8f867900,2.5],[.33,4.818,0xc9baa700,2.6],[.77,4.698,0xdad5c800,2.8]
    ]){
      if(Math.abs(u)>width+.001)continue
      const [x,,z]=at(u,d),label=[u,d].join('/')
      assert(Math.abs(skin(x,z,c=>c===ink)-level)<.001,label)
      assert(skin(x,z,soil)<level-.01,label)
      const levels=s.levels(x,z).filter(h=>h.y<6)
      assert.equal(levels.length,1,label)
      const [hit]=levels
      assert(hit.id.startsWith(step),label)
      assert.equal(s.layers?.source(hit.id)?.entrance?.host,host)
      assert(Math.abs(hit.y-level)<.004,label)
    }
    for(const d of [.903,.93,1.1,1.6,2.1]){
      const [x,y,z]=at(u,d),grass=skin(x,z,soil)
      assert(Math.abs(grass-y)<.025,'open seam or unsupported toe '+[u,d,grass,y])
      if(d<.91)assert(grass<4.69&&grass>4.548)
    }
  }
})

test('YS-115 / complete return trips from the slope and paths, solid glass and both columns',async()=>{
  await ready()
  const w=new World(def,true)
  function cross(a:Vec,b:Vec,steps:boolean){
    const path=traverse(w,a,b)
    assert.equal(path.stage,'complete',JSON.stringify({a,b,error:path.error}))
    assert.equal(path.air,0)
    assert(path.rise<.055)
    assert.equal(path.supports.some(id=>id.startsWith(step)),steps)
  }
  try{
    for(const u of [-1.74,-1.3,-.6,0,.75,1.35,1.75])cross(at(u,4.6),at(u,-1.19,4.848),true)
    for(const u of [-4.42,-3.47,3.53,4.5])cross(at(u,4.6),at(u,-1.26),false)
    for(const d of [-1.14,-.54,1.33,1.9,3.4])cross(at(-5,d),at(5,d),d<0)
    for(const u of [0,-2.3,2.3]){
      const result=traverse(w,at(u,3.8),at(u,-2.25,4.848))
      assert.equal(result.error,'blocked')
      assert(result.blockedBy.some(a=>a.id.startsWith('surface.wall-walls.-7.')))
      const [x,,z]=result.end.p,d=-(x+202.3555)*.786892+(z+513.441)*.617091
      assert(Math.abs(d-(u?.52:-1.54))<.12)
    }
  }finally{w.dispose()}
})
