// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import type {World} from '../kernel/world'
import {DT,HZ,type TravelState} from '../kernel/protocol'
import {approach,clamp,delta,forward,look,norm,plane,rot,vadd,vec,wave,xyz,yawQ} from '../kernel/math'
import {toVehicle,vehicleBody,vehicleQ} from './riding'
import {bikeAngles,calm} from './balance'
import {rotateBy} from './handPose'

export const bike='clean.mint',patrol='clean.patrol'
type Bin={yaw:number;pitch:number;roll:number;down:number;floor:number;free?:boolean}
export type Collection={
  enabled?:boolean;owner?:string;parked?:boolean;bins:Record<string,Bin>;train:string[];pending:string[];duty:string[]
  phase:number;distance:number;lastYaw:number;load:number;cooldown:number
  lifting?:{id:string;start:number}
  spill?:{start:number;side:number;count:number}
  notice?:{text:string;until:number}
}
export function startCollection(entities:Entity[]):Collection{
  const bins:Record<string,Bin>={},duty:string[]=[]
  const staffed=entities.some(e=>e.id===patrol)
  for(const e of entities)if(e.view?.kind==='wheelieBin'){
    bins[e.id]={yaw:e.yaw??0,pitch:0,roll:0,down:0,floor:e.p[1]-.535}
    if(staffed&&e.id.startsWith('clean.duty'))duty.push(e.id)
  }
  return {bins,duty,train:[],pending:[],phase:0,distance:0,lastYaw:0,load:0,cooldown:0}
}
export function pose(p:Physics,id:string,at:Vec,yaw:number,pitch=0,roll=0){
  const body=p.object(id)
  body.setNextKinematicTranslation(xyz(at))
  body.setNextKinematicRotation(rot(vehicleQ(yaw,pitch,roll)))
}
// Reserve the entire rotated box, including the outer wheel faces.
const binBox=new R.Cuboid(.321,.5355,.321)
const halfTurn=Math.PI/2
// The two branches of the bridle run from the rear eye to the handle.
// Solve the taut line from the outboard side of the rope binding,
// 933 mm above and 95 mm ahead of the upright axle. Moving the palm
// support inside the binding must not change the train's clearance.
export const eyeHeight=1.015
export const leadReach=.69
export function slingPitch(eye:number){
  const drop=Math.sqrt(.324**2-.13**2-.105**2)
  return clamp(Math.atan2(.095,.933)-Math.acos(clamp((eye-drop-.101)/Math.hypot(.933,.095),-1,1)),-.79,-.64)
}
export const towPitch=slingPitch(eyeHeight)
export function binHeight(pitch:number,roll:number){
  return (.536*Math.cos(roll)+.322*Math.abs(Math.sin(roll)))*Math.cos(pitch)-.322*Math.sin(pitch)
}
export function moveBin(p:Physics,id:string,b:Bin,lead:Vec|undefined,lean:number,previous?:string,firstLength=1,angle=towPitch){
  const from=p.p(id)
  if(!lead&&b.pitch===0&&b.roll===b.down*halfTurn)return from
  const gap=lead?plane(from,lead):0
  // At cruise the two parallel 64 cm boxes need 64 / cos(pitch) cm
  // between axles. Leave 6 mm normal clearance, more on a bend.
  const length=previous ? .646/Math.cos(angle) : firstLength
  const distance=lead?clamp(gap-length,0,25*DT):0
  const direction=lead?look(from,lead):b.yaw
  const yaw=lead&&gap>.55?wave(b.yaw+clamp(wave(direction-b.yaw),-7*DT,7*DT)):b.yaw
  const pitch=approach(b.pitch,lead&&!b.down&&Math.abs(b.roll)<.36?angle:0,DT*3.8)
  const roll=approach(b.roll,b.down?b.down*halfTurn:lead?lean:0,DT*(b.down?4.4:3.8))
  const q=vehicleQ(yaw,pitch,roll),turn=rot(q)
  const peer=previous?p.object(previous):undefined
  const ignore=previous?[id,previous]:[id]
  // The passenger moves with the bin as it settles after a release.
  if(p.occupiedBin===id)ignore.push('player')
  const height=binHeight(pitch,roll)
  const axis=forward(direction)
  // The preceding body has already reserved its next pose. Test against
  // that exact orientation, not the old broad-phase proxy one tick behind.
  function candidate(step:number){
    const at=vadd(from,axis,step)
    const floor=step?p.support([at[0],b.floor,at[2]],.19,.26,[id]):{y:b.floor}
    if(!floor)return
    at[1]=floor.y+height
    if(peer&&binBox.intersectsShape(xyz(at),turn,binBox,peer.nextTranslation(),peer.nextRotation()))return
    if(p.blocked(at,binBox,ignore,q))return
    return at
  }
  let at=candidate(distance)
  // Unhooking at rest rotates the lower lip towards the bin in front.
  // Let the free wheels roll back a few millimetres if the arc is blocked.
  if(!at&&!lead&&!b.down&&b.pitch<0)at=candidate(-.012)??candidate(-.026)
  if(!at&&distance&&peer){
    // Only pull as far as the outside corners and changing pitch allow.
    let lo=0,hi=distance
    for(let i=0;i<7;i++){
      const mid=(lo+hi)/2,fit=candidate(mid)
      if(fit){at=fit;lo=mid}else hi=mid
    }
  }
  if(!at)return
  pose(p,id,at,yaw,pitch,roll)
  Object.assign(b,{yaw,pitch,roll,floor:at[1]-height})
  return at
}
export function hitch(e:Entity):Vec{
  const body=e.body!
  if(body.shape!=='box')throw Error('Expected vehicle box')
  // The cart operator walks behind the handle. Route the lead round
  // the outside of the pusher, keeping the first bin clear of their feet.
  if(e.ride?.cart)return [0,.21,e.ride.seat[2]-e.ride.offset[2]+.44]
  if(e.view?.kind==='collectionBike')return [0,eyeHeight-.55,.824]
  const [,height,length]=body.size
  return [0,Math.min(.54,height*.68)-height/2,length*.5+.015]
}
// When backing, the touching bins move as one supported pack. Reserve the
// full step before the chassis advances: an obstruction at the tail stops
// the driver too. Use the current relative poses, including slack at a bend.
export function reverseTrain(c:Collection,p:Physics,e:Entity,origin:Vec,startYaw:number){
  const moving=c.train.slice()
  const ignore=[e.id,'player',...moving]
  const spec=e.ride!
  const body=p.object(e.id)
  const initial=new Map<string,number>()
  // Extend only this step's contact set. A bumper never ties a rope or
  // takes ownership of a bin. Patrol equipment stays with its operator.
  function push(id:string){
    if(!Object.hasOwn(c.bins,id)||c.bins[id].free||c.duty.includes(id)||ignore.includes(id)||p.remoteBins.has(id))return false
    moving.push(id);ignore.push(id)
    return true
  }
  return {ids:c.train,push,reserve:(foot:Vec,yaw:number,pitch:number,roll:number)=>{
    const turn=wave(yaw-startYaw)
    const centre=vehicleBody(foot,spec,yaw,pitch,roll)
    const hull=rot(vehicleQ(yaw,pitch,roll))
    const steps:{id:string;at:Vec;angle:number;floor:number;rotation:ReturnType<typeof rot>}[]=[]
    for(const id of moving){
      const b=c.bins[id],from=p.p(id)
      if(!initial.has(id))initial.set(id,b.yaw)
      const at=vadd(foot,toVehicle(delta(from,origin),turn,0))
      at[0]=Math.fround(at[0]);at[2]=Math.fround(at[2])
      const ground=p.support([at[0],b.floor,at[2]],.19,.26,ignore)
      if(!ground||p.outside(at))return 'road.edge'
      // Spawned bins rest at y=.535, half a millimetre inside our
      // conservative shell. Reserve the same floor clearance as moveBin.
      const height=binHeight(b.pitch,b.roll)
      at[1]=Math.fround(ground.y+height)
      const angle=wave(initial.get(id)!+turn),q=vehicleQ(angle,b.pitch,b.roll),rotation=rot(q)
      let hit=p.blocked(at,binBox,ignore,q)
      while(hit&&push(hit))hit=p.blocked(at,binBox,ignore,q)
      if(hit)return hit
      for(let i=0;i<body.numColliders();i++){
        if(binBox.intersectsShape(xyz(at),rotation,body.collider(i).shape,xyz(centre),hull))return id
      }
      for(const other of steps){
        if(plane(at,other.at)<1.9&&binBox.intersectsShape(xyz(at),rotation,binBox,xyz(other.at),other.rotation))return id
      }
      steps.push({id,at,angle,floor:ground.y,rotation})
    }
    for(const {id,at,angle,floor} of steps){
      const b=c.bins[id]
      b.yaw=angle;b.floor=floor
      if(!c.train.includes(id))p.movedBins.add(id)
      pose(p,id,at,angle,b.pitch,b.roll)
    }
    return null
  }}
}


