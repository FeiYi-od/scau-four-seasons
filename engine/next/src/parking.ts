// SPDX-License-Identifier: MIT
// Borrow a resident vehicle by entity id. Never move the character to a
// parking bay. The original fleet retains its index and its return pose.
import R from '@dimforge/rapier3d-compat'
import type {World} from '../../src/kernel/world'
import {COURTYARD_CAR as own,rest} from '../../src/kernel/protocol'
import type {Entity,Vec} from '../../src/content/schema'
import {vehicleBody,vehicleFoot,toVehicle,vehicleQ} from '../../src/systems/riding'
import {wave,vadd} from '../../src/kernel/math'
import {vehicleShape,vehicleSurface} from './fleet/deck'
import {Motor} from './drive'
import {personMass} from '../../src/kernel/physics'
import {tune} from './tyres'
import {tune as gearTune} from './fleet/gear'
import {Doors} from './doors'
import {dist,local,footShell,type Ground} from './ground'
import {vehicleView,disposeVehicle} from './fleet/view'
import {seatName} from './fleet/access'
import type {Mount} from './fleet/schema'
import {rig} from './hardpoints'
import {roadCoupling} from './humpRide'
import {tractionLoss} from '../../src/systems/weather'
import type {Game,Input} from './sim'

type Model=Awaited<ReturnType<typeof vehicleView>>
type Unit={id:string,motor:Motor,doors:Doors,entity?:Entity,dz:number}
type Candidate={unit:Unit,driver:boolean,rear:boolean,score:number}
export function stockName(e:Entity){
 // The campus asset key predates the 2026 mesh. Use its matching cockpit
 // and steering rig when handing the parked car to the driver.
 if(e.id==='fleet.arrow'&&e.view?.asset==='f76Arrow')return 'f76Arrow26'
 return e.id==='fleet.cart'?'cart':e.id==='clean.mint'?'clean.mint':e.view?.asset
}
// Original art is -Z forward and the movement scene is +Z forward.
// The bounding box centre is not necessarily halfway between the axles.
export function rebase(e:Entity,m?:Mount){
 const a=e.ride!.frontHub,b=e.ride!.rearHub
 if(!a||!b||!m)return 0
 const zs=m.wheels.map(w=>w.hub[2])
 return (a[2]+b[2]+Math.min(...zs)+Math.max(...zs))/2
}
export function fromCampus(e:Entity,p:Vec,yaw:number,pitch:number,roll:number,dz:number){
 return vadd(vehicleFoot(p,e.ride!,yaw,pitch,roll),toVehicle([0,0,dz],yaw,pitch,roll))
}
export function toCampus(e:Entity,c:Motor,dz:number){
 const yaw=wave(c.yaw+Math.PI),pitch=-c.pitch,roll=-c.roll
 const root=vadd([c.x,c.y,c.z],toVehicle([0,0,dz],yaw,pitch,roll),-1)
 return {yaw,pitch,roll,p:vehicleBody(root,e.ride!,yaw,pitch,roll),q:vehicleQ(yaw,pitch,roll)}
}

