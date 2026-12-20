// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {pavingUnder} from '../src/view/botany/paving'
import {Rays,type Observation} from '../scripts/qa/support-pages'

test('paving / original parking deck retains the fine surface and the intentional tree cut',()=>{
  const d=compile(loadSources('campus'),'campus'),a=d.atlas!
  const points=[[-1216.6,-188.8],[-1217,-188.4],[-1216.2,-188],[-1214.4,-192],[-1214.6,-192]]
  const rows:Observation[]=points.map(([x,z],tick)=>({p:[x,2.6,z],tick,part:'feet',faces:[]}))
  new Rays(d,rows,false).read()
  for(const row of rows){
    const earth=row.faces.find(f=>f.kind===4&&f.rgb===0x99b761)!
    const paving=row.faces.find(f=>f.kind===0&&f.rgb===0x5b564e)!
    assert(earth&&paving)
    assert.notEqual(earth.page,paving.page)
    if(row.tick<3)assert(paving.y>earth.y+.012)
    else assert(paving.y<earth.y-.006)
  }
  const ground=rows[0].faces.find(f=>f.kind===4)!
  const page=a.pages[ground.page][11]
  assert.ok(pavingUnder(a,page,ground.chunk)?.includes(ground.face))
  for(const field of ['geometry','contact'] as const)
    assert.equal(pavingUnder({...a,[field]:{...a[field],sha256:'stale'}},page,ground.chunk),undefined)
  assert.equal(pavingUnder(a,'other',ground.chunk),undefined)
})