export const liftReachTicks=18,liftTicks=72

// Detach without teleporting a bike, player or bin. Release the lean under
// collision checks for up to one second. A blocked bin stays where it fits.
export function disband(c:Collection){
  delete c.owner;delete c.enabled;delete c.lifting;delete c.spill;delete c.parked;delete c.notice
  c.train=[];c.pending=[];c.load=c.lastYaw=c.cooldown=0
  let ticks=0
  for(const [id,b] of Object.entries(c.bins))if(!c.duty.includes(id)){
    if(b.free)continue
    if(b.pitch||b.roll)ticks=90
    b.down=0
  }
  return ticks
}
export function settleLoose(c:Collection,p:Physics){
  let moving=false
  for(const [id,b] of Object.entries(c.bins)){
    if(b.free||p.remoteBins.has(id)||(!b.pitch&&!b.roll)||c.duty.includes(id))continue
    moving=true
    if(plane(p.p(id),vec(p.object(id).nextTranslation()))<.00001)moveBin(p,id,b,undefined,0)
  }
  return moving
}

type Emit=(type:string,subject:string,target:string,data:Record<string,unknown>)=>void
function notice(s:TravelState,text:string){
  s.collection!.notice={text,until:s.tick+HZ*2}
}

// Lifting requires an empty hand, a stable footing and a clear reach to
// one fallen bin. A released bin cannot be righted by driving past it.
export function fallenInReach(s:TravelState,p:Physics){
  const c=s.collection,a=s.actor
  if(!c||c.lifting||a.riding||a.seated||a.held||a.transition||a.righting||!a.grounded||a.water?.swimming)return
  const hand=vadd(a.p,[0,.86,0])
  let nearest:string|undefined,range=1.42
  for(const [id,b] of Object.entries(c.bins)){
    if(!b.down||c.duty.includes(id)||p.remoteBins.has(id)||p.occupiedBin===id)continue
    if(c.train.includes(id)&&(!c.owner||Math.abs(s.vehicles[c.owner].speed)>.15||
      c.spill&&s.tick-c.spill.start<c.spill.count*8+42))continue
    const at=p.p(id),gap=plane(a.p,at)
    if(gap>range||Math.abs(b.floor-a.p[1])>.58||p.cast(hand,at,.035,['player',id]))continue
    nearest=id;range=gap
  }
  return nearest
}
// A rotating bin sweeps up to 70 cm from its centre. Reserve that arc
// plus the player's capsule before the hands take the load.
export function tooClose(s:TravelState,p:Physics,id:string){
  const c=s.collection!
  return (c.train.includes(id)?c.train:[id]).some(key=>plane(s.actor.p,p.p(key))<1.01)
}
export function liftBins(s:TravelState,p:Physics){
  const id=fallenInReach(s,p)
  if(!id)return false
  const c=s.collection!
  if(tooClose(s,p,id)){
    notice(s,'退半步，给桶留出扶正空间')
    return true
  }
  c.lifting={id,start:s.tick}
  s.actor.v=[0,0,0]
  return true
}
export function rightBins(s:TravelState,p:Physics,emit:Emit){
  const c=s.collection!,lift=c.lifting!
  const age=s.tick-lift.start
  if(age>=liftTicks)delete c.lifting
  if(age!==liftReachTicks)return
  const id=lift.id,linked=c.train.includes(id)
  for(const key of linked?c.train:[id]){
    const b=c.bins[key]
    if(b.free){
      const at=p.p(key)
      const floor=p.support([at[0],Math.max(b.floor,at[1]),at[2]],.5,2.5,[key,'player'])
      const y=(floor?.y??b.floor)+.535
      p.freeBin(key,false)
      p.warp(key,[at[0],y,at[2]],yawQ(b.yaw))
      b.floor=y-.535
      b.pitch=0;b.roll=0
      delete b.free
    }
    b.down=0
    p.movedBins.add(key)
    emit('tow.righted','player',key,{})
  }
  if(linked){
    delete c.spill
    c.cooldown=s.tick+HZ
    c.load=0
  }
  notice(s,linked?'整队扶正，回车旁继续牵引':'垃圾桶已扶正')
}

