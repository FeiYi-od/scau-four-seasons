// SPDX-License-Identifier: MIT
import type {Entity} from '../content/schema'
import type {Physics} from '../kernel/physics'
import type {Position} from '../kernel/protocol'
import {delta,dot,forward,plane,right,vadd} from '../kernel/math'
import type {Navigation} from './route'
import {parkingOptions,toVehicle} from './riding'

/** Local doors first. Only after nearby geometry is exhausted do we
 * ask for the street at the pedestrian exit. Never project a player
 * straight down from a roof to a possibly sealed level of a building.
 * These are geometric proposals. The live world still has to fit all
 * four tyres and the full chassis and resolve a walk to the doorstep. */
export function* pickupOptions(p:Physics,a:Position,e:Entity,fallback:Position[],navigation:()=>Navigation,load:string[]=[]){
  const s=e.ride!
  yield* parkingOptions(p,a,e.id,fallback,s,load)
  if(!s.cabin||!p.stream?.data.roads)return
  const nav=navigation(),road=nav.outdoor!
  const exit=nav.streetExit(a.p)
  if(!exit)return
  const grid=road.roads
  const candidates:Array<{score:number;spot:Position}>=[]
  const add=(x:number,z:number,yaw:number)=>{
    const k=grid.cell(x,z)
    if(!road.allowed(k,{riding:true})||grid.cost[k]&128)return
    const q=road.point(k)
    if(!road.parking(q))return
    const ahead=forward(yaw),toward=right(yaw)
    const centreCost=grid.cost[k]&63
    const h=plane(q,exit)
    for(const entry of s.cabin!.entry.slice(0,2)){
      const foot=delta(q,toVehicle(entry,yaw,0))
      if(!road.data.inBounds(foot[0],foot[2],1)||p.outside(foot))continue
      // Prefer orientation along a hard surface, with the door facing
      // the exit. Do not use an empty patch behind a fence or across
      // water just because a tyre would fit on it.
      if(dot(delta(exit,q),toward)*Math.sign(entry[0])<-.18)continue
      let grade=0,cost=0
      for(const t of [-.76,0,.76]){
        const pt=vadd(foot,ahead,s.wheelbase*t)
        const cell=grid.cell(pt[0],pt[2])
        if(!road.allowed(cell,{riding:true})||grid.cost[cell]&128){cost=Infinity;break}
        grade=Math.max(grade,Math.abs(road.surfaceAt(pt[0],pt[2])-q[1]))
        cost+=(grid.cost[cell]&63)/3
      }
      if(!Number.isFinite(cost)||grade>.8)continue
      const score=h+grade*6+.12*cost+.07*centreCost
      candidates.push({score,spot:{p:foot,yaw,pitch:0}})
    }
  }
  // Stable ties, a finite set of door positions, and a bound on live
  // shape tests even when a loading bay is full of other vehicles.
  let attempts=0
  for(const [lo,hi] of [[0,4],[5,9],[10,16]]){
    const stride=lo>4?2:1
    for(let dz=-hi;dz<=hi;dz+=stride)for(let dx=-hi;dx<=hi;dx+=stride){
      if(Math.max(Math.abs(dx),Math.abs(dz))<lo)continue
      for(let turn=0;turn<8;turn++)add(exit[0]+dx,exit[2]+dz,turn*Math.PI/4)
    }
    candidates.sort((a,b)=>a.score-b.score)
    for(const {spot} of candidates.slice(0,32)){
      if(++attempts>96)return
      yield {spot,close:false}
    }
    candidates.length=0
  }
}
