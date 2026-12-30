// SPDX-License-Identifier: MIT
import {surfaceFor} from '../../src/content/surface'
import type {Vec} from '../../src/content/schema'
import type {World} from '../../src/kernel/world'
import {wave} from '../../src/kernel/math'
import {traffic} from './encounters'
import {activities} from './activities'
import {bodyCue} from './partner'
import {activityLens} from './activityLens'
import {exchangePitch} from '../../src/systems/walkFrame'
import {seatAngle} from './seatAngle'
import {actorHeight} from '../../src/systems/stance'
import type {AvatarFrame} from '../../src/view/avatar'
import {MotionClock} from './presentation'
import type {View} from '../../src/view/scene'
import type {HUD} from '../../src/ui/hud'
import {face} from '../../src/systems/facing'
import type {Controls} from '../../src/app/input'
import type {CampusBody} from './body'
import {createMovement} from './main'
import {h,site} from './court'
import type {Box} from './ground'

export function startAtCourtyard(w:World){
 const [x,z,yaw]=site.start,a=w.actor
 a.p=[x,h,z];a.yaw=wave(yaw+Math.PI);a.facing=face(a.yaw)
 w.physics.place(a.p)
 w.state.lastSafe=w.view
}

export async function connect(w:World,view:View,student:CampusBody,courtyard=false){
 const boxes:Box[]=[]
 for(const e of w.def.entities){
   const b=e.body
   if(b?.mode==='fixed'&&b.shape==='box')boxes.push([e.id,...e.p,...b.size,b.rotation??e.yaw??0])
 }
 const runtime=await createMovement({w,view,scene:view.scene,renderer:view.renderer,data:surfaceFor(w.def)!,boxes,student})
 if(w.sand)runtime.game().g.useSand(w.sand.bed)
 view.movementPlayer=runtime.avatar
 view.movementDefault=runtime.portrait
 view.movementMesh=runtime.vehicleMesh
 const input=runtime.input,activity=activities(w,runtime.game,input)
 view.peerContacts=runtime.peers
 view.movementCue=()=>{
   const s=runtime.game()
   if(s.onBoard||s.p.seat||activity.active||view.sharedRoom?.playing)return
   return bodyCue(s.p,view.handset)
 }
 const clock=new MotionClock()
 let ui:HUD|undefined
 const blocked=()=>!!(ui&&!ui.controls.active&&!ui.walkingPhone||ui?.paused||ui?.editing||ui?.phone.open&&!ui.walkingPhone||ui?.worldMap.open||view.transit?.active)
 function write(initial:boolean):Vec{
   const a=w.actor,s=runtime.game(),p=s.p
   const q:Vec=[p.x,p.y,p.z]
   const delta:Vec=[p.x-a.p[0],p.y-a.p[1],p.z-a.p[2]]
   a.p=q;a.yaw=wave(input.yaw+Math.PI);a.pitch=exchangePitch(input.pitch,input.first)
   if(initial||!a.facing)a.facing=face(p.yaw+Math.PI)
   else {a.facing.yaw=wave(p.yaw+Math.PI);a.facing.rate=p.turn}
   a.grounded=p.grounded
   a.helmet=p.helmet
   a.stride=(p.stride.phase+p.stride.contactShift)%1
   if(p.low||p.crouchPhase||a.stance){
     if(p.low||p.crouchPhase)a.stance={low:p.low,phase:p.crouchPhase}
     else delete a.stance
     w.physics.resizeActor(a.p,actorHeight(a))
   }
   a.v=s.ride?[Math.sin(s.car.yaw)*s.car.speed,0,Math.cos(s.car.yaw)*s.car.speed]:[p.vx,p.vy,p.vz]
   if(initial||Math.hypot(...delta)>2)w.physics.place(q)
   else{w.physics.ensure(q);w.physics.follow(q)}
   return delta
 }
 function arrive(keepCamera=false){
   const a=w.actor,s=runtime.game(),p=s.p
   s.g.sand?.release()
   p.place({x:a.p[0],y:a.p[1],z:a.p[2]});p.last=p.point()
   p.yaw=wave((a.facing?.yaw??a.yaw)+Math.PI)
   input.yaw=wave(a.yaw+Math.PI)
   if(!keepCamera)view.first=false
   input.first=view.first;input.pitch=exchangePitch(a.pitch,view.first)
   p.vx=a.v[0];p.vy=a.v[1];p.vz=a.v[2];p.grounded=a.grounded;p.helmet=a.helmet
   p.low=!!a.stance?.low;p.crouchPhase=a.stance?.phase??0
   s.refresh()
 }
 // enterWorld has already resolved the original spawn, seasonal link,
 // anchor or share card. Adopt that pose before writing the first frame.
 if(!courtyard){
   arrive()
   input.distance=view.zoom
 }
 write(true)
 const blend=activityLens(w,view)
 view.movementBlend=blend
 const seatView=seatAngle(w)
 function campusPose(f:AvatarFrame,origin:Vec){
   view.movementLens=activity.followLens
   view.movementSeatView=seatView(view.first||view.reducedMotion)
   runtime.campusFrame(f,origin)
   view.landscape?.focus(w.actor.p,0)
 }
 function reset(){
   activity.reset();runtime.restart();arrive(true);clock.reset()
   view.movementPose=undefined;view.movementLens=false;view.movementSeatView=undefined
 }
 function alignSeat(){
   activity.reset();input.clear();runtime.settle();clock.reset()
   activity.follow()
   const p=runtime.game().p
   p.stride.reset();p.last=p.point()
 }
 function nativeSeat(){return !w.movement||!!(w.passengerSeat||view.sharedRoom?.playing||w.state.ragdoll)}
 function combatIntent(){return !!ui?.controls.meleeIntent}
 function campusControl(){return !w.movement||!!(w.passengerSeat||activity.active||combatIntent())}
 w.movement={
   transfer:()=>{
     const s=runtime.game(),id=s.vehicleId
     return id&&s.trip&&!s.rear?{id,side:s.side,duration:s.transferTicks,kind:s.ride?'dismount':'mount'}:undefined
   },
   driver:()=>{
     const s=runtime.game(),id=s.vehicleId,c=s.car
     return id&&s.ride&&!s.rear?{id,speed:c.speed,steer:c.steer,weave:!s.trip?c.weave:undefined,
       ...(s.mount?.pedals?{crank:-c.crank}:{})}:undefined
   },
   ridingLocal:()=>runtime.game().onBoard,
   handOverDriver:id=>{
     const s=runtime.game()
     if(!s.ride||s.trip||s.rear||s.vehicleId!==id)return false
     s.ride=false;s.p.sit=0;s.shutting=undefined
     return runtime.yieldVehicle(id)
   },
   exitRide:()=>{const s=runtime.game();if(s.trip?s.trip.enter:s.ride)s.interact()},
   yieldVehicle:runtime.yieldVehicle,spillRide:runtime.spillRide,passengerChanged:alignSeat,restored:reset,
   look(yaw,pitch){input.yaw=wave(yaw+Math.PI);input.pitch=exchangePitch(pitch,input.first);input.lastLook=runtime.game().time},
   handsBusy:()=>{
   const s=runtime.game()
   return !!(s.onBoard||s.shutting||s.p.climb||s.p.seat)
 },
 campusStep:()=>{
   if(w.passengerSeat)return true
   runtime.resumeRide()
   return !blocked()&&activity.begin(!!view.sharedRoom?.carry||combatIntent())
 },
 followCampus:()=>{
   activity.follow()
   clock.advance(runtime.coast)
   if(!nativeSeat())view.movementPose=campusPose
 },traffic:()=>traffic(runtime.game()),vehicle:()=>runtime.game().vehicleId,riding:()=>{
   const s=runtime.game()
   return {phase:s.trip?'transfer':s.ride?'riding':Math.abs(s.car.speed)>.1?'coasting':'parked',speed:s.car.speed}
 },bumper:(id,p,yaw,pitch,roll)=>runtime.game().g.live?.bumper(id,p,yaw,pitch,roll)??false,
 dryMass:e=>runtime.game().g.live?.mass?.(e),releaseVehicle:id=>runtime.game().g.live?.released?.(id),
 tick:(travelled)=>{
   if(travelled)reset()
   if(!blocked()||travelled)view.movementPose=undefined
   if(blocked())runtime.settle()
   else clock.advance(runtime.step)
   const step=write(false)
   return step
 }}
 const render:NonNullable<View['movement']>=(dt,fraction)=>{
   if(!view.movementPose)runtime.frame(dt,clock.phase(fraction))
   view.camera.copy(runtime.camera)
   view.camera.updateProjectionMatrix()
   view.camera.updateMatrixWorld()
 }
 view.movement=render
 let roomBody=false
 // Only the local seated passenger or match participant relinquishes
 // presentation. The driver, bystanders and other room members keep their
 // fitted controller. The room supplies a single seat/court camera.
 function present(){
   const next=nativeSeat()
   if(next===roomBody)return
   roomBody=next
   runtime.actorVisible(!next)
   view.movementPlayer=next?undefined:runtime.avatar
   view.movement=next?undefined:render
   view.movementBlend=next?undefined:blend
   view.movementPose=undefined;view.movementLens=false;view.movementSeatView=undefined
   view.player.root.visible=next
   input.clear();runtime.settle()
 }
 // Standalone activities using the kernel controller must also own the
 // camera, rig and keyboard. Reattach before restoring the campus save.
 const fitted=w.movement
 view.activityController=borrow=>{
   w.movement=borrow?undefined:fitted
   runtime.vehicleVisible(!borrow)
   present()
 }
 return {
   attach(hud:HUD,native:Controls){
     ui=hud
     input.bind(native,hud,view,runtime.game,blocked,activity.prompt,campusControl)
   },
   campusInput(){return campusControl()&&!blocked()},
   // Late-mounted campus fixtures need the same narrow-phase shape in the
   // fitted motor's static query world. Only publish after a full pose batch.
   contacts:{
     add(id:string,shape:Parameters<typeof w.physics.attachSkin>[1]){
       const g=runtime.game().g,c=g.world.createCollider(shape)
       g.names.set(c.handle,id)
       return c
     },
     publish(){
       const g=runtime.game().g
       g.world.step()
       g.generation++
     }
   },
   overlays(){present();if(blocked())input.clear()}
 }
}
