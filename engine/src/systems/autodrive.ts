// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import {cycleLock,toVehicle,vehicleFoot,vehicleQ} from './riding'
import {steeringDemand} from './steering'

type Input={forward:number;right:number;brake:boolean}
type Trip={
  id:string;dest:string;state:World['state'];requested:Vec;route:Vec[];parking:boolean
  turn?:{yaw:number;sign:number;phase:'out'|'back'|'enter';since:number}
  ending?:string
  i:number;last:number;best:number;tick:number;input:Input;previous:number
}
const stop={forward:0,right:0,brake:true}

function project(a:Vec,b:Vec,p:Vec){
  const x=b[0]-a[0],z=b[2]-a[2]
  const t=clamp(((p[0]-a[0])*x+(p[2]-a[2])*z)/(x*x+z*z||1))
  return {q:vadd(a,delta(b,a),t),t}
}
// A mixed route can end on foot. Stop on the driving segment even if the
// final destination is only one wall away from an earlier part of the path.
export function driveLeg(points:Vec[],park?:Vec){
  const path:Vec[]=[]
  for(const p of points)if(!path.length||plane(path.at(-1)!,p)>.025)path.push(p)
  if(!park||path.length<2)return path
  let best=Infinity,at=0
  for(let i=1;i<path.length;i++){
    const q=project(path[i-1],path[i],park).q
    const d=plane(q,park)+Math.abs(q[1]-park[1])
    if(d<best){best=d;at=i}
  }
  const leg=path.slice(0,at)
  if(plane(leg.at(-1)!,park)>.025)leg.push(park)
  return leg
}

// Sweep the whole bumper and the roof rather than a single centre ray.
// The chassis is pitched with the road. Keep the lower face above the
// tyre patch and include the lateral swing over the braking horizon.
export function clearance(w:World,id:string,reverse:boolean,curve:number,speed:number){
  const e=w.defs.get(id)!,s=e.ride!,v=w.state.vehicles[id],p=w.physics
  if(e.body?.shape!=='box')return 0
  const [width,height,length]=e.body.size,sign=reverse?-1:1
  const foot=vehicleFoot(p.p(id),s,v.yaw,v.pitch,v.roll)
  const reach=.95+speed*.24+speed*speed/8.6
  const skip=v.service&&w.actor.seated?.host!==id?[id]:['player',id,...(w.actor.held?[w.actor.held]:[])]
  const q=vehicleQ(v.yaw,v.pitch)
  const base=s.cabin?Math.min(.43,s.wheelRadius*.82):.15,top=s.cabin?height:1.75
  function occupied(d:number){
    const turn=Math.min(.48,Math.abs(curve)*d*(length*.48+d*.42))
    const shape=new R.Cuboid(width*.5+.046+turn,(top-base)*.5,d*.5+.025)
    const at=toVehicle([0,(base+top)*.5,-sign*(length+d)*.5],v.yaw,v.pitch)
    return p.blocked(vadd(foot,at),shape,skip,q)
  }
  if(!occupied(reach))return Infinity
  let low=0,high=reach
  for(let i=0;i<5;i++){
    const m=(low+high)*.5
    if(occupied(m))high=m
    else low=m
  }
  return low
}

export function trackingInput(spec:Parameters<typeof steeringDemand>[0],speed:number,err:number,distance:number){
  const curve=2*Math.sin(clamp(err,-1.55,1.55))/Math.max(1,distance)
  const right=clamp(spec.cabin?-curve*spec.wheelbase/Math.tan(steeringDemand(spec,1,speed)):
    -Math.atan(curve*spec.wheelbase)/cycleLock(spec,speed),-1,1)
  return {curve,right}
}

/** An optional local driver. Only supplies regular movement input. No
 * writes to transform, route, clock, inventory or vehicle dynamics. */
