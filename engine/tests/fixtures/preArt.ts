// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {loadSources} from '../../src/content/load'
import type {Pack} from '../../src/content/schema'

// Real published simulation immediately before LS-027. The removed
// predecessor layer is supplied by each historical atlas fixture.
export const beforeArt='dbfdd4e2dc8130bd45f9b8f989479c1db3b749ffe3486e4d4e60320767d38755'
export const beforeRelief='21caa25e851fd8adbbc329be593a752a3e3ab56924a092b7f8acd7d0281aaf7b'
export function beforeArtSources(){
  const inputs=loadSources('campus')
  const pack='campus.art24',world=inputs.find(r=>r.atlas)!.data as Pack
  const plot=world.entities.find(e=>e.id==='campus.plot.613986253')!.plot!
  assert.equal(plot.entries.length,4)
  plot.entries=[]
  world.requires=world.requires!.filter(k=>k!==pack)
  return inputs.filter(r=>(r.data as Pack).id!==pack)
}