export class Parking{
 private units=new Map<string,Unit>()
 private boxes=new Map<string,R.Collider>()
 private byName:Map<string,Mount>
 private active:Unit
 private candidate?:Candidate
 private pending?:{unit:Unit,key:string}
 private restoring?:{id:string,model?:Model}
 private previous?:Model
 private skin?:ReturnType<World['physics']['attachSkin']>
 private lastPose?:{x:number,y:number,z:number,yaw:number,pitch:number,roll:number}
 constructor(private w:World,private g:Ground,catalog:Mount[],private game:Game,private home:Model,private show:(m:Model)=>void,
   private warm?:(root:Model['root'])=>Promise<unknown>){
   const s=this.game
   this.byName=new Map(catalog.map(m=>[m.id,m]))
   this.active={id:own,motor:s.car,doors:s.doors,dz:0}
   this.units.set(own,this.active)
   // This is the only vehicle without an existing campus body. Register
   // its measured hull once, including when a different car is selected.
   const shape=vehicleShape(s.car)
   if(shape)this.skin=w.physics.attachSkin(own,shape)
   if(g.live)g.live.spare=s.car
   if(g.live)g.live.mass=e=>{
     const key=stockName(e)
     if(key==='so7')return tune.kg-personMass
     const m=key&&this.byName.get(key)
     if(m&&(m.kind==='car'||m.kind==='bus'||m.kind==='tractor'))return gearTune(m)[0]-personMass
   }
   if(g.live)g.live.released=id=>{
     this.unbox(id);this.units.delete(id)
     if(this.candidate?.unit.id===id){this.candidate=undefined;s.parked=undefined}
     if(this.pending?.unit.id===id)this.pending=undefined
     const entity=w.defs.get(id)
     if(entity&&g.live&&!g.live.traffic.includes(entity))g.live.traffic.push(entity)
   }
   this.scan(s)
   if(w.actor.riding)void this.prepareRide(w.actor.riding)
 }
 private unbox(id:string){
   const box=this.boxes.get(id)
   if(!box)return
   this.g.names.delete(box.handle)
   this.g.world.removeCollider(box,false)
   this.boxes.delete(id)
 }
 reset(){
   if(this.g.live){this.g.live.released=undefined;this.g.live.spare=undefined;this.g.live.mass=undefined;this.g.live.traffic=[]}
   this.skin?.dispose();this.skin=undefined
   this.pending=undefined
   if(this.restoring?.model)disposeVehicle(this.restoring.model.root)
   this.restoring=undefined
   for(const id of this.boxes.keys())this.unbox(id)
   if(this.previous)disposeVehicle(this.previous.root)
   this.previous=undefined
 }
 dispose(){
   this.reset()
   disposeVehicle(this.home.root)
 }
 private read(e:Entity,resuming=false){
   const m=this.byName.get(stockName(e)??'')
   if(m?.id==='hn001'||!m&&stockName(e)!=='so7')return
   const v=this.w.state.vehicles[e.id]
   if(this.w.guestFleet?.ids.has(e.id)||!v||v.coast||v.service||v.curb?.relief||v.fall||!resuming&&Math.abs(v.speed)>.1||this.w.physics.stored.has(e.id))return
   const known=this.units.get(e.id)
   const dz=known?.dz??rebase(e,m)
   const [x,y,z]=fromCampus(e,this.w.physics.p(e.id),v.yaw,v.pitch,v.roll,dz)
   if(known){
     const c=known.motor
     if(Math.abs(x-c.x)+Math.abs(y-c.y)+Math.abs(z-c.z)<.002&&
        Math.abs(wave(c.yaw-v.yaw-Math.PI))+Math.abs(v.pitch+c.pitch)+Math.abs(v.roll+c.roll)<.002)return known
     this.unbox(e.id)
   }
   const motor=new Motor(x,y,z,wave(v.yaw+Math.PI),m)
   motor.pitch=-v.pitch;motor.roll=-v.roll
   if(this.w.physics.speedHumps?.length)motor.road=roadCoupling(e,this.w.physics.speedHumps,()=>tractionLoss(this.w.state.weather))
   const unit:Unit={id:e.id,entity:e,motor,doors:new Doors(motor),dz}
   this.units.set(e.id,unit)
   return unit
 }
 private put(unit:Unit){
   const {id,motor:c}=unit
   if(this.boxes.has(id))return
   const measured=vehicleSurface(this.g,c,id)
   if(measured){
     if(this.g.live)measured.setCollisionGroups(footShell)
     this.boxes.set(id,measured);return
   }
   const {width,height,length}=c.dims
   const hx=width*.48,hz=length*.48,hy=height*.455
   const q=vehicleQ(c.yaw,c.pitch,c.roll)
   const box=this.g.world.createCollider(R.ColliderDesc.roundCuboid(hx-.055,hy-.055,hz-.055,.055)
    .setTranslation(c.x,c.y+height*.53,c.z).setRotation({x:q[0],y:q[1],z:q[2],w:q[3]}))
   if(this.g.live)box.setCollisionGroups(footShell)
   this.g.names.set(box.handle,'parked.'+id);this.boxes.set(id,box)
 }
 // The original loading path can continue directly into a ride. Its
 // basket is a moving physical support. A cached parking pose must
 // never warp the host back after that controller has advanced it.
 private campusHost(){
   const a=this.w.actor
   return a.loading?.host??a.transition?.host??a.riding??a.seated?.host
 }
 handover(s:Game){
   this.pending=undefined
   const id=this.campusHost()
   if(id)this.giveBack(id,s)
 }
 // A remote chassis or a successful summon replaces the parked collision
 // shape immediately. A pending mesh request can finish after this handoff.
 giveBack(id:string,s=this.game){
   if(this.pending?.unit.id===id)this.pending=undefined
   if(this.candidate?.unit.id===id){this.candidate=undefined;s.parked=undefined}
   if(id===own||!this.units.has(id))return
   this.unbox(id);this.units.delete(id)
   this.candidate=undefined;s.parked=undefined
   if(id!==this.active.id)return
   s.shutting=undefined
   const home=this.units.get(own)!
   this.unbox(own)
   s.select(home.motor,home.doors)
   this.active=home
   if(this.previous)disposeVehicle(this.previous.root)
   this.previous=undefined
   this.show(this.home)
 }
 private scan(s:Game){
   const {p}=s
   const units=[this.units.get(own)!],traffic:Entity[]=[]
   for(const e of this.w.physics.fleet.near([p.x,p.y,p.z],26)){
     if(e.id===this.active.id||e.id===this.campusHost())continue
     const unit=this.read(e)
     traffic.push(e)
     if(unit)units.push(unit)
     else this.units.delete(e.id)
   }
   if(this.g.live){
     this.g.live.traffic=traffic
     this.g.live.parked=this.boxes
   }
   const keep=new Set<string>()
   this.candidate=undefined
   const select=!s.onBoard&&p.grounded&&!p.seat&&!p.climb&&!s.shutting&&!this.pending&&
     !p.kick&&!p.prepare&&Math.abs(s.car.speed)<.3&&!s.canEnter(p)&&!s.canEnter(p,true)
   for(const unit of units){
     if(unit===this.active||dist(unit.motor,p)>27)continue
     keep.add(unit.id);this.put(unit)
     if(!select)continue
     const c=unit.motor,m=c.mount
     if(dist(c,p)>c.dims.length/2+2.2||Math.abs(c.y-p.y)>1)continue
     if(Math.abs(c.speed)+Math.abs(c.side)>.14||Math.abs(c.omega)>.06)continue
     const q=local(c,c.yaw,p),bike=m?.kind==='bike'||m?.kind==='board'
     let driver=false,rear=false,score=Infinity
     for(const [index,seat] of (m??rig).seats.entries()){
       if(!m&&index===1)continue
       const [x,,z]=seat.exit
       if(!bike&&(Math.abs(x)>.1?q.x*x<0:q.z*z<0))continue
       const d=Math.hypot(q.x-(bike?Math.sign(q.x)*Math.abs(x):x),q.z-z)
       if(d>(bike?1.55:2.25))continue
       if(index)rear=true
       else driver=true
       score=Math.min(score,d)
     }
     if((driver||rear)&&score<(this.candidate?.score??Infinity))this.candidate={unit,score,driver,rear}
   }
   for(const id of this.boxes.keys())if(!keep.has(id))this.unbox(id)
   const a=this.candidate,m=a?.unit.motor.mount
   s.parked=a?{id:a.unit.id,kind:m?.kind??'car',label:a.driver?(m?seatName(m,0):'驾驶'):'乘车',rear:a.rear,driver:a.driver}:undefined
 }
 // A save may start on a moving vehicle. Until its fitted model is
 // ready, the campus controller owns both bodies. Re-read the CURRENT
 // transforms at the tick boundary, never the position at request time.
 // The driver taking over a scheduled shuttle keeps its native service
 // rig (platform crew, passenger kit and radio) until returning the wheel.
 private restorable(id:string){
   const w=this.w,a=w.actor,v=w.state.vehicles[id],e=w.defs.get(id)
   if(!e?.ride||a.riding!==id||a.transition||a.loading||a.held||w.passengerSeat||
      w.guestFleet?.ids.has(id)||!v||v.service||v.curb?.relief||v.coast||v.fall||w.state.collection?.train.length||w.state.collection?.enabled||
      e.ride.basket&&w.basketContents(id).length||w.physics.stored.has(id))return
   const key=stockName(e)
   if(key&&key!=='hn001'&&(key==='so7'||this.byName.has(key)))return e
 }
 private async prepareRide(id:string){
   const e=this.restorable(id)
   if(!e)return
   const job:NonNullable<Parking['restoring']>={id}
   this.restoring=job
   try{
     const model=await vehicleView(this.byName.get(stockName(e)!))
     if(this.restoring===job)await this.warm?.(model.root)
     if(this.restoring===job)job.model=model
     else disposeVehicle(model.root)
   }catch{
     // A missing optional model must leave the existing ride playable.
     if(this.restoring===job){this.restoring=undefined;this.game.event('vehicle.loadError')}
   }
 }
 resumeRide(){
   const job=this.restoring
   if(!job)return
   const {id,model}=job,s=this.game,w=this.w
   if(!model){
     if(w.actor.riding!==id||w.actor.transition)this.restoring=undefined
     return
   }
   this.restoring=undefined
   const e=this.restorable(id),unit=e&&!s.onBoard&&this.read(e,true)
   if(!unit){disposeVehicle(model.root);return}
   const c=unit.motor,v=w.state.vehicles[id]
   c.speed=v.speed;c.steer=v.steer;c.crank=-(v.crank??0)
   this.select(s,unit)
   this.present(s,unit,model)
   s.ride=true;s.side=Math.sign(s.ridingSeat.exit[0])||1
   s.p.place(s.seatPoint);s.p.yaw=c.yaw+s.riderYaw;s.p.grounded=true
   s.p.sit=s.mount?.kind==='board'||s.mount?.kind==='cart'?0:1
   c.weave=w.actor.weave
   delete w.actor.weave;delete w.actor.sway
   v.speed=0;w.actor.riding=null;w.actor.motion=rest()
   w.physics.setRiding(false)
 }
 private select(s:Game,unit:Unit){
   this.unbox(unit.id);this.put(this.active);this.g.world.step()
   s.select(unit.motor,unit.doors,unit.entity?.id)
 }
 private present(s:Game,unit:Unit,model:Model){
   this.active=unit;this.candidate=undefined;s.parked=undefined
   if(this.previous)disposeVehicle(this.previous.root)
   this.previous=unit.id===own?undefined:model
   this.show(model)
 }
 private async take(s:Game,unit:Unit,key:string){
   const job=this.pending={unit,key}
   let model:Model|undefined
   try{
     model=unit.id===own?this.home:await vehicleView(unit.motor.mount)
     // The detailed frame has a different material from the parked LOD.
     // Finish linking before swapping models, then recheck the boarding job.
     if(model!==this.home&&this.pending===job)await this.warm?.(model.root)
     if(this.pending!==job||this.w.guestFleet?.ids.has(unit.id)||this.w.passengerSeat||this.w.actor.held||this.campusHost()||s.onBoard||s.shutting||!s.p.grounded||s.p.climb||s.p.seat)return
     const old=this.active
     // Swap colliders before the clearance query. Only the approached
     // vehicle may leave the set of resting obstacles.
     this.select(s,unit)
     const rear=key==='rear'||!s.canEnter(s.p)
     if(!s.canEnter(s.p,rear)){
       s.select(old.motor,old.doors,old.entity?.id)
       this.unbox(old.id);this.put(unit);this.g.world.step()
       s.event('boarding.blocked');return
     }
     this.present(s,unit,model)
     model=undefined
     s.interact(rear)
     if(unit.entity&&s.trip)this.w.state.vehicles[unit.id].lastUsed=this.w.state.tick
   }catch(e){
     s.event('vehicle.loadError')
     console.error(e)
   }finally{
     if(model&&model!==this.home)disposeVehicle(model.root)
     if(this.pending===job)this.pending=undefined
   }
 }
 input(s:Game,i:Input){
   if(i.actions.includes('cancel')){
     this.pending=undefined
     return
   }
   if(this.w.passengerSeat){this.pending=undefined;return}
   const key=i.actions.find(k=>k==='use'||k==='rear')
   if(this.pending&&key){
     this.pending=undefined;i.actions=i.actions.filter(k=>k!==key)
     return
   }
   if(s.tick%6===0||key)this.scan(s)
   if(key&&this.candidate&&!this.pending){
     const {unit,driver,rear}=this.candidate
     if(key==='rear'&&!rear)return
     void this.take(s,unit,driver?key:'rear')
     i.actions=i.actions.filter(k=>k!==key)
   }
 }
 private publishHome(c:Motor){
   const {x,y,z,yaw,pitch,roll}=c,[qx,qy,qz,qw]=vehicleQ(yaw,pitch,roll)
   this.skin?.collider.setTranslation({x,y,z})
   this.skin?.collider.setRotation({x:qx,y:qy,z:qz,w:qw})
   this.lastPose={x,y,z,yaw,pitch,roll}
 }
 private spareFrame(){
   const unit=this.units.get(own)!,c=unit.motor
   this.publishHome(c)
   const hull=this.boxes.get(own)
   if(hull){
     const {x,y,z,yaw,pitch,roll}=c,[qx,qy,qz,qw]=vehicleQ(yaw,pitch,roll)
     hull.setTranslation({x,y:this.g.names.get(hull.handle)?.startsWith('deck.')?y:y+c.dims.height*.53,z})
     hull.setRotation({x:qx,y:qy,z:qz,w:qw})
     this.g.world.step()
   }
   if(this.home.root){
     this.home.root.position.set(c.x,c.y,c.z)
     this.home.root.rotation.set(c.pitch,c.yaw,c.roll,'YXZ')
     const parked=Object.assign(Object.create(this.game),{car:c,doors:unit.doors,ride:false,trip:undefined,chosen:0})
     this.home.draw(parked,false)
   }
 }
 sync(){
   const {entity:e,motor:c,dz}=this.active
   if(!e){
     const o=this.lastPose
     if(!this.skin||o&&Math.hypot(o.x-c.x,o.y-c.y,o.z-c.z)<.002&&
        Math.abs(o.yaw-c.yaw)+Math.abs(o.pitch-c.pitch)+Math.abs(o.roll-c.roll)<.001)return
     this.publishHome(c)
     return
   }
   if(this.g.live?.advanceSpare())this.spareFrame()
   const v=this.w.state.vehicles[e.id],q=toCampus(e,c,dz),p=this.w.physics.p(e.id)
   if(Math.hypot(q.p[0]-p[0],q.p[1]-p[1],q.p[2]-p[2])<.0001&&Math.abs(v.yaw-q.yaw)<.0001&&
      Math.abs(v.roll-q.roll)<.0002&&Math.abs(v.pitch-q.pitch)<.0002)return
   v.yaw=q.yaw;v.pitch=q.pitch;v.roll=q.roll;v.steer=c.steer
   v.wheelTravel+=c.speed/60;v.odometer+=Math.abs(c.speed/60)
   this.w.physics.warp(e.id,q.p,q.q)
 }
}
