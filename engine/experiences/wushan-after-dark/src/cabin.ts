import {Vector3 as V,Quaternion} from 'three'
import {cabinEntries,pilot,steeringTurn,rimHandoff} from 'ws/systems/cabin'
import {cabinTransfer,transferSample,footSpace} from 'ws/systems/transfer'
import {vehicleFoot,toVehicle} from 'ws/systems/riding'
import {look,vadd,wave,plane} from 'ws/kernel/math'
import {face} from 'ws/systems/facing'
import {entryFrame} from 'ws/view/avatar/boarding'
import {cabinRim} from 'ws/view/avatar/rim'

export const bus='fleet.zijing'
const clamp=t=>Math.min(1,Math.max(0,t))
const point=p=>new V(...p)
const vec=v=>v.toArray()
// The campus platform marker is across the vehicle. Start the story at a
// supported driver-side landing before the first frame is ever drawn.
export function driverStart(w){
 const v=w.state.vehicles[bus],e=w.defs.get(bus),s=e.ride,p=w.physics,a=w.actor
 const foot=vehicleFoot(p.p(bus),s,v.yaw,v.pitch,v.roll)
 const door=cabinEntries(foot,s,v).find((_,i)=>s.cabin.entry[i][0]<0)
 if(!door)return
 for(const [x,z] of [[-.53,.83],[-.42,.48],[-.24,.12],[0,0]]){
   const q=footSpace(p,vadd(door,toVehicle([x,0,z],v.yaw,v.pitch,v.roll)),.36)
   if(!q)continue
   const yaw=look(q,pilot(foot,s,v)),facing=face(yaw)
   const t=cabinTransfer(p,{p:q,yaw,pitch:-.14,facing},e,v,foot,false,-1)
   if(t?.side!==-1)continue
   Object.assign(a,{p:q,yaw,facing,pitch:-.14,v:[0,0,0],grounded:true})
   p.place(q)
   return
 }
}

