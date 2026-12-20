// SPDX-License-Identifier: MIT
import type {WorldDef} from './schema'

// The compiler checks every declared source. Only models bound to a view
// in this build need shipping, fetching or counting against transfer budgets.
export function activeModels(d:WorldDef){
  const bound=new Set(d.entities.flatMap(e=>e.view?.asset?[e.view.asset]:[]))
  for(const e of d.entities)if(e.view?.detailAsset)bound.add(e.view.detailAsset)
  return Object.entries(d.models).filter(([key])=>bound.has(key))
}
