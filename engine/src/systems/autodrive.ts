// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import {cycleLock} from './riding'
import {steeringDemand} from './steering'

type Input={forward:number;right:number;brake:boolean}
type Trip={
  id:string;dest:string;state:World['state'];requested:Vec;route:Vec[];parking:boolean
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
    if(route.length<2||plane(w.actor.p,route.at(-1)!)<.8)return plan.parking?'接下来需要步行':'已经在目的地附近'
    const tick=w.state.tick
    this.trip={id,dest,state:w.state,requested:[...plan.requested],route,parking:!!plan.parking,
      last:tick,best:Infinity,i:0,previous:tick,tick:-Infinity,input:stop}
  }
  sample(w:World,dest:string|null|undefined,manual:boolean):Input|undefined{
    const t=this.trip
    if(!t)return
    const a=w.actor,id=a.riding,tick=w.state.tick
    if(manual||t.state!==w.state||tick<t.previous||id!==t.id||a.transition){
      this.cancel();return
    }
    t.previous=tick
    const finish=(s:string)=>{this.cancel(s);return stop}
    const path=t.route,end=path.at(-1)!,rem=plane(a.p,end)
    const v=w.state.vehicles[id],spec=w.defs.get(id)!.ride!
    if(v.fall||a.water?.swimming)return finish('请接管车辆')
    if(t.dest!==dest)return finish(!dest&&rem<4?'已到达附近':'导航已变更，已刹车')
    // Manual controls and dismounts interrupt every tick. Steering updates
    // at 18 Hz, independent of rendering FPS. Retain the original polyline.
    if(tick-t.tick<5)return t.input
    t.tick=tick
    const target=w.position(dest)
    if(!target||plane(target,t.requested)>1.2||Math.abs(target[1]-t.requested[1])>1.5)
      return finish('目标已移动，请重新导航')
    const wheel=spec.wheelbase,speed=Math.abs(v.speed)
    const rear=spec.rearHub?.[2]??wheel*.5
    const p=vadd(w.physics.p(id),forward(v.yaw),-rear)
    let cursor=project(path[t.i],path[t.i+1],p)
    while(t.i<path.length-2&&(cursor.t>.999||plane(p,path[t.i+1])<.45)){
      t.i++;cursor=project(path[t.i],path[t.i+1],p);t.best=Infinity
    }
    const next=plane(p,path[t.i+1])
    if(next<t.best-.085){t.best=next;t.last=tick}
    if(tick-t.last>HZ*3||plane(p,cursor.q)>Math.max(5,wheel*1.7))return finish('路线受阻，已停车')
    let left=clamp(1.37+wheel*.57+speed*.39,1.75,7),q=cursor.q,aim:Vec=end,bend=0
    let found=false,run=0
    for(let i=t.i+1;i<path.length;i++){
      const d=plane(q,path[i])
      if(!found&&d>=left){aim=vadd(q,delta(path[i],q),left/(d||1));found=true}
      left-=d;run+=d
      if(run>Math.max(8,speed*1.7)||i===path.length-1)break
      if(d>.22) bend=Math.max(bend,Math.abs(wave(look(q,path[i])-look(path[i],path[i+1]))))
      q=path[i]
    }
    if(rem<.65+speed*speed/9.8&&t.i>=path.length-3)
      return finish(t.parking?'已到停车点，余下路程步行':'已到达附近')
    const err=wave(look(p,aim)-v.yaw)
    const curve=2*Math.sin(clamp(err,-1.55,1.55))/Math.max(1,plane(p,aim))
    const right=clamp(spec.cabin?-curve*wheel/Math.tan(steeringDemand(spec,1,speed)):
      -Math.atan(curve*wheel)/cycleLock(spec,speed),-1,1)
    const maximum=Math.min(spec.maxSpeed,spec.cabin?10:7.2)
    let cruise=Math.min(maximum,bend>.54?2.45:bend>.24?4.5:maximum,Math.sqrt(2.42/Math.max(.01,Math.abs(curve))),
      Math.sqrt(Math.max(.2,rem*6.9)),Math.abs(err)>1.1?1.75:maximum)
    // Look from the chassis, not from the camera. Ignore the driver,
    // vehicle and carried load. Motor braking remains a normal input.
    const origin=vadd(w.physics.p(id),[0,.32,0])
    const nose=Math.max(.6,Math.abs(spec.frontHub?.[2]??wheel*.5)+(spec.cabin?.trike?.28:spec.cabin?.78:.32))
    const reach=nose+.7+speed*speed/8.8+speed*.21
    const skip=['player',id,...(a.held?[a.held]:[])]
    const hit=w.physics.cast(origin,vadd(origin,forward(v.yaw,v.pitch),reach),.24,skip)
    if(hit){
      const space=hit.distance-nose-.48
      if(space<.24)return finish('前方有障碍，已刹车')
      cruise=Math.min(cruise,Math.sqrt(6.6*space))
    }
    return t.input={forward:cruise/spec.maxSpeed,right,brake:speed>cruise+.32}
  }
}
