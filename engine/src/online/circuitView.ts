// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../content/schema'
import type {View} from '../view/scene'
import {clamp} from '../kernel/math'
import type {Motion,RidePose} from './peers'
import {roomDelayMs} from './timeline'
import {carLeg,delivery,driverAt,onTrack,type Circuit,type Run} from './circuit'
import {circuitCar} from './circuitKart'
import {road,releaseKit} from './circuitRoad'
import type {Party} from './party'

type Vehicle=NonNullable<ReturnType<typeof circuitCar>>
type Sample={at:number;clock:number;runs:Run[];drops:number}
type Runner={motion:Motion;car:boolean;turn:number}
type Field=ReturnType<typeof road>

/** The room owns distance and contact. Compute camera, chassis, rider,
 * wheels and running pose from one interpolated sample, including on a
 * curved section. Never reproject or move the saved campus actor. */
export class CircuitView{
  private field:Field
  private trace:Sample[]=[]
  private cars=new Map<string,Vehicle>()
  readonly actors=new Map<string,Runner>()
  private ids:string[]=[]
  private aim=new T.Vector3()
  private eye=new T.Vector3()
  private follow=new T.Vector3()
  private target=new T.Vector3()
  private ready=false
  private driver=0
  private pan=0
  private inset=0
  private readonly startFov:number
  constructor(private view:View,private self:string,
    readonly kind:Circuit,readonly key:number,private seed:number){
    this.startFov=view.camera.fov
    this.field=road(kind,seed)
    this.view.scene.add(this.field.root)
  }
  push(s:Party,tick:number,at:number){
    if(this.ids.length!==s.players.length||this.ids.some((id,i)=>s.players[i]!==id)){
      this.trace=[]
      this.ids=s.players.slice()
      for(const [id,car] of this.cars)if(!this.ids.includes(id)){
        car.dispose();this.cars.delete(id)
      }
    }
    this.trace.push({at,clock:(s.paused??tick)-(s.phase==='count'?s.until:s.at),runs:s.runs!,drops:s.drops??0})
    if(this.trace.length>12)this.trace.shift()
  }
  ride:RidePose=(id,frame)=>{
    const a=this.actors.get(id)
    if(!a?.car)return
    if(this.kind==='tandem')return this.cars.get(this.ids[0])?.seat(frame,id!==this.ids[this.driver])
    return this.cars.get(id)?.seat(frame)
  }
  draw(now:number,dt:number){
    const t=now-roomDelayMs
    while(this.trace.length>2&&this.trace[1].at<=t)this.trace.shift()
    const l=this.trace[0],r=this.trace[1]??l
    if(!l)return
    const mix=clamp((t-l.at)/Math.max(1,r.at-l.at))
    this.actors.clear()
    const paired=this.kind==='tandem'
    for(const [i,id] of this.ids.entries()){
      if(paired&&i)break
      const a=l.runs[i],b=r.runs[i],value=(j:number)=>(a[j]+mix*(b[j]-a[j]))*.01
      const d=value(0),offset=value(1),speed=value(2),steer=value(3)
      const car=carLeg(this.kind,d)
      const {p,yaw,dx,dz,bend}=onTrack(this.kind,d,offset)
      const side=steer/Math.max(speed,car?10:4)
      const turn=clamp(-Math.atan(side)*.4-Math.atan(3.25*bend),-.45,.45)
      const h=car?0:value(4),v=car?0:value(5)
      p[1]+=h+.006
      const velocity:Vec=[dx*speed-dz*steer,v,dz*speed+dx*steer]
      const motion:Motion={p,yaw:yaw-Math.atan(side)*(car?.42:.85),velocity,age:Infinity}
      if(h>.003)motion.cue=['air',6,Math.round(v*100),Math.round(clamp((6.2-v)/16)*1000),0,0,0,0]
      this.actors.set(id,{motion,car,turn})
      if(paired){
        this.driver=driverAt(d)
        this.actors.set(this.ids[1],{motion,car,turn})
      }
      let body=this.cars.get(id)
      if(car){
        if(!body){
          body=circuitCar(this.view,this.kind,i,paired||id===this.self)
          if(body){this.cars.set(id,body);this.field.root.add(body.root)}
        }
        if(body)body.draw({id:body.id,driver:paired?this.ids[this.driver]:id,passengers:paired?[this.ids[1-this.driver]]:[],p,yaw:motion.yaw,pitch:0,roll:0,speed,travel:d,steer:turn})
      }else if(body){body.dispose();this.cars.delete(id)}
      if(paired||id===this.self){
        this.field.change(car)
        this.field.draw(l.clock+mix*(r.clock-l.clock),{
          d,side:offset,flags:mix<.5?a[7]:b[7],drops:mix<1?l.drops:r.drops
        })
        this.camera(dt,car,d,offset,speed,h,l.drops)
      }
    }
  }
  private camera(dt:number,car:boolean,d:number,side:number,speed:number,h:number,drops:number){
    const cam=this.view.camera,narrow=clamp((1.1-cam.aspect)*1.55)
    const weight=this.ready?1-Math.exp(-Math.min(dt,.25)*13):1
    this.inset+=((car?0:1)-this.inset)*weight
    // On narrow screens keep the next cooler and its signal in shot.
    // Ease across the lane after a pass, never snap on a new packet.
    const next=this.kind==='tandem'&&delivery(d,side,this.seed,drops)
    const targetPan=next?narrow*next.direction*clamp((25-next.gap)/12):0
    this.pan+=(targetPan-this.pan)*(1-Math.exp(-Math.min(dt,.25)*3.8))
    const c=onTrack(this.kind,d,side*.88),lead=onTrack(this.kind,d+5.5,side*.64+2.48*this.pan).p
    const arm=7.28+1.66*narrow-1.82*this.inset
    this.eye.set(c.p[0]-arm*c.dx,c.p[1]+3.1+narrow*.84-this.inset*.32+h*.14,c.p[2]-arm*c.dz)
    this.aim.set(lead[0],lead[1]+.22+this.inset*.15-h*.07,lead[2])
    this.follow.lerp(this.eye,weight);this.target.lerp(this.aim,weight)
    cam.position.copy(this.follow);cam.lookAt(this.target)
    cam.fov+=(51+23*narrow+(this.view.reducedMotion?0:clamp((speed-11)/7)*4)-cam.fov)*weight
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    this.ready=true
  }
  dispose(){
    for(const car of this.cars.values())car.dispose()
    releaseKit(this.field.root)
    this.cars.clear();this.actors.clear();this.trace=[]
    this.view.camera.fov=this.startFov;this.view.camera.updateProjectionMatrix()
  }
}
