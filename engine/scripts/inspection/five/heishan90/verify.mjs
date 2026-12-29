// SPDX-License-Identifier: GPL-3.0-only
// Run on the installed survey, with the real contact pages and registered route.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile,inspectGLB} from '../../../../src/content/compiler.ts'
import {loadSources} from '../../../../src/content/load.ts'
import {surfaceFor} from '../../../../src/content/surface.ts'
import {traverse} from '../../entries/replay.ts'
import {World} from '../../../../src/kernel/world.ts'
import {ready} from '../../../../src/kernel/physics.ts'
const site=JSON.parse(readFileSync(new URL('./site.json',import.meta.url)))
const {asset,dups}=inspectGLB('public/models/heishan90.glb.gz')
assert(!dups.size&&asset.triangles<450000&&asset.bytes<3200000)
await ready()
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)
const {p:[X,,Z],road,entry}=site
const c=Math.cos(90.745632*Math.PI/180),v=Math.sin(90.745632*Math.PI/180)
const xy=(a,b)=>[X+c*a-v*b,Z-v*a-c*b]
const at=(a,b,kind='five-heishan90-floor')=>{
  const [x,z]=xy(a,b),floor=s.levels(x,z).find(l=>l.id.startsWith('surface.'+kind+'.'))
  assert(floor,'No '+kind+' at '+[x,z])
  return [x,floor.y,z]
}
const id='district.heishan90.arrival'
const w=new World(def,true)
try{
  for(const [tree,,,,x,y,z] of site.trees){
    assert.deepEqual(Array.from(s.trees.slice(tree*6,tree*6+3),n=>Math.round(n*100)),[x,y,z])
    assert(Math.abs(s.height(x*.01,z*.01)-y*.01)<.006)
  }
  assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
  w.advance(60)
  assert(w.actor.grounded)
  assert.equal(w.physics.standBlocker(w.actor.p,['player']),null)
  assert(Math.hypot(...entry.map((x,i)=>x-w.actor.p[i]))<.04)
  let failures=0
  const walk=(label,from,to,via=[])=>{
    const r=traverse(w,from,to,false,via)
    console.log(label,JSON.stringify(r))
    if(r.stage!=='complete'||r.air||r.blockedBy.length)failures++
  }
  walk('service lane to door',road[0],entry,road.slice(1,-1))
  walk('west return',entry,at(0,57))
  for(const b of [27.8,28.3,28.85]){
    const t=at(3.12,b,'architecture-entry-1-693376767')
    walk('stairs '+b,at(.1,b),t)
  }
  walk('tree aisle to cycle stands',at(0,28.35),at(-5.45,29.65),[at(-4.75,28.65)])
  assert.equal(failures,0)
}finally{w.dispose()}
