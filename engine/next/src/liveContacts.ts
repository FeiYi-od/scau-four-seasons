// SPDX-License-Identifier: MIT
// One solver owns each object. Borrow the current campus shapes for a
// relative sweep, without adding people or moving vehicles to the walkable
// mesh (a bystander must never become a ledge or an invisible step).
import R from '@dimforge/rapier3d-compat'
import {Vector3} from 'three'
import {rotationAt,rotationPath,turningCast,type RotationPath} from './rotatingCast'
import type {World} from '../../src/kernel/world'
import {COURTYARD_CAR} from '../../src/kernel/protocol'
import {personMass} from '../../src/kernel/physics'
import {releaseBin} from '../../src/systems/collection'
import {bumperExchange,contactPatch,velocity} from '../../src/systems/vehicleImpact'
import {residentAxis} from '../../src/systems/community/stature'
import {vehicleBody,vehicleQ} from '../../src/systems/riding'
import {rot as facing} from './ground'
import {rot,vec,xyz,wave} from '../../src/kernel/math'
import type {Entity,Vec} from '../../src/content/schema'
import type {Motor} from './drive'
import type {Game} from './sim'
import type {Ground,P} from './ground'

const idle={x:0,y:0,z:0},upright={...idle,w:1}
type Peer={id:string,person:boolean,shape:R.Shape,p:P,q:R.Rotation,v:P,r:number,arc?:RotationPath,reserved?:P}
type Hit={id:string,person:boolean,normal1:P,witness1:P,time_of_impact:number,motion:P}
function turn(q:R.Rotation,p:P){
 return new Vector3(p.x,p.y,p.z).applyQuaternion(q)
}
function close(p:P,a:P,d:number){
 return Math.abs(p.x-a.x)<d&&Math.abs(p.z-a.z)<d&&Math.abs(p.y-a.y)<d
}
function propose(o:R.RigidBody,p:P){
 // A travel or a restore is not a sweep across the entire campus.
 if(!o.isKinematic())return idle
 const n=o.nextTranslation()
 if(!close(n,p,1)){Object.assign(p,n);return idle}
 return {x:n.x-p.x,y:n.y-p.y,z:n.z-p.z}
}
// The courtyard car has no native fleet entity. When the player takes
// another vehicle, its original motor stays behind. Advance that motor on
// the same tyres, walls and people as the active one, only while rolling.
function motorPeer(c:Motor,id:string):Peer{
 return {id,person:false,p:{x:c.x,y:c.y+c.centre,z:c.z},q:facing(c.yaw),
   shape:c.shape,r:Math.hypot(c.dims.width,c.dims.length)/2,v:idle}
}
function motorVelocity(c:Motor):Vec{
 const cs=Math.cos(c.yaw),sn=Math.sin(c.yaw)
 return [c.speed*sn+c.side*cs,0,c.speed*cs-c.side*sn]
}
function drivePair(a:Motor,b:Motor,id:string,p:P,v:P,dt:number,hit:Hit,mass:number,occupied:boolean,passenger:boolean){
 const t=dt*hit.time_of_impact
 const p1:Vec=[p.x+v.x*t,p.y,p.z+v.z*t],p2:Vec=[b.x,b.y+b.centre,b.z]
 const size:Vec=[a.dims.width,a.dims.height,a.dims.length],other:Vec=[b.dims.width,b.dims.height,b.dims.length]
 const face=contactPatch(p1,a.yaw,size,p2,b.yaw,other,vec(hit.witness1))
 const pair=bumperExchange({id,p:p1,yaw:a.yaw,size,mass,incoming:vec(v),occupied},
   other,b.loadedMass-(passenger?0:personMass),motorVelocity(b),b.omega,face,a.omega)
 const cs=Math.cos(b.yaw),sn=Math.sin(b.yaw)
 b.speed=sn*pair.linear[0]+cs*pair.linear[2]
 b.side=cs*pair.linear[0]-sn*pair.linear[2]
 b.omega=pair.spin;a.omega=pair.yaw
 return {x:pair.post[0],z:pair.post[2],closing:Math.max(0,pair.closing)}
}
export class LiveContacts{
 private spareTick=-1
 private drivingSpare=false
 private motorContact=-1
 private recoilUntil=-1
 private prior?:Motor
 get spare(){return this.prior}
 set spare(c:Motor|undefined){
   if(c===this.prior)return
   this.prior=c
   this.spareTick=this.motorContact=this.recoilUntil=-1
 }
 rolling(c:Motor){return this.drivingSpare&&c===this.spare&&this.s.tick<=this.recoilUntil}
 advanceSpare(){
   const c=this.spare,s=this.s
   if(!s||!c||c===s.car||s.tick===this.spareTick||!c.speed&&!c.side&&!c.omega)return false
   this.spareTick=s.tick
   const peers=this.peers
   this.peers=peers.filter(a=>a.id!==COURTYARD_CAR)
   this.peers.push(motorPeer(s.car,s.vehicleId!))
   if(!s.onBoard&&close(s.p,c,10))this.peers.push({id:'player',person:true,p:{x:s.p.x,y:s.p.y+.79,z:s.p.z},
     q:upright,shape:new R.Capsule(.555,.235),r:.235,v:idle})
   this.drivingSpare=true
   try{c.drive(this.g,0,0,false,false)}
   finally{this.peers=peers;this.drivingSpare=false}
   return true
 }

