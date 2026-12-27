// SPDX-License-Identifier: MIT
// The original campus mechanics use the host's one capsule, event journal
// and fixed step. State lives in the current world, including after load.
import type {Vec} from '../../src/content/schema'
import type {World} from '../../src/kernel/world'
import type {Fact} from '../../src/kernel/events'
import {DT,G,type Cmd,type Causes} from '../../src/kernel/protocol'
import {clamp,dist,norm,plane} from '../../src/kernel/math'
import {connected,flightTicks,lineReach,socket,spare,wrist,type Cable,type Wrist} from '../../src/systems/tether'
import {lineSight,pickLine,pullLine,steerFlight} from './dynamics'

type Emit=(type:string,subject:string,target?:string,data?:Record<string,unknown>,cause?:number)=>Fact

export class WristDrive{
  constructor(private world:Pick<World,'actor'|'state'|'physics'>,private emit:Emit,private history:()=>Causes){}
  private get causes(){return this.history()}
  private get state(){return this.world.state}
  private get actor(){return this.world.actor}
  private get physics(){return this.world.physics}
  pull=pullLine
  steer=steerFlight
  lineTarget(){
    const a=this.actor
    if(a.tether?.other)return
    if(!this.state.appearance?.reel||a.held||a.riding||a.seated||a.transition||a.righting||
      a.water?.swimming||this.state.badminton)return
    return a.tether?.next?{host:a.tether.next.host,point:[...a.tether.next.point] as Vec,
      distance:dist(socket(a),a.tether.next.point)}:pickLine(this.physics,a,undefined,true)
  }
  command(c:Extract<Cmd,{type:'tether'}>){
    const a=this.actor,s=this.state,p=this.physics
    if(c.op==='release'){this.detach('release',c.hand);return}
    const hand=a.tether?spare(a.tether):c.hand??'right'
    const hit=pickLine(p,a,c.aim,false,c.op==='cast'&&a.tether?hand:undefined)
    if(!hit){this.emit('tether.missed','player',undefined,{reason:'no-surface',hand});return}
    const travel=flightTicks(hit.distance)
    const cause=this.emit('tether.fired','player',hit.host,{at:hit.point,distance:hit.distance,ticks:travel,hand})
    const shot={host:hit.host,hand,point:hit.point,from:socket(a),start:s.tick,travel,cause:cause.id,length:hit.distance,rate:0,tension:0}
    if(!a.tether)a.tether=shot
    else if(c.op==='transfer')a.tether.next=shot
    else a.tether.other=shot
  }
  private releaseCable(t:Cable,reason:string){
    this.emit('tether.released','player',t.host,{reason,at:t.point,speed:norm(this.actor.v),tension:t.tension,hand:wrist(t)},t.cause)
  }
  detach(reason:string,hand?:Wrist){
    const a=this.actor,t=a.tether
    if(!t)return
    const second=t.other??t.next
    if(hand&&wrist(t)!==hand){
      if(second&&wrist(second)===hand){
        this.releaseCable(second,reason)
        delete t.other;delete t.next
      }
      return
    }
    // Releasing one wrist promotes the other without resetting its spring,
    // flight time, event parent or momentum, even before its tip arrives.
    if(hand&&t.other)a.tether=t.other
    else{
      if(second)this.releaseCable(second,reason)
      delete a.tether
    }
    this.releaseCable(t,reason)
  }
  cable(){
    const a=this.actor,tick=this.state.tick
    let t=a.tether
    if(!t)return
    const relay=t.next
    let previous:string|undefined
    if(relay&&connected(relay,tick)){
      delete t.next
      const miss=lineSight(this.physics,a,relay)
      if(miss)this.emit('tether.missed','player',undefined,{reason:miss,at:relay.point,hand:wrist(relay)},relay.cause)
      else{
        previous=t.host
        if(a.flight?.launch)a.flight.launch.relays++
        this.detach('handoff')
        a.tether=t=relay
      }
    }
    // A shorter second shot can attach first. Test both against the same
    // capsule pose. A blocked line must never cancel a valid partner.
    const other=t.other
    let boost=0
    const check=(b:Cable)=>{
      if(!connected(b,tick))return true
      const fault=lineSight(this.physics,a,b)
      if(fault){this.releaseCable(b,fault);return false}
      if(tick===b.start+b.travel){
        b.length=clamp(dist(socket(a),b.point),2.24,lineReach)
        const hand=wrist(b)
        b.cause=this.emit('tether.attached','player',b.host,{length:b.length,at:b.point,hand},b.cause).id
        if(previous)this.emit('tether.transferred','player',b.host,{from:previous,speed:norm(a.v),at:b.point,hand},b.cause)
        const rise=b.point[1]-socket(a)[1]
        if(!previous&&a.grounded&&rise>.32)boost=Math.max(boost,Math.sqrt(2*G*clamp(rise*.47,.58,5.85)))
        if(!a.grounded||boost)this.causes.jump=b.cause
      }
      return true
    }
    const primary=check(t)
    if(other&&!check(other))delete t.other
    if(!primary){
      const keep=t.other??t.next
      if(keep)t=a.tether=keep
      else{delete a.tether;return}
    }
    if(boost){a.v[1]=boost;a.grounded=false}
    if(connected(t,tick)||t.other&&connected(t.other,tick))return t
  }
  airTrack(depart?:Vec){
    const a=this.actor,tick=this.state.tick
    if(a.grounded||a.seated||a.transition||a.riding||a.water?.swimming){
      delete a.flight
      return
    }
    if(!a.flight&&a.tether&&(connected(a.tether,tick)||a.tether.other&&connected(a.tether.other,tick)))
      a.flight={start:tick,peak:Math.max(a.p[1],depart?.[1]??a.p[1]),
        launch:{at:[...depart??a.p],relays:0,paired:false}}
    const f=a.flight
    if(!f)return
    const t=a.tether
    if(f.launch&&t?.other&&connected(t,tick)&&connected(t.other,tick))f.launch.paired=true
    f.peak=Math.max(f.peak,a.p[1])
    if(a.v[1]>.72)delete f.fall
    if(a.v[1]<-.13&&f.fall===undefined&&(!f.launch||f.peak>f.launch.at[1]+.07)){
      f.fall=tick
      this.emit('actor.apex','player',undefined,{height:a.p[1],speed:norm(a.v),at:[...a.p]},this.causes.jump)
    }
  }
  land(at:Vec){
    const a=this.actor,f=a.flight,l=f?.launch
    if(!f||!l)return
    // Only a real support transition can certify the distance.
    const floor=this.physics.footprint(at,a.held)
    this.emit('flight.landed','player',floor?.id,{at,distance:plane(l.at,at),
      rise:Math.max(f.peak,at[1])-l.at[1],seconds:(this.state.tick-f.start)*DT,
      relays:l.relays,paired:l.paired},this.causes.jump)
  }
}
