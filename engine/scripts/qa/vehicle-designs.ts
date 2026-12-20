// SPDX-License-Identifier: MIT
import type {Entity} from '../../src/content/schema'

/** Mesh, skeleton and controller sweeps depend on the full authored vehicle
 * design, not an id or parking location. A different saddle, mass, fork,
 * paint asset or control limit must create a separate sweep. Per-instance
 * accessibility, selection and driving live in the fleet QA. */
export function designs(entities:Entity[]){
  const seen=new Set<string>()
  return entities.filter(e=>{
    if(!e.ride)return false
    const {parkPitch,access,...rig}=e.ride
    const key=JSON.stringify([e.view,e.body,rig])
    if(seen.has(key))return false
    seen.add(key)
    return true
  })
}