export class AutoDrive{
  private trip?:Trip
  get active(){return !!this.trip}
  onEnd=(_reason:string)=>{}
  cancel(message=''){
    if(!this.trip)return
    this.trip=undefined
    this.onEnd(message)
  }
  start(w:World,dest?:string|null){
    const id=w.actor.riding
    if(!id||w.actor.transition||w.defs.get(id)?.ride?.cart)return '请先坐到驾驶位'
    if(!dest)return '先在地图上设置导航'
    const plan=w.space.route({id:dest},'ride')
    if(!plan.reachable||!plan.allowed)return '这里没有连通的行车路线'
    const route=driveLeg(plan.points,plan.parking)
    if(route.length<2||route.every(p=>plane(w.actor.p,p)<.8))return plan.parking?'接下来需要步行':'已经在目的地附近'
    const tick=w.state.tick,v=w.state.vehicles[id],spec=w.defs.get(id)!.ride!
    // Navigation snaps the first path node to a grid. The rear axle
    // may never intersect the resulting short backwards connector.
    let i=0
    while(i+2<route.length&&plane(route[0],route[i+1])<.85)i++
    const toward=route.find(q=>plane(route[0],q)>Math.max(3,spec.wheelbase))??route.at(-1)!
    const yaw=look(route[0],toward),angle=wave(yaw-v.yaw)
    this.trip={id,dest,state:w.state,requested:[...plan.requested],route,parking:!!plan.parking,
      last:tick,best:Infinity,i,previous:tick,tick:-Infinity,input:stop}
    if(spec.cabin&&Math.abs(angle)>1.4&&Math.abs(v.speed)<.3)
      this.trip.turn={yaw,sign:Math.sign(angle),phase:Math.abs(angle)>2.32?'out':'back',since:tick}
  }
  sample(w:World,dest:string|null|undefined,manual:boolean):Input|undefined{
    const t=this.trip
    if(!t)return
    const a=w.actor,id=a.riding,tick=w.state.tick
    if(manual||t.state!==w.state||tick<t.previous||id!==t.id||a.transition){
      this.cancel();return
    }
    t.previous=tick
    const v=w.state.vehicles[id],spec=w.defs.get(id)!.ride!,speed=Math.abs(v.speed)
    const finish=(reason:string)=>{
      if(speed<.02)this.cancel(reason)
      else t.ending=reason
      return stop
    }
    const path=t.route,end=path.at(-1)!,rem=plane(a.p,end)
    if(v.fall||a.water?.swimming){this.cancel('请接管车辆');return stop}
    if(dest&&t.dest!==dest)return finish('导航已变更，已刹车')
    const target=w.position(t.dest)
    if(!target||plane(target,t.requested)>(dest==='navigation.pin'?.01:1.2)||Math.abs(target[1]-t.requested[1])>1.5)
      return finish('目标已移动，请重新导航')
    if(t.ending)return finish(t.ending)
    if(!dest)return finish(rem<4&&w.space.arrived(t.dest)?'已到达附近':'导航已变更，已刹车')
    // Manual controls interrupt every tick. Steering and clearance use
    // simulation time, independent of the rendering cadence.
    if(tick-t.tick<5)return t.input
    t.tick=tick
    const wheel=spec.wheelbase
    // At a large initial heading error a car cannot just spiral toward
    // the first node. Make a slow three-point turn, checking both ends
    // and waiting for a full stop before switching direction.
    if(t.turn){
      const u=t.turn,error=Math.abs(wave(u.yaw-v.yaw))
      if(tick-u.since>HZ*13)return finish('请接管车辆')
      if(u.phase==='out'&&error<2.29)u.phase='back'
      if(u.phase==='back'&&error<.87)u.phase='enter'
      const back=u.phase==='back'
      if(u.phase==='enter'||(back?v.speed>.01:v.speed<-.01)){
        if(speed<.02&&u.phase==='enter'){delete t.turn;t.last=tick}
        return t.input=stop
      }
      const gap=clearance(w,id,back,1/wheel,speed)
      if(gap<.47+speed*speed/8.6){
        if(!back){u.phase='back';return t.input=stop}
        return finish('前方有障碍，已刹车')
      }
      return t.input={forward:back?-.38:1.8/spec.maxSpeed,right:u.sign*(back?1:-1),brake:false}
    }
    const rear=spec.rearHub?.[2]??wheel*.5
    const p=vadd(w.physics.p(id),forward(v.yaw),-rear)
    let cursor=project(path[t.i],path[t.i+1],p)
    while(t.i<path.length-2){
      const next=project(path[t.i+1],path[t.i+2],p)
      if(cursor.t<.999&&plane(p,path[t.i+1])>Math.max(.52,wheel*.33)&&
        !(next.t>0&&plane(p,next.q)+.1<plane(p,cursor.q)&&plane(cursor.q,path[t.i+1])<wheel+1))break
      t.i++;cursor=next;t.best=Infinity
    }
    const next=plane(p,path[t.i+1])
    if(next<t.best-.085){t.best=next;t.last=tick}
    if(tick-t.last>HZ*(speed>.4?6:3)||plane(p,cursor.q)>Math.max(5,wheel*1.9))return finish('路线受阻，已停车')
    let left=clamp(1.37+wheel*.57+speed*.39,1.75,7),q=cursor.q,aim:Vec=end,bend=0
    let found=false,run=0
    for(let i=t.i+1;i<path.length;i++){
      const d=plane(q,path[i])
      if(!found&&d>=left){aim=vadd(q,delta(path[i],q),left/(d||1));found=true}
      left-=d;run+=d
      if(run>Math.max(8,speed*1.7)||i===path.length-1)break
      if(d>.22&&plane(path[i],path[i+1])>.65)
        bend=Math.max(bend,Math.abs(wave(look(q,path[i])-look(path[i],path[i+1]))))
      q=path[i]
    }
    const terminal=t.i>=path.length-3&&run<Math.max(9,speed*1.8)
    if(terminal){
      if(t.parking&&rem<1.05)return finish('已到停车点，余下路程步行')
      if(rem<1.6&&w.space.arrived(t.dest))return finish('已到达附近')
      if(rem<.62)return finish('已到停车点，余下路程步行')
    }
    const err=wave(look(p,aim)-v.yaw)
    const {curve,right}=trackingInput(spec,speed,err,plane(p,aim))
    const maximum=Math.min(spec.maxSpeed,spec.cabin?10:7.2)
    const gap=clearance(w,id,false,curve,speed)
    if(gap<.38+speed*speed/9.4)return finish('前方有障碍，已刹车')
    const cruise=Math.min(maximum,bend>.54?2.45:bend>.24?4.5:maximum,
      Math.sqrt(2.42/Math.max(.01,Math.abs(curve))),Math.sqrt(6.3*(gap-.25)),
      Math.sqrt(Math.max(.32,(Math.max(rem,run-rear)-.55)*5.6)),Math.abs(err)>1.1?1.75:maximum)
    return t.input={forward:cruise/spec.maxSpeed,right,brake:speed>cruise+.25}
  }
}
