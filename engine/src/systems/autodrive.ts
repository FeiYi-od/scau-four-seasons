// SPDX-License-Identifier: MIT
import {DriveLane,driveGuide,progress} from './driveLane'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {clamp,delta,forward,look,plane,vadd,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import {cycleLock,vehicleFoot} from './riding'
import {steeringDemand} from './steering'

type Input={forward:number;right:number;brake:boolean}
type Trip={
  id:string;dest:string;state:World['state'];requested:Vec;route:Vec[];parking:boolean
  lane:DriveLane
  turn?:{yaw:number;out:number;sign:number;phase:'out'|'back'|'enter';since:number}
  retry?:{start:Vec;right:number;distance:number;since:number;stopping:boolean}
  retried?:number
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
    const advisory=plan.parking&&plan.reasons.some(r=>r.code==='route.steep')&&plane(plan.parking,plan.requested)>30
    const park=advisory?undefined:plan.parking
    const route=driveGuide(w,driveLeg(plan.points,park),id)
    if(route.length<2||route.every(p=>plane(w.actor.p,p)<.8))return plan.parking?'接下来需要步行':'已经在目的地附近'
    const tick=w.state.tick,v=w.state.vehicles[id],spec=w.defs.get(id)!.ride!
    // Navigation snaps the first path node to a grid. The rear axle
    // may never intersect the resulting short backwards connector.
    let i=0
    while(i+2<route.length&&plane(route[0],route[i+1])<.85)i++
    const toward=route.find(q=>plane(route[0],q)>Math.max(3,spec.wheelbase))??route.at(-1)!
    const yaw=look(route[0],toward),angle=wave(yaw-v.yaw)
    this.trip={id,dest,state:w.state,requested:[...plan.requested],route,parking:!!park,
      lane:new DriveLane(w,id,route),last:tick,best:Infinity,i,previous:tick,tick:-Infinity,input:stop}
    if(spec.cabin&&Math.abs(angle)>1.4&&Math.abs(v.speed)<.3)
      this.trip.turn={yaw,out:Math.abs(angle)>2.55?2.29:1.22,sign:Math.sign(angle),phase:'out',since:tick}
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
      if(u.phase==='out'&&error<u.out)u.phase='back'
      if(u.phase==='back'&&error<.87)u.phase='enter'
      const back=u.phase==='back'
      if(u.phase==='enter'||(back?v.speed>.01:v.speed<-.01)){
        if(speed<.02&&u.phase==='enter'){delete t.turn;t.last=tick}
        return t.input=stop
      }
      const gap=t.lane.turning(back,u.sign*(back?-1:1))
      if(gap<.47+speed*speed/8.6){
        if(!back||error<1.95){u.phase=back?'enter':'back';return t.input=stop}
        return finish('前方有障碍，已刹车')
      }
      return t.input={forward:back?-.38:1.8/spec.maxSpeed,right:u.sign*(back?1:-1),brake:false}
    }
    const rear=spec.rearHub?.[2]??wheel*.5
    const p=vadd(vehicleFoot(w.physics.p(id),spec,v.yaw,v.pitch,v.roll),forward(v.yaw),-rear)
    if(t.retry){
      const r=t.retry,brakeDistance=.09+speed*speed/10
      if(tick-r.since>HZ*6)return finish('请接管车辆')
      if(plane(p,r.start)+brakeDistance>=r.distance||t.lane.turning(true,-r.right)<brakeDistance+.25)r.stopping=true
      if(r.stopping){
        if(speed<.02){delete t.retry;t.last=tick;t.best=Infinity;t.lane.offset=0}
        return t.input=stop
      }
      return t.input={forward:-.31,right:r.right,brake:false}
    }
    const cursor=progress(path,t.i,p,wheel)
    if(cursor.i!==t.i){t.i=cursor.i;t.best=Infinity}
    const next=plane(p,path[t.i+1])
    if(next<t.best-.085){t.best=next;t.last=tick}
    if(tick-t.last>HZ*(speed>.4?6:3)||plane(p,cursor.p)>Math.max(5,wheel*1.9))return finish('路线受阻，已停车')
    let q=cursor.p,run=0,cap=spec.cabin?9:7.2,terminal=false
    for(let i=t.i+1;i<path.length;i++){
      const d=plane(q,path[i])
      run+=d
      if(i===path.length-1){terminal=true;break}
      if(run>Math.max(15,speed*2.1))break
      if(d>.22&&plane(path[i],path[i+1])>.65){
        const bend=Math.abs(wave(look(q,path[i])-look(path[i],path[i+1])))
        const corner=bend>.8?2.65:bend>.45?3.55:bend>.23?5.1:cap
        cap=Math.min(cap,Math.sqrt(corner*corner+Math.max(0,run-rear-3)*5.7))
      }
      q=path[i]
    }
    if(terminal){
      if(t.parking&&rem<1.05)return finish('已到停车点，余下路程步行')
      if(rem<1.6&&w.space.arrived(t.dest))return finish('已到达附近')
      if(rem<.62)return finish('已到停车点，余下路程步行')
    }
    const {err,curve,gap,shift}=t.lane.choose(cursor,p,terminal?Math.max(.15,run-rear-.55):Infinity)
    const right=clamp(spec.cabin?-curve*wheel/Math.tan(steeringDemand(spec,1,speed)):
      -Math.atan(curve*wheel)/cycleLock(spec,speed),-1,1)
    if(gap<.2){
      if(speed>.01)return t.input=stop
      if(spec.cabin&&!terminal&&(t.retried===undefined||t.i-t.retried>9)){
        const plan=t.lane.rejoin(cursor,p)
        if(plan){
          t.retried=t.i
          t.retry={start:p,right:plan.right,distance:plan.distance,since:tick,stopping:false}
          return t.input=stop
        }
      }
      return finish('前方有障碍，已刹车')
    }
    const cruise=Math.min(spec.maxSpeed,cap,shift?4.8:cap,Math.sqrt(2.68/Math.max(.01,Math.abs(curve))),
      Math.sqrt(6.8*(gap-.19)),Math.sqrt(Math.max(.32,(Math.max(rem,run-rear)-.55)*5.6)),Math.abs(err)>1.1?1.75:cap)
    return t.input={forward:cruise/spec.maxSpeed,right,brake:speed>cruise+(t.input.brake||Number.isFinite(gap)?.2:.74)}
  }
}
