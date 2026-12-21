// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {HZ} from '../kernel/protocol'
import {forward,plane,vadd} from '../kernel/math'
import {canPair,heldBy} from './hands'

/** One transient, world-space shipment. Contents reference the catalogued
 * objects; an order cannot spawn duplicates or move an occupied object. */
export type Parcel={id:string;partner?:string;p:Vec;height:number;at:number;arrival:number;cause:number;yaw:number}
export function orderable(defs:ReadonlyMap<string,Entity>,id:string,partner?:string){
  const first=defs.get(id),second=partner?defs.get(partner):undefined
  return !!first?.grip?.tool&&(!partner||!!second?.grip?.tool&&id!==partner&&canPair(first,second))
}
export const duration=(height:number)=>Math.ceil(HZ*(.52+height*.255))
export function landing(w:World){
  const a=w.actor,p=w.physics,ignore=['player',a.held??'',a.device?.offhand?.id??'']
  const shoulder=vadd(a.p,[0,1.16,0])
  // Search from the player's line of sight. An indoor delivery uses a
  // short lowering; no canopy through a ceiling or crate through glass.
  for(const [angle,d] of [[-.54,1.92],[.54,1.92],[-.88,1.77],[.88,1.77],[.26,1.67],[0,1.38],[-1.31,1.63],[1.37,1.63]]){
    const pos=vadd(a.p,forward(a.yaw+angle),d)
    if(p.outside(pos))continue
    const floor=p.support(pos,.48,.6,ignore)
    if(!floor)continue
    pos[1]=floor.y
    if(!p.canStand(pos,a.held??undefined,.07)||(p.waterAt(pos)?.depth??0)>.08)continue
    const low=vadd(pos,[0,.47,0])
    if(p.cast(shoulder,low,.13,ignore)||p.stream?.data.cover?.cast(shoulder,low))continue
    const top=vadd(low,[0,8.6,0])
    const hit=p.cast(low,top,.43,ignore),panel=p.stream?.data.cover?.cast(low,top)
    const headroom=Math.min(hit?.distance??9,panel?.distance??9)
    // Probe the deployed skirt separately. A lane between two trees or a
    // balcony can admit the carton but not the full span of the canopy.
    const skirt=vadd(pos,[0,1.02,0]),ceiling=vadd(pos,[0,8.36,0])
    const opening=headroom>=4.6?p.cast(skirt,ceiling,.86,ignore):undefined
    const space=Math.min(headroom,opening?opening.distance+1.02:Infinity)
    const height=space>=4.6?Math.min(7,space-1.9):Math.max(.41,Math.min(1.35,headroom-.3))
    return {p:pos,height,yaw:a.yaw+angle,at:w.state.tick,arrival:w.state.tick+duration(height)}
  }
}
export function parcelReach(w:World){
  const a=w.actor,s=w.state,box=s.parcel
  if(!box||s.tick<box.arrival||a.seated||a.riding||a.transition||a.righting||a.loading||a.water?.swimming||
    plane(a.p,box.p)>2.42||Math.abs(a.p[1]-box.p[1])>1.1)return false
  const from=vadd(a.p,[0,1.1,0]),to=vadd(box.p,[0,.31,0])
  return !w.physics.cast(from,to,.07,['player',a.held??'',a.device?.offhand?.id??''])&&
    !w.physics.stream?.data.cover?.cast(from,to)
}
export function parcelCompatible(w:World,id:string,partner?:string){
  const a=w.actor,held=a.held?w.defs.get(a.held):null
  return !heldBy(a,id)&&(!partner||!heldBy(a,partner))&&
    (!a.held||!partner&&!!held&&!a.device?.offhand&&canPair(held,w.defs.get(id)!))
}