// Use the same contacts as View.updatePose. The passenger script never
// supplies a fake chair height, a world-aligned wheel or a scaled skeleton.
export function relief(w,view,actor){
 const binding=view.bindings.get(bus),{mesh,e}=binding,s=e.ride
 const pivot=point(s.steeringPivot),axis=point(s.steeringAxis).normalize()
 const size=point(s.grip).distanceTo(pivot)
 const left=p=>[2*s.seat[0]-p[0],p[1],p[2]]
 const localSeat=[s.seat[0],0,s.seat[2]]
 const root=actor.root
 let plan,via,progress=0,arrival=0,mounting=false
 function prepare(board=false){
   const v=w.state.vehicles[bus]
   const foot=vehicleFoot(w.physics.p(bus),s,v.yaw,v.pitch,v.roll)
   const p=pilot(foot,s,v)
   plan=cabinTransfer(w.physics,{p,yaw:v.yaw,pitch:-.16},e,v,foot,true,-1)
   if(!plan)return false
   mounting=board;arrival=0
   if(board){
     const entry=cabinTransfer(w.physics,{p:plan.via,yaw:v.yaw,pitch:-.12},e,v,foot,false,plan.side)
     if(!entry||entry.side!==plan.side){plan=null;return false}
     plan=entry
   }else{
     // A tug puts the landing foot further out than a normal dismount.
     // Keep the arms clear of the post when turning back to face the player.
     const landing=footSpace(w.physics,vadd(plan.via,toVehicle([plan.side*.127,0,.052],v.yaw,0,0)),.25)
     if(landing)plan={...plan,via:landing,walk:landing}
   }
   via=point(plan.via).sub(point(foot)).applyQuaternion(new Quaternion().setFromEuler(
     root.rotation.clone().set(v.pitch,v.yaw,v.roll,'YXZ')).invert())
   progress=0
   return true
 }
 function draw(state,dt,time){
   const v=state.vehicles[bus]
   const world=p=>point(p).applyQuaternion(mesh.quaternion).add(mesh.position)
   const dock=world(localSeat)
   if(mounting&&arrival<1.47){
     const end=world(vec(via)),side=plan.side
     const start=world([-.25,0,-3.52]),nose=world([side*1.62,0,-3.52])
     const u=arrival/1.47,corner=.48
     const smooth=(e)=>{const x=clamp(e);return x*x*(3-2*x)}
     const leg=clamp((u-corner)/(1-corner))
     const p=u<corner?start.clone().lerp(nose,u/corner):nose.clone().lerp(end,leg)
     const round=smooth((u-.36)/.24)*(1-smooth((u-.60)/.28))
     p.add(new V(side*(.115*round+.15*Math.sin(leg*Math.PI)),0,0).applyQuaternion(mesh.quaternion))
     const first=look(vec(start),vec(nose)),mid=look(vec(nose),vec(end))
     const facing=first+wave(mid-first)*smooth((u-.30)/.31)
     // Meet the actual opening frame without a second snap to face the dash.
     const last=transferSample({...plan,initialYaw:v.yaw,initialBody:v.yaw},0).body
     const yaw=facing+wave(last-facing)*smooth((u-.685)/.315)
     root.visible=true;root.position.copy(p);root.rotation.set(0,yaw,0,'YXZ')
     actor.update({dt,time,action:'free',ride:null,grounded:true,vertical:0,held:null,charge:0,release:0,steer:0,contact:0,carry:null,
       speed:(1-smooth((u-.89)/.11))*1.95,locomotion:true,pitch:-.1,strafe:0,yaw})
     return
   }
   const t=plan&&(progress>0||mounting)?{...plan,yaw:v.yaw,initialYaw:v.yaw,initialBody:v.yaw,
      dock:vec(dock),walk:vec(world(vec(via))),via:vec(world(vec(via))),index:progress*plan.duration}:null
   const sample=t?transferSample(t):null
   const contact=sample?.dock??1,yaw=sample?.body??v.yaw,side=t?.side??-1
   root.visible=true
   root.position.copy(sample?point(sample.p):dock)
   root.rotation.set(v.pitch*contact,yaw,v.roll*contact,'YXZ')
   const inv=root.quaternion.clone().invert()
   const local=q=>vec(q.sub(root.position).applyQuaternion(inv))
   const to=q=>local(q.applyQuaternion(mesh.quaternion).add(mesh.position))
   const frame={dt,time,grounded:true,vertical:0,held:null,charge:0,release:0,steer:v.steer,pitch:sample?.pitch??-.13,
     carry:null,strafe:0,speed:v.speed,yaw,contact,side,still:0,looking:wave((sample?.yaw??v.yaw)-yaw)+v.steer*.31}
   if(sample&&sample.stage===0){
     actor.update({...frame,action:'free',ride:null,speed:0})
     return
   }
   const rim=cabinRim(mesh,inv,axis,to(pivot.clone()),size,steeringTurn(s,v))
   const grip=(p,sign)=>to(point(p).sub(pivot).applyAxisAngle(axis,rimHandoff(rim.turn,sign).turn).add(pivot))
   const cabin={rim,steps:s.cabin.steps.map(([x,y,z])=>to(new V(side*x,y,z))),
     door:t?entryFrame(mesh,inv,s.seat,s.cabin.steps,side,to,s.cabin.door):undefined}
   const ride={seat:[0,s.seat[1],0],cabin,air:v.axles?.air??0,leftGrip:grip(left(s.grip),-1),rightGrip:grip(s.grip,1),
     leftRest:to(point(left(s.foot))),rightRest:to(point(s.foot))}
   actor.update({...frame,action:'ride',ride,transfer:t?{via:local(point(t.via)),dock:local(point(t.dock)),stage:sample.stage,gear:0}:undefined})
 }
 // Reach for the near upper arm only while it is outside the post.
 function grasp(frame,player){
   if(!plan||progress<.4||progress>.96)return
   const side=plan.side<0?'R':'L',arm=plan.side<0?'R':'L'
   const target=actor.rig['arm'+arm].position.clone().lerp(actor.rig['elbow'+arm].position,.54)
     .applyQuaternion(root.quaternion).add(root.position).sub(player.root.position).applyQuaternion(player.root.quaternion.clone().invert())
   const delta=target.sub(player.rig['arm'+side].position)
   const weight=clamp((progress-.4)/.14)*clamp((.96-progress)/.14)*clamp((1.04-delta.length())/.35)
   if(weight>0)frame.reach={[side]:{x:delta.x,y:delta.y,z:delta.z+.203,weight,curl:.83}}
 }
 return {prepare,draw,grasp,
   boardAt(t){arrival=t;progress=clamp((arrival-1.47)/1.69)},
   seat(){plan=null;progress=0;arrival=0;mounting=false},
   get boarding(){return mounting&&!!plan},
   get plan(){return plan},get progress(){return progress},
   advance(ticks){progress=clamp(ticks/plan.duration);return progress},
   mark(){return vadd(plan.via,toVehicle([plan.side*.335,0,.54],plan.yaw,0,0))}}
}

// A rider on a real bench follows suspension travel and roll.
export function bench(view,actor,dt,time,index=0){
 const {mesh,e}=view.bindings.get(bus),slot=e.seat.slots[index],v=view.w.state.vehicles[bus]
 const local=vadd(slot.at,e.ride.offset)
 local[1]-=slot.height
 actor.root.visible=true
 actor.root.position.fromArray(local).applyQuaternion(mesh.quaternion).add(mesh.position)
 actor.root.quaternion.copy(mesh.quaternion).multiply(new Quaternion().setFromAxisAngle(new V(0,1,0),slot.yaw||0))
 actor.update({dt,time,action:'sit',sitting:{height:slot.height,depth:slot.depth,yaw:0},passengerHands:'lap',
   yaw:v.yaw+(slot.yaw||0),speed:0,vertical:0,grounded:true,held:null,charge:0,release:0,steer:0,pitch:-.12,carry:null,ride:null,strafe:0,contact:1})
}
