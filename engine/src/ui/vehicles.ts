// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import {dist} from '../kernel/math'

/** Keep the player's vehicles, an active destination, and a few recent
 * rides. A large parking lot should never bury a building or a route.
 * Explicit map searches can always resolve a particular shared number. */
export function personalFleet(w:World,nearby=false){
  const a=w.actor,all=w.rides
  const pool=all.filter(e=>!e.tags?.includes('shared'))
  const priority=[a.riding,a.helmet,a.preferred,a.destination]
  const add=(id:string|null|undefined)=>{
    if(!id)return
    const e=w.defs.get(id)
    if(e?.ride&&!pool.includes(e))pool.push(e)
  }
  for(const id of priority)add(id)
  if(nearby){
    const near=w.physics.fleet.near(a.p,5.6)
    const distance=(id:string)=>dist(a.p,w.position(id))
    near.sort((x,y)=>distance(x.id)-distance(y.id))
    for(const e of near.slice(0,3))add(e.id)
  }
  const past=all.filter(e=>e.tags?.includes('shared')&&w.state.vehicles[e.id].lastUsed!==undefined)
  const used=(id:string)=>w.state.vehicles[id].lastUsed??0
  past.sort((a,b)=>used(b.id)-used(a.id))
  for(const e of past.slice(0,nearby?6:1))add(e.id)
  return pool
}
