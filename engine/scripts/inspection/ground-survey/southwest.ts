// SPDX-License-Identifier: MIT
// Run after the relief bake. Read the registered supports, then cross the
// old ridge on foot with ordinary inputs from the actual travel point.
import assert from 'node:assert/strict'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import type {Vec} from '../../../src/content/schema'
import {plane} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import type {Cmd} from '../../../src/kernel/protocol'
import {driver} from '../../qa/path-driver'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const id='campus.southwest-gate',gate=def.entities.find(e=>e.id===id)!
const stone=(x:number,z:number)=>s.levels(x,z).find(e=>e.id.startsWith('surface.southwest-slab.'))
const station=(x:number,z:number):Vec=>[x,stone(x,z)?.y??s.height(x,z),z]
let corners=0,minClearance=Infinity
for(const row of new Set([...s.pages.values()].flat())){
  if(!row.key.startsWith('surface.southwest-slab.'))continue
  const p=s.triangles(row)
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2]
    minClearance=Math.min(minClearance,y-s.height(x,z))
    corners++
  }
}
assert.equal(corners,711*6)
// The worst point is an intersection of two edges, not a corner.
for(const [x,z] of [[-696.5969,514.5969],[-695.081,514.3757],[-695.8,511.2]]){
  const slab=stone(x,z)
  assert(slab,'missing forecourt slab')
  minClearance=Math.min(minClearance,slab.y-s.height(x,z))
}
assert(minClearance>=.01,'terrain protrudes through the forecourt')
for(const [x,z] of [[-697.08,505.65],[-674.24,503.53]])assert(!stone(x,z),'covered planting well')

await ready()
const w=new World(def),a=w.actor
try{
  w.advance(25)
  assert(w.run({type:'travel',id},'agent').some(e=>e.type==='actor.travelled'))
  w.advance(28)
  const route=[gate.p,station(-690,507.4),station(-695,509.2),station(-698.1,511.1),
    station(-694.5,512.9),station(-696.6,514.35),station(-696,516),station(-696,519.25)]
  let ticks=0,onStone=0,maxRise=0,maxError=0,metres=0
  const go=(cmd:Cmd,n:number)=>{
    w.request(cmd,'agent')
    for(let i=0;i<n;i++){
      const [x0,y0,z0]=a.p
      for(const e of w.step())assert(!['actor.blocked','actor.recovered','actor.travelled','command.rejected'].includes(e.type),e.type)
      const [x,y,z]=a.p
      const dy=Math.abs(y-y0)
      assert(a.grounded&&!a.water&&dy<.04,'discontinuous crossing at '+a.p)
      maxRise=Math.max(maxRise,dy)
      metres+=Math.hypot(x-x0,y-y0,z-z0)
      ticks++
      if(x< -698.3||x> -694.1||z<509||z>514.4)continue
      const slab=stone(x,z)
      assert(slab&&w.physics.support(a.p)?.id.startsWith('surface.southwest-slab.'),'lost stone support at '+a.p)
      maxError=Math.max(maxError,Math.abs(y-slab.y))
      onStone++
    }
  }
  driver(w,'',go).walk(route.concat(route.slice(0,-1).reverse()))
  assert(onStone>0&&maxError<.025&&metres>60&&plane(a.p,gate.p)<.2)
  console.log(JSON.stringify({corners,minClearance,ticks,onStone,maxRise,maxError,metres}))
}finally{w.dispose()}