 private peers:Peer[]=[]
 private swept=false
 private s!:Game
 private recent=new Map<string,number>()
 readonly people:(P&{crouch:number})[]=[]
 traffic:Entity[]=[]
 mass?:(e:Entity)=>number|undefined
 parked?:ReadonlyMap<string,R.Collider>
 private struck=new Set<string>()
 released?:(id:string)=>void
 constructor(private w:World,private g:Ground,private loads:Map<string,R.RigidBody>){}
 // The parked skin can be smaller than the live bumper. Keep incoming
 // traffic outside the actual driving envelope, even on a world tick
 // that has no motor substep. Ignore a separating initial overlap.
 bumper(id:string,foot:Vec,yaw:number,pitch:number,roll:number){
   const c=this.s?.car
   if(!c||id===this.s.vehicleId||Math.abs(foot[0]-c.x)>15||Math.abs(foot[2]-c.z)>15)return false
   const e=this.w.defs.get(id)
   if(!e?.ride)return false
   const b=this.w.physics.object(id),at=xyz(vehicleBody(foot,e.ride,yaw,pitch,roll))
   const face=rot(vehicleQ(yaw,pitch,roll))
   const p={x:c.x,y:c.y+c.centre,z:c.z},q=facing(c.yaw)
   // A deck profile is split from bonnet to boot. The first panel alone
   // misses a reversing car and a rear quarter sliding into the driver.
   // The pieces share the chassis frame. Test separation per piece too.
   for(let i=0,n=b.numColliders();i<n;i++){
     const part=b.collider(i)
     if(part.isSensor()||!part.isEnabled())continue
     const shape=part.shape,hit=shape.contactShape(at,face,c.shape,p,q,.001)
     if(!hit)continue
     const prior=shape.contactShape(b.translation(),b.rotation(),c.shape,p,q,.001)
     if(!prior||hit.distance<prior.distance-.000001)return true
   }
   return false
 }
 begin(s:Game){
   this.s=s;this.peers.length=this.people.length=0;this.struck.clear();this.swept=false
   if(this.spare&&this.spare!==s.car&&close(this.spare,s.car,18))
     this.peers.push(motorPeer(this.spare,COURTYARD_CAR))
   for(const {id,collider:c,body} of this.w.physics.walkingBodies()){
     const p=body.translation()
     if(!close(p,s.p,10)&&!close(p,s.car,12)||!body.isEnabled()||!c.isEnabled())continue
     const v=propose(body,p),half=c.halfHeight()
     this.people.push({x:p.x+v.x,y:p.y+v.y,z:p.z+v.z,crouch:Math.max(0,Math.min(1,(.607-half)/.16))})
     p.y+=residentAxis+half
     this.peers.push({id,person:true,p,q:upright,shape:c.shape,v,r:c.radius()})
   }
   for(const e of this.traffic){
     const id=e.id,body=this.w.physics.object(id)
     if(id===s.vehicleId||!body?.isEnabled()||this.w.physics.stored.has(id)||e.body?.shape!=='box')continue
     const p=body.translation(),r=Math.hypot(...e.body.size)/2
     if(this.parked?.has(id)&&!close(p,s.car,s.car.dims.length/2+1+r))continue
     if(!close(p,s.p,4+r)&&!close(p,s.car,s.car.dims.length/2+3+r))continue
     const reserved=propose(body,p)
     let v=reserved
     const slide=this.w.state.vehicles[id]?.coast?.slide
     // A halted incoming sweep still owns momentum at the contact. Only
     // extrapolate it toward us. Guessing free space behind a blocked
     // departing vehicle lets a faster driver enter a queue.
     if(slide&&slide.x*(s.car.x-p.x)+slide.z*(s.car.z-p.z)>0&&
        Math.hypot(v.x,v.z)+.0004<Math.hypot(slide.x,slide.z)/90)
       v={x:slide.x/90,y:v.y,z:slide.z/90}
     const q=body.rotation()
     // A slide that stops against a wall can still have a final turn.
     const arc=body.isKinematic()?rotationPath(q,body.nextRotation()):undefined
     // A second contact can catch a rear corner even after the other
     // driver has stopped. Limit the extra queries to adjacent cabins.
     const adjacent=e.ride?.cabin&&close(p,s.car,s.car.dims.length/2+r+1)
     const sweep=arc||slide||adjacent?reserved:undefined
     if(sweep)this.swept=true
     for(let j=0;j<body.numColliders();j++){
       const c=body.collider(j)
       if(c.isSensor()||!c.isEnabled())continue
       const u=body.isDynamic()?body.linvel():undefined
       this.peers.push({id,person:false,p,q,arc,reserved:sweep,shape:c.shape,r,
         v:u?{x:u.x/90,y:u.y/90,z:u.z/90}:v})
     }
   }
 }
 canStep(handle:number){
   const id=this.g.names.get(handle)
   // Keep a walking approach to loose cargo available for pickup.
   // Jump is still a deliberate way to mount or clear a parked object.
   return !id||!this.loads.has(id)&&!id.startsWith('deck.')&&!id.startsWith('parked.')
 }
 private note(id:string,name:string){
   const key=id+'/'+name,t=this.s.tick
   if(t-(this.recent.get(key)??-100)>14)this.s.event(name)
   this.recent.set(key,t)
 }
 // Recover a small initial overlap even at rest. Return the correction to
 // Ground.slide, which sweeps it against walls before actually moving.
 recover(p:P,shape:R.Capsule){
   let x=0,z=0
   for(const a of this.peers){
     if(!a.person||!close(a.p,p,2))continue
     const h=a.shape.contactShape(a.p,a.q,shape,p,upright,0)
     if(!h||h.distance>=-.001)continue
     const n=h.normal1,d=Math.hypot(n.x,n.z)
     if(d<.1)continue
     const k=Math.min(.042,-h.distance+.002)/d
     x+=k*n.x;z+=k*n.z
   }
   const k=Math.min(1,.045/Math.max(1e-6,Math.hypot(x,z)))
   return {x:x*k,z:z*k}
 }
 // Rapier reports local witnesses for a shape pair, world witnesses for a
 // scene query. Convert once here so the response code uses one convention.
 cast(p:P,q:R.Rotation,v:P,shape:R.Shape,range:number,skin:number,limit:number,start=0,span=1){
   let first:Hit|undefined
   for(const a of this.peers){
     // On foot, use the detailed parked roof, bonnet and windows.
     // The motor also sees the physical receiver's native bumper.
     if(!a.person&&shape instanceof R.Capsule&&this.parked?.has(a.id))continue
     // Cover rotation between the two clocks without inflating a
     // walker's path or moving a bicycle before physical contact.
     const gap=skin+(shape instanceof R.RoundCuboid?(a.person?.015:a.r>1.6?.005:0):0)
     const r=range+a.r+gap+.02
     if(Math.abs(a.p.x-p.x)>r+Math.abs(v.x)+Math.abs(a.v.x)||
        Math.abs(a.p.z-p.z)>r+Math.abs(v.z)+Math.abs(a.v.z))continue
     const u=a.v,at=start?{x:a.p.x+u.x*start,y:a.p.y+u.y*start,z:a.p.z+u.z*start}:a.p
     const d=span===1?u:{x:u.x*span,y:u.y*span,z:u.z*span}
     if(a.arc&&shape instanceof R.RoundCuboid){
       const contact=turningCast(a.arc,a.r,a.shape,at,d,shape,p,q,v,gap,limit,start,span)
       if(contact){
         first={id:a.id,person:false,...contact}
         limit=contact.time_of_impact
       }
       continue
     }
     const h=a.shape.castShape(at,a.q,d,shape,p,q,v,gap,limit,false)
     if(!h)continue
     const n=turn(a.q,h.normal1),t=h.time_of_impact
     if(n.x*(v.x-d.x)+n.z*(v.z-d.z)>=-1e-7||n.x*n.x+n.z*n.z<.01)continue
     const atHit=turn(a.q,h.witness1).add(at).addScaledVector(d,t)
     first={id:a.id,person:a.person,normal1:n,witness1:atHit,time_of_impact:t,motion:d}
     limit=t
   }
   return first
 }
 // A sweep resolves the first contact. A rotating car may then put a
 // different panel across the remaining tangent. Resolve that small
 // positional error against the reserved pose, without a second impact.
 clearPanels(to:P,q:R.Rotation,shape:R.Shape,range:number,end:number){
   if(!this.swept)return
   let nx=0,nz=0
   for(let pass=0;pass<3;pass++){
     let depth=0,dx=0,dz=0
     for(const a of this.peers){
       if(!a.reserved||!close(to,a.p,range+a.r+1))continue
       const u=a.reserved,pos={x:a.p.x+u.x*end,y:a.p.y+u.y*end,z:a.p.z+u.z*end}
       const h=a.shape.contactShape(pos,a.arc?rotationAt(a.arc,end):a.q,shape,to,q,.001)
       if(!h||h.distance>=.001-depth)continue
       const {x,z}=h.normal1,l=x*x+z*z
       if(l<.1)continue
       depth=.001-h.distance
       dx=x;dz=z
     }
     if(!depth)break
     // With another chassis at our back the second projection can
     // undo the first. Follow the first plane's tangent at this corner.
     const dot=Math.min(0,dx*nx+dz*nz),x=dx-nx*dot,z=dz-nz*dot
     const along=x*dx+z*dz
     if(along<.01)break
     const k=Math.min(depth/along,.085/Math.sqrt(along))
     to.x+=k*x;to.z+=k*z
     const l=Math.hypot(dx,dz)
     nx=dx/l;nz=dz/l
   }
 }
 // Steering around a stationary bystander must not sweep a rear corner
 // into them even when the centre barely moved. Always permit separation.
 turns(p:P,q:R.Rotation,to:P,yaw:R.Rotation,shape:R.Shape,range:number,end:number){
   for(const a of this.peers){
     if(!close(to,a.p,range+a.r+1))continue
     const u=a.reserved??a.v,pos={x:a.p.x+u.x*end,y:a.p.y+u.y*end,z:a.p.z+u.z*end}
     const face=a.arc?rotationAt(a.arc,end):a.q
     const h=a.shape.contactShape(pos,face,shape,to,yaw,.001)
     if(!h||h.distance>=(a.reserved ? .0005 : -.001))continue
     const prev=a.shape.contactShape(pos,face,shape,p,q,.001)
     if(!prev||h.distance<prev.distance-.0001)return false
   }
   return true
 }
 fixed(h:R.ColliderShapeCastHit):Hit{
   const name=this.g.names.get(h.collider.handle)??''
   const id=name.startsWith('deck.')?name.slice(5):name.startsWith('parked.')?name.slice(7):name
   return {id,person:false,normal1:h.normal1,witness1:h.witness1,time_of_impact:h.time_of_impact,motion:idle}
 }
 private load(hit:Hit,v:P,dt:number,mass:number,force:number){
   const body=this.loads.get(hit.id)
   if(!body?.isEnabled()||this.w.physics.stored.has(hit.id))return
   const n=hit.normal1,at=hit.witness1,u=body.velocityAtPoint(at)
   const d=Math.hypot(n.x,n.z)
   if(d<.18)return
   const x=n.x/d,z=n.z/d,closing=(u.x-v.x)*x+(u.z-v.z)*z
   if(this.w.physics.wheelieBins.has(hit.id)){
     if(closing<=.02&&!body.isDynamic()||!releaseBin(this.w,hit.id))return
   }else if(!body.isDynamic())return
   if(closing<=.02)return {x:v.x,z:v.z,closing:0}
   // Bounded horizontal impulse at the witness retains off-centre torque.
   // Downward floor contact and a receding handoff cannot launch cargo.
   const r=new Vector3().subVectors(at,body.worldCom()),k=r.cross({x,y:0,z})
   const q=body.effectiveWorldInvInertia()
   const angular=k.x*(q.m11*k.x+q.m12*k.y+q.m13*k.z)+k.y*(q.m21*k.x+q.m22*k.y+q.m23*k.z)+
     k.z*(q.m31*k.x+q.m32*k.y+q.m33*k.z)
   const impulse=Math.min(force*dt,closing/(1/mass+1/Math.max(.01,body.mass())+Math.max(0,angular)))
   body.applyImpulseAtPoint({x:-x*impulse,y:0,z:-z*impulse},at,true)
   this.note(hit.id,'load.contact')
   return {x:v.x+x*impulse/mass,z:v.z+z*impulse/mass,closing}
 }
 walk(hit:Hit,v:P,dt:number){
   if(hit.person)this.note(hit.id,'person.contact')
   else this.load(hit,v,dt,personMass,390)
 }
 drive(hit:Hit,c:Motor,p:P,v:P,dt:number,occupied:boolean,throttle=0){
   if(hit.person){this.note(hit.id,'car.yield');return}
   // The receiver only advances once per campus tick. A second motor
   // substep can reach the same patch before that motion is published.
   if(this.struck.has(hit.id))return {x:v.x,z:v.z,closing:0}
   const id=this.drivingSpare?COURTYARD_CAR:this.s.vehicleId??COURTYARD_CAR
   const mass=c.loadedMass-(occupied?0:personMass)
   if(this.spare&&this.spare!==this.s.car&&hit.id===(this.drivingSpare?this.s.vehicleId:COURTYARD_CAR)){
     if(this.motorContact===this.s.tick)return {x:v.x,z:v.z,closing:0}
     const b=this.drivingSpare?this.s.car:this.spare
     const result=drivePair(c,b,id,p,v,dt,hit,mass,occupied,this.drivingSpare&&this.s.ride)
     if(result.closing>.001){
       this.motorContact=this.s.tick
       if(occupied&&throttle)this.recoilUntil=this.s.tick+5
       this.note(hit.id,'car.displace')
     }
     return result
   }
   if(!this.w.physics.fleet.has(hit.id)){
     const result=this.load(hit,v,dt,mass,26000)
     if(result)this.struck.add(hit.id)
     return result
   }
   const {width,height,length}=c.dims,t=hit.time_of_impact,n=hit.normal1
   const other=this.w.state.vehicles[hit.id]
   if(!other)return
   const u=other.fall?this.w.physics.object(hit.id).velocityAtPoint(hit.witness1):xyz(velocity(other))
   const spin=other.coast?.slide?.spin
   if(spin&&!other.fall){
     const centre=this.w.physics.object(hit.id).translation()
     u.x+=spin*(hit.witness1.z-centre.z)
     u.z-=spin*(hit.witness1.x-centre.x)
   }
   const closing=Math.max(0,(u.x-v.x)*n.x+(u.z-v.z)*n.z)
   if(closing<.01&&(other.coast||other.fall?.phase==='loose'))return {x:v.x,z:v.z,closing:0}
   const at:Vec=[p.x+v.x*dt*t,p.y,p.z+v.z*dt*t]
   const e=this.w.defs.get(hit.id)!
   const motor={spin:c.omega,throttle,receiverMass:this.mass?.(e),react:(spin:number)=>{c.omega=spin}}
   const post=this.w.movementImpact({id,motor,p:at,size:[width,height,length],yaw:wave(c.yaw+Math.PI),
     incoming:vec(v),occupied,mass},hit.id,vec(hit.witness1),[-n.x,-n.y,-n.z])
   if(!post)return
   this.struck.add(hit.id)
   this.note(hit.id,'car.displace')
   this.released?.(hit.id)
   return {x:post[0],z:post[2],closing}
 }
}
