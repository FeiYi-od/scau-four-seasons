// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {dist,plane,wave} from '../kernel/math'
import type {RoomActor,BinSample,RoomBin,RoomVehicle} from './types'
import {isBin} from './binProtocol'
import plaza from '../../content/packs/campus.collection.json'

const starts=plaza.entities.filter(e=>e.view?.kind==='wheelieBin')
export const binIds=starts.map(e=>e.id)
export const position=(r:BinSample):Vec=>[r[1]/1000,r[2]/1000,r[3]/1000]

// A bin belongs to the plaza, not to seat i of a particular car. Boarding
// before pickup, releasing a tail and changing tractors all retain the rider.
export class BinBook{
  private rows=new Map<number,RoomBin>()
  private turns=new Map<string,number>()
  constructor(private actors:Map<string,RoomActor>){}
  list(){return this.rows.size?[...this.rows.values()]:undefined}
  parked(driver:string){return this.list()?.find(b=>b.driver===driver&&b.parked)}
  // Keep the last authenticated chassis as an anchor only while its
  // driver is recovering this exact train on foot. Never accept a new
  // car or a replacement chain from a walking player.
  recover(a:RoomActor,v?:RoomVehicle,samples?:BinSample[]){
    const head=this.list()?.find(b=>b.driver===a.id&&b.pose[8]===1)
    if(!head||a.mode!=='foot'||!samples)return false
    const anchor=head.parked??v
    if(!anchor||dist(a.p,anchor.p)>24||!head.parked&&!samples.some(r=>r[7]&&r[8]))return false
    const linked=samples.filter(r=>r[8])
    if(!linked.length||!linked.some(r=>r[0]===head.pose[0])||linked.some(r=>{
      const b=this.rows.get(r[0])
      return b?.driver!==a.id||b.pose[8]!==r[8]||dist(position(b.pose),position(r))>1.1
    }))return false
    if(!head.parked&&v){
      const {driver,passengers,...pose}=v
      head.parked={...pose,speed:0}
    }
    return true
  }
  private bin(n:number):RoomBin{
    const e=starts[n]
    return this.rows.get(n)??{pose:[n,Math.round(e.p[0]*1000),Math.round(e.p[1]*1000),Math.round(e.p[2]*1000),
      Math.round((e.yaw??0)*1000),0,0,0,0]}
  }
  seat(id:string){
    for(const b of this.rows.values())if(b.rider===id)return b
  }
  private follow(b:RoomBin){
    const a=b.rider&&this.actors.get(b.rider)
    if(!a)return
    a.mode='ride';a.p=position(b.pose)
    a.yaw=wave(b.pose[4]/1000+(this.turns.get(a.id)??0))
    a.speed=b.driver&&!this.parked(b.driver)?this.actors.get(b.driver)?.speed??0:0
  }
  glance(id:string,angle:number){
    const b=this.seat(id)
    if(!b)return false
    this.turns.set(id,angle);this.follow(b)
    return true
  }
  board(id:string,n:number,canBoard:(driver:string)=>boolean){
    const a=this.actors.get(id)
    if(!isBin(n)||!starts[n]||!a||a.mode!=='foot'||this.seat(id))return false
    const b=this.bin(n),at=position(b.pose)
    if(b.rider||b.driver===id||b.pose[7]||Math.abs(b.pose[6])>150||
      b.driver&&(!canBoard(b.driver)||Math.abs(this.actors.get(b.driver)?.speed??1)>.45)||
      plane(a.p,at)>1.5||Math.abs(a.p[1]-at[1])>1.24)return false
    this.detach(id)
    b.rider=id
    this.rows.set(n,b);this.follow(b)
    return true
  }
  leave(id:string){
    const b=this.seat(id)
    if(!b)return false
    delete b.rider;this.turns.delete(id)
    const a=this.actors.get(id)
    if(a){a.speed=0;a.mode='foot'}
    return true
  }
  stop(driver:string){
    for(const b of this.rows.values())if(b.driver===driver)this.follow(b)
  }
  detach(driver:string,keep?:Set<number>){
    for(const b of this.rows.values())if(b.driver===driver&&!keep?.has(b.pose[0])){
      delete b.driver;delete b.parked;b.pose=[...b.pose];b.pose[8]=0;this.follow(b)
    }
  }
  update(a:RoomActor,v:RoomVehicle|undefined,samples:BinSample[]){
    // Only accept a contiguous, nearby bridle from this connection's
    // authenticated driver. A second car can't take over another's rope.
    const train=samples.filter(r=>r[8]).sort((l,r)=>l[8]-r[8])
    const keep=new Set<number>()
    const anchor=v??this.parked(a.id)?.parked
    if(anchor){
      let lead=anchor.p
      for(const r of train){
        const old=this.bin(r[0]),at=position(r)
        if(r[8]!==keep.size+1||old.driver&&old.driver!==a.id||!v&&(old.driver!==a.id||old.pose[8]!==r[8])||
          dist(lead,at)>(keep.size?3.25:10)||old.rider&&old.driver!==a.id&&dist(position(old.pose),at)>6)break
        keep.add(r[0]);lead=at
      }
    }
    this.detach(a.id,keep)
    for(const r of samples){
      const b=this.bin(r[0])
      if(r[8]){
        if(!keep.has(r[0]))continue
        b.driver=a.id
      }else{
        // Loose motion is local pushing/settling or righting, never a
        // request to transport a passenger to a different district.
        if(b.driver||dist(position(b.pose),position(r))>(v?3.8:1.1)||
          dist(v?.p??a.p,position(r))>(v?18:10))continue
      }
      b.pose=[...r]
      this.rows.set(r[0],b);this.follow(b)
    }
  }
}
