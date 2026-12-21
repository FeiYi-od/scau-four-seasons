// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import type {World} from '../../src/kernel/world'

// These fixtures represent streets that predate the 14 garage vehicles.
// Reject a duplicate vehicle during upgrade, just as we do in live saves.
export function preGarage(w:World,from:string){
  const data=w.save()
  assert(w.def.upgrades?.some(rule=>rule.from.includes(from)))
  data.version=data.compatibility=from
  const later=w.def.entities.filter(e=>e.tags?.includes('garage.parked'))
  assert.equal(later.length,14)
  for(const {id} of later){delete data.state.vehicles[id];delete data.objects[id]}
  return data
}
