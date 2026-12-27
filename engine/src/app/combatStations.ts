// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {forward,look,vadd} from '../kernel/math'

// Use authored campus objects and ordinary visit commands. Resetting a
// station reopens an in-memory checkpoint, never a user's saved journey.
export const stations=[
  {id:'town.he',range:1.115,angle:1.001},
  {id:'sport.entryball',range:.98,angle:.10},
  {id:'clean.bin0',range:1.16,angle:Math.PI},
  {id:'fleet.blue',range:1.15,angle:1.5*Math.PI}
] as const
export function setupStation(w:World,i:number,separate=false){
  const station=stations[i]
  if(!station||!w.defs.has(station.id))return
  const p=w.physics,at=p.p(station.id)
  // Distance comparison uses the same commands and the same resident.
  // Change only the initial foot position, never the reach or response.
  const a=vadd(at,forward(station.angle),station.range+(i===0&&separate?.70:0))
  const foot:Vec=[a[0],.116,a[2]]
  p.ensure(foot)
  const floor=p.support(foot,.5,.85,['player',station.id])
  if(!floor)return
  foot[1]=floor.y+.016
  const yaw=look(foot,at)
  if(!p.canStand(foot)||!w.run({type:'visit',p:foot,yaw,pitch:-.105}).some(e=>e.type==='actor.travelled'))return
  w.advance(6)
  return {foot:[...w.actor.p] as Vec,yaw}
}
// Previous local links still enter at the same spot. Do not snapshot or
// reset a living world when a player interacts with someone or walks away.
export function walkIn(w:World,query:string|null){
  if(w.def.id!=='campus'||!query)return false
  const i=/^[1-4]$/.test(query)?Number(query)-1:0
  return !!setupStation(w,i)
}

export function practice(w:World,query:string|null){
  if(w.def.id!=='campus'||!query||!stations.every(e=>w.defs.has(e.id)))return
  const index=/^[1-4]$/.test(query)?Number(query)-1:0
  const baseline=w.save(),origin=setupStation(w,index)
  if(!origin)return
  return {index,origin,reset:(i:number,separate=false)=>{
    w.load(baseline)
    return setupStation(w,i,separate)
  }}
}
export type Practice=NonNullable<ReturnType<typeof practice>>
