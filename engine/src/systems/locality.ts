// SPDX-License-Identifier: MIT
import type {Entity,Vec,WorldDef} from '../content/schema'
import type {Roads,Way} from '../content/roads'
import {clamp,plane} from '../kernel/math'
import {playerInZone} from '../kernel/zones'

type Address={name:string;region:string;area?:string;reference?:string;kind:'zone'|'landing'|'street'|'district'|'map'}
type Segment={way:Way;x:number;z:number;dx:number;dz:number}
const tile=(x:number,z:number)=>Math.floor(x/40)*65536+Math.floor(z/40)
const area=(e?:Entity)=>e?.tags?.find(t=>t.startsWith('district.'))?.slice(9)

/** Labels are contextual hints, never triggers. Headquarters/administrative
 * boundaries are not implied by the interpolation between survey points. */
export class Locality{
  private sections=new Map<number,Segment[]>()
  private labels=new Map<string,string>()
  private zones:Entity[]
  private stops:Entity[]
  constructor(private def:WorldDef,private roads?:Roads){
    this.zones=def.entities.filter(e=>e.zone?.place).sort((a,b)=>(b.zone!.priority??0)-(a.zone!.priority??0))
    this.stops=def.entities.filter(e=>e.anchor?.travel)
    if(!roads)return
    for(const [key,name] of roads.meta.districts)this.labels.set(key,name)
    for(const way of roads.meta.roads){
      if(!way[1])continue
      for(let k=1;k<way[4].length;k++){
        const [x,z]=way[4][k-1],[u,v]=way[4][k],r=way[2]/2+3
        if(x===u&&z===v)continue
        const s={way,x,z,dx:u-x,dz:v-z}
        for(let i=Math.floor((Math.min(x,u)-r)/40);i<=Math.floor((Math.max(x,u)+r)/40);i++){
          for(let j=Math.floor((Math.min(z,v)-r)/40);j<=Math.floor((Math.max(z,v)+r)/40);j++){
            const key=i*65536+j
            if(!this.sections.has(key))this.sections.set(key,[])
            this.sections.get(key)!.push(s)
          }
        }
      }
    }
  }
  private street([x,y,z]:Vec){
    const upper=this.roads?.upper(x,z)
    let road:Way|undefined,best=Infinity
    for(const s of this.sections.get(tile(x,z))??[]){
      const u=x-s.x,v=z-s.z
      const t=clamp((u*s.dx+v*s.dz)/(s.dx*s.dx+s.dz*s.dz))
      const d=Math.hypot(u-s.dx*t,v-s.dz*t)
      if(d>2.5+s.way[2]*.5||d>=best)continue
      if(upper!==undefined&&Math.abs(upper-y)>2&&s.way[1].includes('桥'))continue
      best=d;road=s.way
    }
    return road
  }
  at(p:Vec):Address{
    const zone=this.zones.find(e=>playerInZone(p,e))
    const roads=this.roads
    if(!roads)return zone?{name:zone.name,kind:'zone',region:this.def.title,reference:zone.id}:
      {name:this.def.title,kind:'map',region:''}
    let closest:Entity|undefined,nearest=Infinity,landing:Entity|undefined,best=Infinity
    for(const e of this.stops){
      const gap=plane(e.p,p)
      if(gap<nearest&&area(e)){nearest=gap;closest=e}
      const dy=Math.abs(e.p[1]-p[1]),inside=e.tags?.includes('interior')
      if(dy>(inside?.9:1.8)||gap>(inside?11:15)||!area(e))continue
      if(gap+dy*3<best){best=gap+dy*3;landing=e}
    }
    const key=area(zone)??area(landing)??(nearest<=150?area(closest):undefined)??roads.district(p[0],p[2])[0]
    const region=this.labels.get(key)!
    // At a two-way door, share the location reference with the marker.
    // Farther inside the named room still takes precedence.
    if(zone&&landing?.anchor?.transfer?.room===zone.id&&best<(landing.anchor.transfer.landing?.radius??0))
      return {name:landing.name,kind:'landing',region,area:key,reference:landing.id}
    if(zone)return {name:zone.name,kind:'zone',region,area:key,reference:zone.id}
    if(landing)return {name:landing.name,kind:'landing',region,area:key,reference:landing.id}
    const street=this.street(p)
    if(street)return {name:street[1],kind:'street',region,area:key,reference:street[0]}
    return {name:region,kind:'district',region:this.def.title.split(' · ').at(-1)!,area:key}
  }
}
