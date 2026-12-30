// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {Rays,type Observation} from '../scripts/qa/support-pages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {roadMembership} from '../src/content/roadRecovery'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const plan=s.layers!.relief!.entries!.spec
const source='tools/terrain_survey/east_service.py#fit'
const at=(x:number,z:number):Vec=>[x,s.height(x,z),z]

test('Qilin / a complete profile is mandatory even if the last contributor dropped the source',()=>{
  const found=roadMembership(plan,true)
  const index=plan.recipes!.indexOf(source)
  assert(found.recipes.has(index))
  assert(found.nodes.has(599820)&&found.nodes.has(694309))
  const rows=plan.blocks.flatMap(b=>b.edits.filter(r=>r[4]===index))
  assert.equal(rows.length,1224)
  const missing=structuredClone(plan)
  missing.recipes![index]='removed'
  assert.throws(()=>roadMembership(missing,true),/Missing installed road/)
  assert(!roadMembership(missing).nodes.has(599820))
  const changed=structuredClone(plan)
  changed.coarse.find(([k])=>k===599820)![2]++
  assert.throws(()=>roadMembership(changed),/road profile|road grade/)
  const corrupt=structuredClone(plan)
  corrupt.blocks.flatMap(b=>b.edits).find(r=>r[4]===index)![3][0]++
  assert.throws(()=>roadMembership(corrupt),/road profile|road edit/)
})

test('Qilin / the final kerb, bend and verge use a common floor without lifting the underpass',()=>{
  const taps:Observation[]=[]
  const check=(x:number,z:number)=>taps.push({tick:taps.length,part:'feet',p:at(x,z),faces:[]})
  for(const [x,z,y] of [[519.8,-372,-7.154],[540,-334.4,-9.026],[511.9,-377,-6.8535],
                         [514.8,-374.7,-6.9385],[543.5,-333.7,-9.1395]]){
    assert(Math.abs(s.height(x,z)-y)<.001)
    for(const dx of [-.01,.01])for(const dz of [-.01,.01])check(x+dx,z+dz)
  }
  for(const [x,z] of [[505.4,-393.7],[509.2,-389.7],[509.4,-389.9],[510.7,-380],
                       [513.9,-374.7],[516.7,-372]])check(x+.003,z+.003)
  new Rays(def,taps,false).read()
  for(const {faces,p:[x,y,z]} of taps){
    const ground=faces.filter(f=>f.up>.65&&[0x797b77,0xb5ad99,0x89936f].includes(f.rgb))
    assert(ground.length&&Math.abs(y-Math.max(...ground.map(f=>f.y)))<.021,[x,z,y,ground.map(f=>f.y)].join(' '))
  }
  for(const [x,z,y] of [[554,-248.04,-18.97],[582,-248.61,-18.73]]){
    assert(Math.abs(s.height(x,z)-y)<.001)
    assert(s.levels(x,z).some(hit=>hit.id.startsWith('surface.ground.')&&Math.abs(hit.y-y)<.001))
  }
})

test('Qilin / continuous two-way walk through both old drop-offs and the intact trench',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const points of [
      [[492.5,-404],[496.7,-398],[509,-386],[518.8,-374],[526.8,-362],[531.4,-354],[537.1,-342],
       [541.6,-330],[547.75,-312],[551.35,-294],[553.7,-282]],
      [[521,-230.18],[544.49,-244.89],[556.59,-248.88],[600,-248.41],[677,-247.58]]
    ]){
      const path=points.map(([x,z])=>at(x,z))
      const run=traverse(w,path[0],path.at(-1)!,false,path.slice(1,-1))
      assert.equal(run.stage,'complete',JSON.stringify(run))
      assert.deepEqual(run.blockedBy,[])
      assert.equal(run.air,0)
      assert(run.rise<.05)
    }
  }finally{w.dispose()}
})
