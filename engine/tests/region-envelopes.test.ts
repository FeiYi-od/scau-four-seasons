// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {modelRegions} from '../scripts/campus/model-regions'
import {regionSources} from '../src/content/modelRegions'
import {withEnvelope} from '../src/adapters/regionEnvelopes'
import raw from '../src/adapters/regionEnvelopes.json'

test('render / actual pavilion, entrance and shop footprints never expand a demolition mask',()=>{
  const world=compile(loadSources('campus'),'campus')
  const original=regionSources(world,surfaceFor(world)!.layers!.regionSites,modelRegions(world)!)
  const visible=original.map(withEnvelope)
  assert.deepEqual(visible.filter((r,i)=>r!==original[i]).map(r=>r.asset).sort(),Object.keys(raw).sort())
  for(const [i,r]of visible.entries()){
    const old=original[i]
    assert.equal(r.source,old.source)
    if(r===old)continue
    const moved={...old,owner:{...old.owner,yaw:Math.PI}}
    assert.equal(withEnvelope(moved),moved)
    const other={...old,sha256:'0'.repeat(64)}
    assert.equal(withEnvelope(other),other)
  }
  const shop=visible.find(r=>r.asset==='ts13')!
  assert.ok(shop.bounds[2]>=1029.81&&shop.bounds[3]>=509.59&&shop.bounds[1]<=488.6)
  assert.equal(original.find(r=>r.asset==='ts13')!.bounds[2],1014)
})