// Both the visitor motor and the campus solver contact the same body.
// Only release a parked bin on actual contact, never on an approach sweep.
export function releaseBin(w:World,id:string){
  const c=w.state.collection,b=c?.bins[id],p=w.physics
  if(!b||!c||c.duty.includes(id)||c.train.includes(id)||c.pending.includes(id)||c.lifting?.id===id||
    p.remoteBins.has(id)||p.occupiedBin===id||w.binRide?.shared?.occupied(id))return false
  b.free=true
  if(!p.looseBins.has(id))p.freeBin(id,true)
  return true
}

// Loose bodies belong to the world, even after the towing app is removed.
export function looseBins(c:Collection,w:World){
  const p=w.physics
  for(const id of p.looseBins){
    const b=c.bins[id]
    if(!b?.free||p.remoteBins.has(id))continue
    const o=p.object(id)
    if(o.isSleeping()){
      // An upright bin nudged out of the way is available for a rider
      // or a tow again. Preserve the actual resting position and yaw.
      if(!b.down&&rotateBy([0,1,0],p.q(id))[1]>.999){
        p.freeBin(id,false)
        delete b.free
        p.movedBins.add(id)
      }
      continue
    }
    const at=p.p(id),q=p.q(id)
    p.ensure(at)
    const lin=vec(o.linvel()),ang=vec(o.angvel())
    const floor=p.support([at[0],at[1]+.2,at[2]],.6,3.2,[id,'player'])
    if(floor)b.floor=floor.y
    const up=rotateBy([0,1,0],q)
    if(up[1]<.62)b.down=1
    else if(up[1]>.86&&calm(lin,ang))b.down=0
    b.yaw=bikeAngles(q).yaw
    b.pitch=0;b.roll=0
    // A loose prop can transfer an impulse, never a seated rider or a remote chain.
    const hit=p.binHits.get(id)
    if(hit&&hit.impulse>1.8&&!c.bins[hit.target]?.free&&releaseBin(w,hit.target)){
      const ob=p.object(hit.target)
      const dir=delta(p.p(hit.target),at)
      const hLen=Math.hypot(dir[0],dir[2])||1
      const nx=dir[0]/hLen,nz=dir[2]/hLen
      const spd=clamp(norm(lin)*.72+hit.impulse*.08,1.8,4.2)
      ob.setLinvel(xyz([nx*spd,.55,nz*spd]),true)
      ob.setAngvel(xyz([nz*spd*1.45,clamp(lin[0]*nz-lin[2]*nx,-1.1,1.1),-nx*spd*1.45]),true)
    }
  }
}
