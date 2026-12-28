// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {loadSources} from '../../src/content/load'
import type {Pack} from '../../src/content/schema'

// Real published simulation immediately before LS-027. The removed
// predecessor layer is supplied by each historical atlas fixture.
export const beforeArt='5929d25abc816a3d94b20406a5d61c9b39fe432388a1fc78418dbabf5a0d73d7'
export const beforeRelief='d9d95c55b42964ad2d440b2eabb057e72a4d8f4489c63d8019f50066ed96ac47'
export const buildingParents=['0ddbcfc4e0cf0b9ab89f85beb98f1e15e4f5e630ac8933e417ad5c5fd29efbad']

export function beforeArtSources(){
  const inputs=loadSources('campus'),source=inputs.find(r=>r.atlas)!
  const packs=new Set(['campus.art24'])
  const world=source.data as Pack
  const plot=world.entities.find(e=>e.id==='campus.plot.613986253')!.plot!
  assert.equal(plot.entries.length,4)
  for(const r of source.upgrades!)if(r.district?.asset==='buildings')packs.add(r.district.pack)
  const retired=new Set(inputs.filter(r=>packs.has((r.data as Pack).id))
    .flatMap(r=>(r.data as Pack).entities.map(e=>e.id)))
  for(const e of world.entities)if(e.plot)e.plot.entries=e.plot.entries.filter(id=>!retired.has(id))
  world.requires=world.requires!.filter(k=>!packs.has(k))
  return inputs.filter(r=>!packs.has((r.data as Pack).id))
}
