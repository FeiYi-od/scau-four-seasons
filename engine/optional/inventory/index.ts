// SPDX-License-Identifier: MIT
import type {ModHost} from '../../src/mods/api'
import * as inventory from './inventory'
import * as art from './bagArt'
import {carryMaterials} from './carryMaterials'
import {chests} from './itemChest'
import './backpack.css'

// A single material pool for all applications using these items. No keys,
// inventory, pickups or overlays are created by mounting this library.
export function activate({gfx}:ModHost){
  const carry=carryMaterials(gfx),items=chests(gfx,carry)
  return {
    inventory,art,chest:items.drawChest,gfx:{...gfx,...carry},esc:art.esc,
    dispose(){items.dispose();carry.dispose()}
  }
}
