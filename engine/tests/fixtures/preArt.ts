// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {loadSources} from '../../src/content/load'
import type {Pack} from '../../src/content/schema'

// Real published simulation immediately before LS-027. The removed
// predecessor layer is supplied by each historical atlas fixture.
export const beforeArt='dbfdd4e2dc8130bd45f9b8f989479c1db3b749ffe3486e4d4e60320767d38755'
export const beforeRelief='21caa25e851fd8adbbc329be593a752a3e3ab56924a092b7f8acd7d0281aaf7b'
export const buildingParents=[
  'f7c58873827c3a88d14fbc508f474af27625f85b861c657a1efe82885742aa96',
  '772bce412be6bab7a8c12478181a44d487bd27bfa7a8c465c7b454ca99ba49ff',
  '0ddda84b2da81e03c2196f9e29a9c22a94353b336a7a094580d1b12ec7c239a6'
]

export function beforeArtSources(){
  const inputs=loadSources('campus'),source=inputs.find(r=>r.atlas)!
  const packs=new Set(['campus.art24'])
  const world=source.data as Pack
  const plot=world.entities.find(e=>e.id==='campus.plot.613986253')!.plot!
  assert.equal(plot.entries.length,4)
  for(const r of source.upgrades!)
    if(r.district?.asset==='buildings'||r.district?.fixturesOnly)packs.add(r.district.pack)
  const retired=new Set(inputs.filter(r=>packs.has((r.data as Pack).id))
    .flatMap(r=>(r.data as Pack).entities.map(e=>e.id)))
  for(const e of world.entities)if(e.plot)e.plot.entries=e.plot.entries.filter(id=>!retired.has(id))
  world.requires=world.requires!.filter(k=>!packs.has(k))
  return inputs.filter(r=>!packs.has((r.data as Pack).id))
}
