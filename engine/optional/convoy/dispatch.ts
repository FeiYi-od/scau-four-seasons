// SPDX-License-Identifier: MIT
// Qiongkura, scau-wushan #49 and #62. Hot-loaded from campus.convoy.
import type {Entity,Vec} from '../../src/content/schema'
import type {Physics} from '../../src/kernel/physics'
import {DT,HZ,type TravelState} from '../../src/kernel/protocol'
import {clamp,delta,dot,forward,look,plane,vadd,vec,wave} from '../../src/kernel/math'
import {toVehicle} from '../../src/systems/riding'
import {bike,patrol,leadReach,eyeHeight,slingPitch,towPitch,moveBin,hitch,pose,liftReachTicks,liftTicks} from '../../src/systems/collection'

type Emit=(type:string,subject:string,target:string,data:Record<string,unknown>)=>void
function notice(s:TravelState,text:string){
  s.collection!.notice={text,until:s.tick+HZ*2}
}
function release(s:TravelState,from:number,reason:string,emit:Emit){
  const c=s.collection!
  c.pending=[]
  c.cooldown=s.tick+(reason==='manual'?45:HZ)
  const loose=c.train.splice(from)
  if(!c.train.length)delete c.spill
  if(!loose.length)return
  emit('tow.released',c.owner!,loose[0],{count:loose.length,reason})
  notice(s,reason==='obstacle'?'拖绳受阻，后段已脱钩':'已解开 '+loose.length+' 个桶')
}
export function toggleTow(s:TravelState){
  const c=s.collection!
  c.enabled=!c.enabled
  c.pending=[]
  notice(s,c.enabled?'自动接桶已开启':c.train.length?'停止接桶，已挂的桶仍保留':'自动接桶已关闭')
}
// A towing bridle is external to the load bay. Never drag a convoy
// through scenery when its tractor is lifted onto a different surface.
// Call only after the destination and the driver's exit have been reserved.
export function detachForRecovery(s:TravelState,id:string,yaw:number,emit:Emit){
  const c=s.collection
  if(!c||c.owner!==id)return
  if(c.train.length||c.pending.length)release(s,0,'recovery',emit)
  c.load=0
  c.lastYaw=yaw
  delete c.parked
}
export function unload(s:TravelState,emit:Emit){
  const c=s.collection!
  if(c.train.length)release(s,c.train.length-1,'manual',emit)
}

