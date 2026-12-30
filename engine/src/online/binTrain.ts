// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp,dist,wave} from '../kernel/math'
import type {Save} from '../kernel/protocol'
import type {World} from '../kernel/world'
import {binHeight,type Collection} from '../systems/collection'
import {vehicleQ} from '../systems/riding'
import type {AvatarFrame} from '../view/avatar'
import {binPose} from '../view/vehicle/binPose'
import {binIds,position} from './binBook'
import type {CampusLink} from './link'
import type {VehicleWorld} from './vehicleWorld'
import {rideRange} from './vehicleTrack'
import type {BinRide} from '../systems/binRide'
import {roomDelayMs} from './timeline'
import type {BinSample,RoomBin,RoomFrame} from './types'

type Original={body:Save['objects'][string];bin:Collection['bins'][string]}
type Point={at:number;pose:BinSample}
const mm=(n:number)=>Math.round(n*1000)

// Sample a passenger, the bin's Rapier body and its two rope endpoints on
// the same timeline. A duplicate room tick must not reset the interpolator.
function sample(points:Point[],now:number){
  while(points.length>2&&points[1].at<=now)points.shift()
  const [a,b]=points
  if(!b||now<=a.at)return a.pose
  if(now>=b.at)return b.pose
  const t=(now-a.at)/(b.at-a.at),r:BinSample=[...b.pose]
  for(const i of [1,2,3,5,6])r[i]=a.pose[i]+(b.pose[i]-a.pose[i])*t
  r[4]=a.pose[4]+wave((b.pose[4]-a.pose[4])/1000)*1000*t
  return r
}
export class BinTrain{
  private originals=new Map<string,Original>()
  private tracks=new Map<string,Point[]>()
  private rows=new Map<string,RoomBin>()
  private parked=new Set<string>()
  private readonly ride:BinRide
  private frame?:RoomFrame
  private previous:string[]=[]
  private pending?:{id:string;time:number}
  private released=-Infinity
  private glance=0
  readonly trains=new Map<string,string[]>()
  constructor(private w:World,private link:CampusLink,private emitPose:()=>void,private tell:(s:string)=>void){
    if(!w.binRide)throw Error('请先启用清运列车')
    this.ride=w.binRide
    this.ride.leave(true)
    w.physics.movedBins.clear()
    this.ride.shared=this
  }
  get hint(){
    if(this.ride.seat)return {text:'钻出垃圾桶',seated:true}
    const id=this.ride.target()
    if(id)return {text:this.occupied(id)?'桶里有人':'钻进垃圾桶',seated:false}
  }
  // A visitor arriving during a recovery needs the last parked chassis even
  // while its driver is on foot. Never reserve a duplicate of the local car.
  parkRescue(f:RoomFrame,bodies:VehicleWorld){
    const parked=new Set<string>()
    for(const {parked:anchor,driver} of f.bins??[])if(anchor&&driver&&driver!==this.link.id){
      if(bodies.apply({...anchor,driver,passengers:[]}))parked.add(anchor.id)
    }
    for(const id of this.parked)if(!parked.has(id))bodies.park(id)
    this.parked=parked
  }
  available(id:string){
    const driver=this.rows.get(id)?.driver
    return this.link.sharedBins&&binIds.includes(id)&&(!driver||
      !this.frame?.missing?.includes(driver)&&Math.abs(this.frame?.vehicles?.find(v=>v.driver===driver)?.speed??1)<=.45)
  }
  occupied(id:string){return !!this.rows.get(id)?.rider}
  trainFor(id:string){
    // Guest trains belong to the last complete room frame. Never infer
    // towing order from player distance or save a remote train locally.
    for(const train of this.trains.values())if(train.includes(id))return train
  }
  get passenger(){
    const id=this.ride.seat?.id
    return id?{id,driver:this.rows.get(id)?.driver??'',slot:0}:undefined
  }
  interact(id:string){
    const now=performance.now()
    if(this.passenger){
      if(!this.ride.leave(false,this.frame?.actors,this.link.id))return
      this.release(now)
    }else if(this.occupied(id))this.tell('这个桶里已经有人了')
    else if(!this.pending&&this.available(id)){
      this.emitPose()
      if(this.link.send({op:'bin',bin:binIds.indexOf(id)}))this.pending={id,time:now}
      else this.tell('正在恢复连接')
    }
  }
  private release(now:number){
    this.pending=undefined
    if(this.link.send({op:'alight'}))this.released=now
    this.emitPose()
  }
  // Only the driver reports rope order. Loose updates are emitted on the
  // last release, a physical reverse push or a successful righting action.
  samples(driving:boolean){
    const w=this.w,p=w.physics,c=w.state.collection
    if(!c||!this.link.sharedBins)return
    const train=driving||c.parked||c.spill?c.train:[]
    const changed=new Set([...train,...this.previous,...p.movedBins])
    this.previous=train.slice()
    const out:BinSample[]=[]
    for(const id of changed){
      const i=binIds.indexOf(id),b=c.bins[id]
      if(i<0||!b||p.remoteBins.has(id))continue
      this.originals.delete(id)
      const [x,y,z]=p.p(id)
      const order=train.indexOf(id)+1
      // Publish through the end of settling, including the final rest
      // pose. A late joiner must not find the released tail still leaning.
      if(!order&&(b.pitch||Math.abs(b.roll-b.down*Math.PI/2)>.001))this.previous.push(id)
      out.push([i,mm(x),mm(y),mm(z),mm(wave(b.yaw)),mm(b.pitch),mm(b.roll),b.down,order])
    }
    p.movedBins.clear()
    return out.length?out:undefined
  }
  push(f:RoomFrame,at:number,now:number){
    const w=this.w,c=w.state.collection,p=w.physics,self=this.link.id
    if(!c)return
    // A reconnect may receive a vehicle-only keyframe before the room
    // acknowledges the bin extension. Keep the reserved seat until its table arrives.
    if(!f.bins&&this.passenger&&f.actors.some(a=>a.id===self&&a.mode==='ride'))return
    this.frame=f
    const before=this.rows
    this.rows=new Map();this.trains.clear();p.remoteBins.clear()
    let mine:string|undefined
    for(const b of f.bins??[]){
      const r=b.pose,id=binIds[r[0]]
      if(!c.bins[id])continue
      this.rows.set(id,b)
      if(b.rider===self)mine=id
      const remote=b.driver&&b.driver!==self&&(f.vehicles?.find(v=>v.driver===b.driver)??
        f.bins?.find(head=>head.driver===b.driver&&head.parked)?.parked)
      if(remote){
        p.remoteBins.add(id)
        const train=this.trains.get(remote.id)??[]
        train[r[8]-1]=id;this.trains.set(remote.id,train)
        const clash=c.train.indexOf(id)
        if(clash>=0){
          // A simultaneous claim lost. Keep the prefix and never tow
          // another driver's bin on this machine.
          c.train.splice(clash);c.pending=[]
          if(!c.train.length){delete c.spill;delete c.parked}
          this.tell('这只桶已被同行牵走')
        }
      }
      if(b.driver===self||!remote&&(c.train.includes(id)||p.movedBins.has(id)||this.previous.includes(id))){
        this.tracks.delete(id);continue
      }
      // A stationary room snapshot is not a new movement. Apply it once,
      // then let local support and clearance tests settle the loose bin.
      if(!remote){
        const previous=before.get(id)?.pose
        if(!previous||r.some((v,i)=>previous[i]!==v))this.tracks.set(id,[{at,pose:r}])
        continue
      }
      const points=this.tracks.get(id)??[],last=points.at(-1)
      if(last&&(at<=last.at||at-last.at>420||dist(position(last.pose),position(r))>rideRange(at-last.at,remote.speed)||
        before.get(id)?.driver!==b.driver))points.length=0
      else if(last&&r.every((n,i)=>n===last.pose[i])){
        if(!remote.speed&&(points.length===1||at-last.at>190)){
          points.splice(0,points.length-1);last.at=at
        }
        continue
      }
      points.push({pose:r,at})
      if(points.length>10)points.shift()
      this.tracks.set(id,points)
    }
    for(const id of this.tracks.keys())if(!this.rows.has(id))this.tracks.delete(id)
    const seat=this.ride.seat
    if(seat&&seat.id!==mine){this.ride.leave(true,f.actors,self);this.emitPose()}
    if(mine&&!this.ride.seat){
      if(this.pending?.id===mine&&now-this.pending.time<1600&&this.ride.enter(mine))this.pending=undefined
      else if(now-this.released>400)this.release(now)
    }
    if(this.pending&&(this.occupied(this.pending.id)||now-this.pending.time>1500)){
      this.tell(this.occupied(this.pending.id)?'这个桶里已经有人了':'请靠近停稳的空桶')
      this.pending=undefined
    }
  }
  update(now:number){
    const {w}=this,c=w.state.collection,p=w.physics
    if(!c)return
    for(const [id,points] of this.tracks){
      if(c.train.includes(id)||p.movedBins.has(id))continue
      const row=sample(points,now-roomDelayMs-30),at=position(row),b=c.bins[id]
      if(!row[8])this.tracks.delete(id)
      const yaw=wave(row[4]/1000),pitch=row[5]/1000,roll=row[6]/1000
      if(dist(p.p(id),at)<.0001&&b.yaw===yaw&&b.pitch===pitch&&b.roll===roll&&b.down===row[7])continue
      if(!this.originals.has(id))this.originals.set(id,{bin:{...b},body:p.pose(id)})
      Object.assign(b,{yaw,pitch,roll,down:row[7],floor:at[1]-binHeight(pitch,roll)})
      p.warp(id,at,vehicleQ(yaw,pitch,roll))
    }
    this.ride.follow()
    const seat=this.ride.seat
    if(seat&&now-this.glance>140){
      const turn=clamp(wave(w.actor.yaw-seat.yaw),-1.25,1.25)
      if(this.link.send({op:'glance',turn}))this.glance=now
    }
  }
  pose(who:string,frame:AvatarFrame){
    for(const [id,b] of this.rows)if(b.rider===who)
      return binPose(frame,this.w.position(id),this.w.state.collection!.bins[id],frame.yaw??0,id)
  }
  project(save:Save){
    for(const [id,old] of this.originals){
      const c=save.state.collection
      if(!c||c.train.includes(id)||c.pending.includes(id))continue
      save.objects[id]=structuredClone(old.body)
      c.bins[id]={...old.bin}
    }
  }
  reset(){
    const w=this.w,p=w.physics
    const seated=this.passenger
    this.pending=undefined
    this.ride.leave(true)
    if(seated)this.release(performance.now())
    for(const [id,{body,bin}] of this.originals){
      const c=w.state.collection
      if(!c||c.train.includes(id))continue
      c.bins[id]={...bin}
      p.warp(id,body.p,body.q)
    }
    this.originals.clear();this.tracks.clear();this.rows.clear();this.trains.clear();this.parked.clear()
    this.frame=undefined
    p.remoteBins.clear();p.movedBins.clear();this.previous=[]
  }
  dispose(){
    this.reset()
    if(this.ride.shared===this)this.ride.shared=undefined
  }
}
