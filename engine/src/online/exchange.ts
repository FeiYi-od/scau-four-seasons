// SPDX-License-Identifier: MIT
import {roundParty,localRound} from './types'
import {clamp,dist,look,wave} from '../kernel/math'
import type {RoomActor,RoomFrame} from './types'
import {enrollment} from './venues'

/** Let a stationary participant face the person at the other end of a hand-off. This is a
 * presentation layer, never input: it does not move the camera or save data. */
export class ExchangePose {
  private pair?:[string,string]
  private linger=0
  private angles=new Map<string,number>()
  private when=0

  sample(f:RoomFrame,now:number){
    const p=f.parcel,signed=p&&f.offer&&enrollment(f.offer)
    const available=(a:RoomActor)=>a.mode==='foot'&&(!a.bot||!!f[localRound])&&a.speed<.35&&!f.missing?.includes(a.id)&&!signed?.includes(a.id)
    const nearby=(a:RoomActor,b:RoomActor)=>a.id!==b.id&&available(a)&&available(b)&&
      Math.abs(a.p[1]-b.p[1])<.68&&dist(a.p,b.p)<=3&&dist(a.p,b.p)>.32
    const find=(id:string)=>f.actors.find(a=>a.id===id)
    const giver=p&&find(p.first)
    if(giver&&p?.offerUntil){
      const nearest=f.actors.filter(a=>nearby(giver,a)).sort((a,b)=>dist(a.p,giver.p)-dist(b.p,giver.p))[0]
      this.pair=nearest?[giver.id,nearest.id]:undefined
      this.linger=now+710
    }else if(giver&&p?.accepted&&now<this.linger&&this.pair){
      this.pair=[giver.id,p.accepted]
    }else this.pair=undefined
    const [a,b]=this.pair?.map(find)??[]
    const together=a&&b&&nearby(a,b)
    const s=roundParty(f)
    const relay=s?.phase==='live'&&s.paused===undefined?s.relay:undefined
    const thrower=s&&relay?find(s.players[s.carrier!]):undefined
    const catcher=s&&relay?find(s.players[relay.receiver]):undefined
    const speed=7.2*clamp((now-this.when)/1000,0,.09)
    this.when=now
    const previous=this.angles
    this.angles=new Map()
    return f.actors.map(row=>{
      if(!available(row))return row
      const other=row===thrower?catcher:row===catcher?thrower:together?(row===a?b:row===b?a:undefined):undefined
      if(!other&&!previous.has(row.id))return row
      const goal=other?look(row.p,other.p):row.yaw
      const before=previous.get(row.id)??row.yaw
      const delta=wave(goal-before)
      if(!other&&Math.abs(delta)<=speed)return row
      const yaw=wave(before+clamp(delta,-speed,speed))
      this.angles.set(row.id,yaw)
      return {...row,yaw}
    })
  }
  facing(id:string){return this.angles.get(id)}
}