// Parameterise the plaza oval by arc length. Both the driver and the
// player use the same trailing constraints; the bins never sample the oval.
function route(t:number):Vec{return [123-12*Math.cos(t),.65,483-6.2*Math.sin(t)]}
function follow(s:TravelState,p:Physics,ids:string[],head:Vec,yaw:number,load:number,emit:Emit,owner:string){
  const c=s.collection!
  // First link starts behind the saddle. Each following link pivots at
  // the previous bin, so a turn propagates from the front to the tail.
  // Leave room for the rear corner swept by a steering bike. Pay out
  // at most 12 cm, recovering it as soon as the bars straighten.
  const arc=owner===bike?Math.min(.12,Math.abs(s.vehicles[owner].steer)*.88):0
  const firstLength=owner===bike||owner===patrol ? leadReach+arc : 1
  const angle=ids.length&&(owner===bike||owner===patrol)?slingPitch(head[1]-c.bins[ids[0]].floor):towPitch
  let lead=head
  for(let i=0;i<ids.length;i++){
    const id=ids[i],b=c.bins[id]
    const at=p.p(id),gap=plane(at,lead)
    const prev=i?ids[i-1]:owner
    if(ids===c.train&&!c.spill&&(gap>2.8||p.cast(lead,at,.035,[prev,id,'player'])||
        (!i&&dot(delta(head,at),forward(yaw))<.3))){
      release(s,i,'obstacle',emit)
      break
    }
    // While reeling in from the side, keep the entire turned rim
    // behind the bumper until the axle has lined up with the bike.
    const bearing=i?0:wave(look(at,head)-yaw)
    const reach=i?0:(firstLength+.27*Math.abs(Math.sin(bearing)))/Math.max(.4,Math.cos(bearing))
    const next=moveBin(p,id,b,lead,clamp(-load*(1+Math.min(i,7)*.36)*.013,-.30,.30),i?prev:undefined,reach,angle)
    if(!next&&gap>1.75){
      if(ids===c.train&&!c.spill)release(s,i,'obstacle',emit)
      break
    }
    lead=next??p.p(id)
  }
}
// Lifting requires an empty hand, a stable footing and a clear reach to
// one fallen bin. A released bin cannot be righted by driving past it.
export function fallenInReach(s:TravelState,p:Physics){
  const c=s.collection,a=s.actor
  if(!c||c.lifting||a.riding||a.seated||a.held||a.transition||a.righting||!a.grounded||a.water?.swimming)return
  const hand=vadd(a.p,[0,.86,0])
  let nearest:string|undefined,range=1.42
  for(const [id,b] of Object.entries(c.bins)){
    if(!b.down||c.duty.includes(id)||p.remoteBins.has(id))continue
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
function advanceLift(s:TravelState,p:Physics,emit:Emit){
  const c=s.collection!,lift=c.lifting!
  const age=s.tick-lift.start
  if(age>=liftTicks)delete c.lifting
  if(age!==liftReachTicks)return
  const id=lift.id,linked=c.train.includes(id)
  for(const key of linked?c.train:[id]){
    c.bins[key].down=0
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
function collect(s:TravelState,p:Physics,head:Vec,yaw:number,emit:Emit,width:number){
  const c=s.collection!,ahead=forward(yaw),host=c.owner!
  for(const [id,b] of Object.entries(c.bins)){
    if(c.duty.includes(id)||c.train.includes(id)||p.remoteBins.has(id))continue
    const point=p.p(id)
    if(Math.abs(head[1]-point[1])>.85||plane(head,point)>width/2+1.65||p.cast(head,point,.04,[host,id,'player']))continue
    if(b.down||Math.abs(b.roll)>.05)continue
    if(!c.pending.includes(id))c.pending.push(id)
  }
  // Reserve on passing the bike, couple only when the last hitch arrives.
  // No rope across the whole train and no teleporting through a wall.
  const last=c.train.at(-1),tail=last?p.p(last):head
  const axis=last?forward(c.bins[last].yaw):ahead
  c.pending=c.pending.filter(id=>!p.remoteBins.has(id)&&plane(head,p.p(id))<c.train.length*1.6+4)
  const index=c.pending.findIndex(id=>{
    const point=p.p(id)
    return dot(delta(tail,point),axis)>(last ? .3 : .95)&&plane(tail,point)<(last?2.2:2.45)&&
      Math.abs(tail[1]-point[1])<.85&&!p.cast(tail,point,.04,[last??host,id,'player'])
  })
  if(index<0)return
  const [id]=c.pending.splice(index,1)
  c.train.push(id)
  emit('tow.attached',host,id,{count:c.train.length})
}
// A longer train sways more, but the tail cannot multiply a gentle
// correction without limit. At eight bins the threshold is still 5.94 m/s².
export const tipLimit=(count:number)=>6.9/(1+.032*clamp(count-3,0,5))
export function advanceCollection(s:TravelState,p:Physics,emit:Emit,vehicle?:Entity){
  const c=s.collection!,v=vehicle&&s.vehicles[vehicle.id]
  if(c.lifting)advanceLift(s,p,emit)
  if(!vehicle||c.owner&&vehicle.id!==c.owner)delete c.enabled
  if(!c.enabled&&c.pending.length)c.pending=[]
  // Keep the bridle on the parked vehicle through the whole recovery,
  // even when the rider steps away or saves before remounting.
  if(!vehicle&&c.train.length&&(c.spill||c.parked)){
    c.parked=true
    c.pending=[]
    c.load=0
    for(const id of c.train)moveBin(p,id,c.bins[id],undefined,0)
  }else if(c.owner!==vehicle?.id){
    if(c.train.length||c.pending.length)release(s,0,'park',emit)
    c.owner=vehicle?.id
    c.load=0
    c.lastYaw=v?.yaw??0
  }
  if(vehicle||!c.train.length)delete c.parked
  if(vehicle&&v&&vehicle.body?.shape==='box'){
    // The driver has scheduled this tick’s movement. Pull from its end pose
    // so the first rope does not stretch by speed / HZ during acceleration.
    const head=vadd(vec(p.object(vehicle.id).nextTranslation()),toVehicle(hitch(vehicle),v.yaw,v.pitch,v.roll))
    if(c.enabled&&!c.spill&&v.speed>.2&&s.tick>=c.cooldown)collect(s,p,head,v.yaw,emit,vehicle.body.size[0])
    // Keyboard steering goes straight to full deflection. Build roll over
    // a sustained turn, then unload quickly when straightening or braking.
    const lateral=clamp(v.speed*wave(v.yaw-c.lastYaw)*HZ,-10,10)
    const easing=c.load*lateral<0||Math.abs(lateral)<Math.abs(c.load)
    c.load+=(lateral-c.load)*(easing?.1:.024)
    const count=c.train.length
    if(!c.spill&&count>=3&&Math.abs(v.speed)>4.4&&Math.abs(c.load)>tipLimit(count)&&s.tick>=c.cooldown){
      c.spill={start:s.tick,side:-Math.sign(c.load),count}
      c.pending=[]
      notice(s,'连环翻桶！下车后靠近倒桶扶正')
    }
    // Each taut link passes the overturning moment toward the driver.
    // Retain the original indices if a player manually drops the tail.
    if(c.spill){
      const {start,side,count:initial}=c.spill
      const elapsed=s.tick-start
      for(let i=count-1;i>=0;i--){
        const id=c.train[i],b=c.bins[id]
        if(!b.down&&elapsed>=(initial-1-i)*8){
          b.down=side
          emit('tow.tipped',vehicle.id,id,{speed:Math.abs(v.speed),count})
        }
      }
    }
    if(v.speed<0&&!c.spill)c.pending=[]
    else follow(s,p,c.train,head,v.yaw,c.load,emit,vehicle.id)
    c.lastYaw=v.yaw
  }
  for(const [id,b] of Object.entries(c.bins)){
    if(c.train.includes(id)||c.duty.includes(id)||p.remoteBins.has(id))continue
    // A pushed loose bin already owns this tick's translation. Resume
    // settling once the bumper moves away.
    if(v&&v.speed<0&&plane(p.p(id),vec(p.object(id).nextTranslation()))>.00001)continue
    moveBin(p,id,b,undefined,0)
  }
  if(!c.duty.length||plane(s.actor.p,[123,.1,483])>95)return
  const at=route(c.phase),next=c.phase+2.45*DT/Math.hypot(12*Math.sin(c.phase),6.2*Math.cos(c.phase))
  const to=route(next),yaw=look(at,to)
  const convoy=[patrol,...c.duty]
  if(!c.duty.some(id=>{
    const b=c.bins[id],pos=p.p(id)
    return p.box(vadd(pos,forward(b.yaw),.18),[.77,1.01,1.08],convoy,b.yaw)
  })&&!p.box(vadd(to,forward(yaw),.4),[.78,1.03,2.25],[patrol],yaw)&&
     !c.duty.some(id=>plane(s.actor.p,p.p(id))<.85)){
    c.phase=next%(Math.PI*2)
    c.distance+=plane(at,to)
    pose(p,patrol,to,yaw)
    const rear=vadd(to,forward(yaw),-.824)
    rear[1]+=eyeHeight-.55
    follow(s,p,c.duty,rear,yaw,0,emit,patrol)
  }
}
