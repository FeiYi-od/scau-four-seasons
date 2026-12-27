// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {skins} from '../scripts/inspection/entries/skins'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const host='campus.plot.969710168',kind='relief-steps-969710168'
const cap='surface.'+kind+'.4.-19',stairs='surface.architecture-entry-4-969710168.4.-19'
const wall='surface.wall-ground.4.-19'
const level=(x:number,z:number,id=cap)=>s.levels(x,z).find(h=>h.id===id)?.y
const at=(x:number,z:number,id=cap):Vec=>[x,level(x,z,id)??s.height(x,z),z]

test('Yanshan 5 / each coping stone carries a load on the original wall only',()=>{
  const site=s.layers!.relief!.entries!.sites.get(kind)
  assert.deepEqual(site,{host,kind,count:20,anchor:['e05d06181054e78f',13,168,210],
    source:'src/campus/terrain743/details.py#makebeams'})
  const skin=skins([128,-585,141,-581],.3,1.4)
  const masonry=s.pages.get(s.cell(137,-583))!.find(r=>r.key===wall)!
  const before=s.triangles(masonry,true).slice(325*9,365*9)
  assert.equal(before.length,40*9)
  assert.deepEqual(s.triangles(masonry).slice(325*9,365*9),before)
  for(let n=0;n<=110;n++){
    const x=128.6+n*.1
    for(const z of [-583.49,-583.37,-583.32]){
      const t=skin(x,z,c=>c===0x99958a28)
      assert(Math.abs(level(x,z)!-t)<.006,'missing cap at '+[x,z,t])
    }
    // The 20 mm overhang is not a second wall across the lawn.
    for(const z of [-583.527,-583.208]){
      assert(Number.isFinite(skin(x,z,c=>c===0x99958a28)))
      assert.equal(level(x,z),undefined)
    }
  }
  assert.equal(s.layers!.source(cap)?.entrance?.host,host)
})

test('Yanshan 5 / walk up, cross the five coping stones and leave by the same side',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const x of [134.089,135.212,136.3345,136.5,136.8,137]){
      const r=traverse(w,at(x,-581.32),at(x,-583.42))
      assert.equal(r.stage,'complete','old crossing '+[x,r.error])
      assert.equal(r.landing?.support,cap)
      assert.equal(r.air,0)
    }
    const edge=traverse(w,at(128.58,-583.37),at(139.62,-583.37))
    assert.equal(edge.stage,'complete')
    assert.deepEqual(edge.supports,[cap])
    assert.equal(edge.air,0)
    for(const x of [137.457,138.58,139.65]){
      const r=traverse(w,at(x,-581.32),at(x,-583.42))
      assert.equal(r.error,'blocked')
      assert(r.blockedBy.some(b=>b.id===wall))
      assert(Math.abs(r.end.p[2]+582.918)<.01)
    }
    const flight=traverse(w,at(133.7,-581,stairs),at(129.77,-581,stairs))
    assert.equal(flight.stage,'complete')
    assert.equal(flight.landing?.support,stairs)
    assert.equal(flight.air,0)
  }finally{w.dispose()}
})
