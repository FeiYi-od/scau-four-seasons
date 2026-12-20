// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {delta,dot,forward,look,plane,right,vadd,wave} from '../kernel/math'
import {vehicleBody,vehicleClearance,vehicleQ} from './riding'
import {parkingPose} from './chassis'
import type {Service} from './shuttleService'
import {lanes,services} from './shuttleLines'

export const serviceLanes=new Map([...services].map(([id,line])=>[id,lanes(line)]))
// One conservative horizon shared with the renderer. Use the larger budget
// even on software renderers, in photo mode, and during an orbit.
export const serviceRange=118
const margin=serviceRange+9

/** Walk the incoming lane backwards by arc length. Never use a nearby point
 * on an opposite lane. Avoid rejoining right on a bend with no run-up. */
function* approaches(path:Vec[]){
  let after=0,next=margin+6
  for(let i=path.length-2;i>=0&&after<305;i--){
    const a=path[i],b=path[i+1],length=plane(a,b)
    if(length>12){
      next=Math.max(next,after+9)
      for(;next+3<=after+length&&next<305;next+=14){
        const at=vadd(b,delta(a,b),(next-after)/length)
        yield {at,segment:i,yaw:look(a,b),remaining:next}
      }
    }
    after+=length
  }
}

/** An empty, unseen bus can be dispatched onto the same physical line.
 * No timer ever forces a visible relocation. Never abandon a caller aboard,
 * a passenger in the doorway, a person on the roof, or a load on the body. */
export function joinApproach(w:World,id:string,s:Service,remaining:number){
  const p=w.physics,v=w.state.vehicles[id],a=w.actor,here=p.p(id)
  const e=w.defs.get(id)!,spec=e.ride!
  if(s.pickup===undefined||e.body?.shape!=='box'||remaining<margin+15||
    a.seated?.host===id||a.transition?.host===id||a.riding===id||s.exit||s.hail||
    plane(here,a.p)<margin||v.coast||v.axles?.air)return
  const [width,height,length]=e.body.size
  if(p.box(vadd(here,[0,.34,0]),[width+.24,height+.88,length+.28],[id],v.yaw,true))return
  const line=services.get(id)!,station=line.stops[s.pickup]
  const stop=(s.pickup+line.stops.length-1)%line.stops.length
  const leg=serviceLanes.get(id)![stop]
  for(const {at,segment,yaw,remaining:metres} of approaches(leg)){
    if(metres+15>=remaining)break
    if(plane(at,a.p)<margin||plane(at,here)<12)continue
    at[1]=station.at[1]-spec.offset[1]
    p.ensure(at)
    const road=p.support(at,5,7,[id])
    if(!road)continue
    at[1]=road.y
    if(p.dryEdge(at))continue
    const fit=parkingPose(p,e,at,yaw)
    if(!fit||vehicleClearance(p,e,fit.p,yaw,fit.pitch,0,true,fit.roll)||
      vehicleClearance(p,e,fit.p,yaw,fit.pitch,0,false,fit.roll))continue
    const pos=vehicleBody(fit.p,spec,yaw,fit.pitch,fit.roll)
    if(plane(pos,a.p)<margin)continue
    p.warp(id,pos,vehicleQ(yaw,fit.pitch,fit.roll))
    delete v.engine;delete v.axles;delete v.corners;delete v.springs
    Object.assign(v,{pitch:fit.pitch,roll:fit.roll,yaw,speed:0,steer:0,steerRate:0,support:1})
    delete s.turnback;delete s.guestAt;delete s.departAt;delete s.callAt;delete s.door;delete s.doorYaw
    Object.assign(s,{initial:false,stop,segment,phase:'driving',since:w.state.tick,brake:false,turn:0,throttle:0,halt:0})
    return {stop:station.name,p:pos}
  }
}

/** Project the hand signal onto the lane currently being driven. Limit the
 * sight line at bends. A player across a wall or on a roof cannot flag down
 * a passing shuttle. Hailing reserves a pause, never a sixth station. */
export function hailPoint(w:World,id:string,requireLook=false):Vec|undefined{
  const v=w.state.vehicles[id],s=v?.service,a=w.actor
  if(!s||s.hail||s.turnback||s.exit||s.phase!=='driving'||v.speed<.15||
     a.seated||a.riding||a.transition||a.loading||a.righting||a.water||!a.grounded)return
  // If this is already our booked platform, the bus will wait. Keep the
  // countdown and cancel action stable instead of asking to flag it twice.
  if(s.pickup!==undefined&&plane(a.p,services.get(id)!.stops[s.pickup].platform)<7)return
  const at=w.physics.p(id),d=plane(at,a.p)
  if(d>48||Math.abs(at[1]-1-a.p[1])>4||d<2)return
  if(requireLook&&Math.abs(wave(look(a.p,at)-a.yaw))>1.03)return
  const path=serviceLanes.get(id)![s.stop]
  let from=at,travel=0
  for(let i=s.segment+1;i<path.length&&travel<49;i++){
    const to=path[i],l=plane(from,to)
    if(l<.05){from=to;continue}
    const bearing=look(from,to)
    if(Math.abs(wave(bearing-v.yaw))>.65)return
    const dir=forward(bearing),diff=delta(a.p,from)
    const along=dot(diff,dir),lateral=Math.abs(dot(diff,right(bearing)))
    if(along>=-.8&&along<=l+.8&&lateral<=6.8&&travel+along>0){
      if(w.physics.cast(w.eye,at,.055,[id,'player'],true))return
      const q=vadd(from,dir,Math.max(0,Math.min(l,along)))
      q[1]=a.p[1]
      return q
    }
    travel+=l;from=to
  }
}
