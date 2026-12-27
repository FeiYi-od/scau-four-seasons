// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import {DT,type Vehicle} from '../kernel/protocol'
import {chassisMass,type Physics} from '../kernel/physics'
import {approach,clamp,delta,dot,forward,mul,norm,right,rot,vadd,vec,wave,xyz} from '../kernel/math'
import {rollCorners} from './cabin'
import {rollAxles} from './axles'
import {roadFit} from './suspension'
import {vehicleBody,vehicleClearance,vehicleFoot,vehicleQ} from './riding'
import {basketLoad} from './basket'

export type Crash={a:Entity;b:Entity;incoming:Vec;occupied:boolean;cause?:number}
type Face={at:Vec;n:Vec;lever:number}
const cross=(r:Vec,n:Vec)=>r[2]*n[0]-r[0]*n[2]

/** Narrow phase is still the wheel / chassis sweep. Once it reports an
 * actual hit, reconstruct the horizontal contact patch in the final poses.
 * A broad bumper hitting square-on must not select an arbitrary corner. */
export function contactPatch(a:Vec,yaw:number,size:Vec,b:Vec,angle:number,other:Vec,witness?:Vec):Face{
  const d=delta(b,a),axes=[right(yaw),forward(yaw),right(angle),forward(angle)]
  const radius=(n:Vec,i:number,s:Vec)=>(Math.abs(dot(n,axes[i]))*s[0]+Math.abs(dot(n,axes[i+1]))*s[2])*.5
  let gap=-Infinity,n=axes[0]
  for(const u of axes){
    const separation=Math.abs(dot(d,u))-radius(u,0,size)-radius(u,2,other)
    if(separation>gap){n=dot(d,u)<0?mul(u,-1):u;gap=separation}
  }
  const t:Vec=[-n[2],0,n[0]],x=dot(d,t)
  const l=radius(t,0,size),r=radius(t,2,other)
  const lo=Math.max(-l,x-r),hi=Math.min(l,x+r),mid=(lo+hi)*.5
  const plane=radius(n,0,size)+gap*.5
  let shared=mid
  if(witness&&hi>lo){
    // A rounded corner hits at one end of the projected overlap. Use
    // the sweep witness along the shared tangent there. When the faces
    // flatten against each other a single witness is arbitrary, so fade
    // to the patch centre over the last few cm of depth difference.
    const w=delta(witness,a),lateral=dot(w,t)
    const spread=(hi-lo)*Math.min(Math.abs(dot(axes[0],axes[2])),Math.abs(dot(axes[0],axes[3])))
    if(Math.abs(dot(w,n)-plane)<.22&&lateral>lo-.08&&lateral<hi+.08)
      shared+=(clamp(lateral,lo,hi)-mid)*clamp((spread-.015)/.06)
  }
  const at=vadd(vadd(a,n,plane),t,shared)
  at[1]=(Math.min(a[1]+size[1]*.5,b[1]+other[1]*.5)+Math.max(a[1]-size[1]*.5,b[1]-other[1]*.5))*.5
  return {at,n,lever:cross(delta(at,b),n)}
}

export function velocity(v:Vehicle,speed=v.speed):Vec{
  const loose=v.coast?.slide
  return loose?[loose.x,0,loose.z]:mul(forward(v.yaw),speed)
}

/** A constrained driver gives up momentum along the rolling axis.
 * A parked frame is free to move in either horizontal direction and to
 * yaw at the contact lever. Friction acts on the resulting motion, never
 * on approach. All bodies are still tested against the environment. */
export function strike(p:Physics,fleet:Record<string,Vehicle>,request:Crash){
  const {a,b,occupied,incoming}=request
  if(a.body?.shape!=='box'||b.body?.shape!=='box'||!a.ride||!b.ride)return
  const v=fleet[a.id],w=fleet[b.id]
  const source={id:a.id,p:vec(p.object(a.id).nextTranslation()),yaw:v.yaw,size:a.body.size,
    mass:chassisMass(a,occupied),occupied,incoming}
  const limit=Math.max(2.55,a.ride.maxSpeed)
  return strikeFrom(p,source,b,w,post=>{if(occupied)v.speed=clamp(dot(post,forward(v.yaw)),-limit,limit)})
}

// The same impulse law for a native chassis and a separately integrated
// motor. The latter retains lateral velocity, with no surrogate Vehicle.
export type ImpactSource={id:string,p:Vec,yaw:number,size:Vec,mass:number,occupied:boolean,incoming:Vec,motor?:BumperMotor}
// The independent driver has two translation axes plus yaw. Treat both
// centres as free in the plane, solve at their common patch and only
// exchange momentum along a closing normal. A resting bumper never bounces.
export type BumperMotor={spin:number;throttle:number;receiverMass?:number;react:(spin:number)=>void}
export function bumperExchange(a:ImpactSource,size:Vec,m:number,previous:Vec,turn:number,face:Face,spin=a.motor?.spin??0){
  const {at,n,lever}=face,own=a.mass
  const arm=cross(delta(at,a.p),n)
  const inertia=(kg:number,[x,,z]:Vec)=>kg*(x*x+z*z)/12
  const ia=inertia(own,a.size),ib=inertia(m,size)
  const closing=dot(delta(a.incoming,previous),n)+spin*arm-turn*lever
  const inverse=1/own+1/m+arm*arm/ia+lever*lever/ib
  const restitution=.12*clamp((closing-.68)/2.1)
  const impulse=Math.max(0,closing)*(1+restitution)/inverse
  return {impulse,closing,post:vadd(a.incoming,n,-impulse/own),linear:vadd(previous,n,impulse/m),
    spin:turn+impulse*lever/ib,yaw:spin-impulse*arm/ia}
}

export function strikeFrom(p:Physics,a:ImpactSource,b:Entity,w:Vehicle,respond:(post:Vec)=>void,
  pinned?:(other:string,n:Vec)=>boolean,witness?:Vec){
  if(b.body?.shape!=='box'||!b.ride)return
  const {occupied,incoming}=a,pb=vec(p.object(b.id).nextTranslation())
  const {at,n,lever}=contactPatch(a.p,a.yaw,a.size,pb,w.yaw,b.body.size,witness)
  const previous=velocity(w),turn=w.coast?.slide?.spin??0
  const drive=forward(a.yaw),along=dot(drive,n)
  const closing=dot(delta(incoming,previous),n)-turn*lever
  const m=a.motor?.receiverMass??chassisMass(b,false),own=a.mass
  const [width,,length]=b.body.size,inertia=m*(width*width+length*length)/12
  const pair=a.motor?bumperExchange(a,b.body.size,m,previous,turn,{at,n,lever}):undefined
  const impulse=pair?.impulse??Math.max(0,closing)*(1+.095*clamp((closing-.35)/2))/(1/m+lever*lever/inertia+(occupied?along*along:1)/own)
  // A vehicle pinned between a bumper and masonry can't acquire free
  // flight on every tick. Inspect the space just ahead of its full shell.
  if(impulse>0&&!w.coast){
    const at=vehicleFoot(pb,b.ride,w.yaw,w.pitch,w.roll)
    const q=vadd(at,n,Math.min(.012,Math.max(.001,impulse/m*DT)))
    const skip=[a.id,...basketLoad(p,b,w)]
    const obstacle=vehicleClearance(p,b,q,w.yaw,w.pitch,w.steer,false,w.roll,skip)
    if(obstacle&&(!p.fleet.has(obstacle)||pinned?.(obstacle,n)))return
  }
  const post=pair?.post??vadd(incoming,n,-impulse/own)
  respond(post)
  if(impulse<=1e-6)return
  const linear=pair?.linear??vadd(previous,n,impulse/m),speed=norm(linear)
  const spin=clamp(pair?.spin??turn+impulse*lever/inertia,-35,35)
  if(pair)a.motor!.react(pair.yaw)
  if(speed<.016&&Math.abs(spin)<.018)return
  const scale=speed>65?65/speed:1
  const slide={x:linear[0]*scale,z:linear[2]*scale,spin,source:a.id}
  const data={at,normal:n,impulse,speed:speed*scale,spin,sourceMass:own,mass:m}
  return {data,slide}
}

type Boundary=(p:Vec,yaw:number,roll:number,pitch:number)=>string|undefined

/** Integrate the centre, then fit the actual wheelbase on every swept
 * substep. Odometer measures the full displacement. Wheels turn only
 * by the rolling component, even during a sideways slide. */
export function slideChassis(p:Physics,e:Entity,v:Vehicle,wet:number,boundary:Boundary,pressure=0,liveDriver?:string){
  const skid=v.coast!.slide!,s=e.ride!,shape=e.body
  if(shape?.shape!=='box')throw Error('slide-without-chassis')
  let foot=vehicleFoot(p.p(e.id),s,v.yaw,v.pitch,v.roll)
  p.ensure(foot)
  const f=forward(v.yaw),r=right(v.yaw),start=velocity(v)
  const water=p.waterAt(foot)?.depth??0
  const scale=1/(1+DT*clamp(water/.92)*(.86+1.24*norm(start)))
  const loss=DT*(v.axles?.air===3?0:9.81*(1-.31*clamp(wet)))
  const radius=Math.hypot(shape.size[0],shape.size[2])*.5
  // Integrate up to the instant of rest, even if it occurs inside a tick.
  // A light bicycle nudging a coach can settle within the first 11 ms.
  const decay=(u:number,k:number)=>{
    const drop=k*loss,end=approach(u,0,drop)*scale
    const mean=(u+end)*.5*(drop>Math.abs(u)?Math.abs(u)/drop:1)
    return {end,mean}
  }
  // A pressed chassis rolls on its tyres. Once the driver lets go,
  // return to the parked brake over a few ticks, also for a side skid.
  const travel=decay(dot(start,f),s.cabin?.48-.415*pressure:.24),lateral=decay(dot(start,r),.64-.49*pressure)
  const angular=decay(skid.spin,.83/Math.max(.25,radius))
  const linear=vadd(mul(f,travel.mean),r,lateral.mean),spin=angular.mean
  const terminal=vadd(mul(f,travel.end),r,lateral.end)
  const distance=norm(linear),extent=distance+Math.abs(spin)*radius
  const steps=Math.max(1,Math.ceil(extent*DT/.044)),dt=DT/steps
  const ids=s.basket?basketLoad(p,e,v):[]
  // The driver's parked mesh has square corners. At oblique angles it
  // can overlap a separating bumper for the entire recoil. The boundary
  // callback already sweeps the live, rounded shell at every trial pose.
  if(liveDriver)ids.push(liveDriver)
  let blocked:string|undefined
  for(let i=0;i<steps;i++){
    const yaw=wave(v.yaw+spin*dt),guess=vadd(foot,linear,dt)
    const progress=dot(linear,forward(yaw))
    const road=s.cabin||s.cart?roadFit(p,s,foot,guess,yaw,v,v.steer,progress,dt,0):undefined
    const fit=road??rollAxles(p,s,{p:foot,...v},guess,yaw,v.steer,v.roll,v.axles,progress,dt)
    if(typeof fit==='string'){blocked=fit;break}
    const roll=road&&typeof road!=='string'?road.roll:v.roll
    const test=(at:Vec,a:number,b:number,c:number)=>{
      const hit=p.outside(at)||boundary(at,a,c,b)||vehicleClearance(p,e,at,a,b,v.steer,false,c,ids)
      if(hit!==skid.source||hit===liveDriver)return hit
      // The empty bike's handlebar sweep is wider than its parked shape.
      // Permit release of this contact only while the gap is increasing.
      const o=p.object(hit)??p.contactShape(hit),centre=vehicleBody(at,s,a,b,c)
      const other=p.contactShape(hit)
      if(!o||!other)return hit
      const body=p.object(e.id),near=p.sections(e.id)??[body.collider(0)],far=p.sections(hit)??[other]
      const q=o.rotation(),pos=o.translation(),from=body.translation(),facing=body.rotation()
      const to=xyz(centre),angle=rot(vehicleQ(a,b,c))
      let prev=.38,next=.38
      for(const part of near)for(const peer of far){
        const old=part.shape.contactShape(from,facing,peer.shape,pos,q,.38)
        const test=part.shape.contactShape(to,angle,peer.shape,pos,q,.38)
        if(old)prev=Math.min(prev,old.distance)
        if(test)next=Math.min(next,test.distance)
      }
      if(next>prev+.000001&&next>=-.002)
        return vehicleClearance(p,e,at,a,b,v.steer,false,c,[...ids,hit])
      return hit
    }
    const hit=test(fit.p,yaw,fit.pitch,roll)
    // Keep the safe fraction of a final contact step. Otherwise a 3 cm
    // unspent gap can repeatedly admit and then cancel the same push.
    let used=1
    if(hit){
      blocked=hit
      let hi=1
      used=0
      const path=delta(fit.p,foot)
      for(let j=0;j<7;j++){
        const k=(hi+used)*.5,part=vadd(foot,path,k)
        const facing=wave(v.yaw+spin*dt*k)
        const slope=v.pitch+k*(fit.pitch-v.pitch),bank=v.roll+k*(roll-v.roll)
        if(test(part,facing,slope,bank))hi=k
        else used=k
      }
      used=Math.max(0,used-.00055/Math.max(.00055,extent*dt))
      if(!used)break
    }
    const d=progress*dt*used
    if(road&&typeof road!=='string'){
      rollCorners(s,v,d,spin*dt*used)
      v.springs=road.springs
    }
    // A glancing hit can spend most of its energy spinning the empty
    // cart. Count the caster arc even when the axle barely translates.
    v.odometer+=(s.cart?Math.hypot(distance,spin*s.wheelbase):distance)*dt*used
    v.wheelTravel+=d
    v.frontTravel+=d/Math.cos(v.steer)
    if(s.pedals&&d<0)v.crank=(v.crank??0)-d/(s.wheelRadius*s.pedals.ratio)
    foot=vadd(foot,delta(fit.p,foot),used)
    v.yaw=wave(v.yaw+spin*dt*used)
    v.pitch+=(fit.pitch-v.pitch)*used;v.roll+=(roll-v.roll)*used
    if(fit.axles)v.axles=fit.axles;else delete v.axles
    if(hit)break
  }
  const o=p.object(e.id)
  p.watchChassis(e.id)
  o.setNextKinematicTranslation(xyz(vehicleBody(foot,s,v.yaw,v.pitch,v.roll)))
  o.setNextKinematicRotation(rot(vehicleQ(v.yaw,v.pitch,v.roll)))
  const limit=Math.max(s.maxSpeed,2.55)
  v.speed=blocked?0:clamp(dot(terminal,forward(v.yaw)),-limit,limit)
  skid.x=terminal[0];skid.z=terminal[2];skid.spin=angular.end
  const settled=!travel.end&&!lateral.end&&!angular.end&&v.axles?.air!==3
  return {blocked,velocity:linear,stop:!!blocked||settled}
}

/** A second bump can occur while the other vehicle is already tumbling
 * or lying on its side. Preserve its previous three-axis momentum.
 * A world-space contact impulse here replaces a second roll trigger. */
export function strikeLoose(p:Physics,v:Vehicle,request:Crash,steer:number){
  const {a,b,occupied,incoming}=request
  const source=p.object(a.id),receiver=p.object(b.id)
  // A segmented saloon's first collider ends at the bonnet. The boot
  // may be the only part in contact when reversing into a loose frame.
  // Resolve the closest pair once so adjacent strips do not double-hit.
  const centre=source.isKinematic()?source.nextTranslation():source.translation()
  const facing=source.isKinematic()?source.nextRotation():source.rotation()
  let hit
  for(let i=0,n=source.numColliders();i<n;i++){
    const face=source.collider(i)
    if(face.isSensor()||!face.isEnabled())continue
    for(let j=0,m=receiver.numColliders();j<m;j++){
      const part=receiver.collider(j)
      if(part.isSensor()||!part.isEnabled())continue
      const pair=face.shape.contactShape(centre,facing,part.shape,part.translation(),part.rotation(),.23)
      if(pair&&(!hit||pair.distance<hit.distance))hit=pair
    }
  }
  if(!hit)return
  const own=chassisMass(a,occupied),limit=Math.max(2.55,a.ride!.maxSpeed)
  return looseImpulse(p,b,steer,vec(hit.normal1),vec(hit.point2),incoming,v.yaw,own,occupied,
    post=>{if(occupied)v.speed=clamp(dot(post,forward(v.yaw)),-limit,limit)})
}

export function looseImpulse(p:Physics,b:Entity,steer:number,n:Vec,at:Vec,incoming:Vec,yaw:number,
  own:number,occupied:boolean,respond:(post:Vec)=>void){
  const receiver=p.object(b.id),r=delta(at,vec(receiver.worldCom()))
  const closing=dot(n,delta(incoming,vec(receiver.velocityAtPoint(xyz(at)))))
  if(closing<=.01)return
  const drive=forward(yaw),along=dot(drive,n)
  const lever:Vec=[r[1]*n[2]-r[2]*n[1],r[2]*n[0]-r[0]*n[2],r[0]*n[1]-r[1]*n[0]]
  const [x,y,z]=lever
  if(!receiver.isDynamic())p.balance(b,'loose',steer)
  const q=receiver.effectiveWorldInvInertia()
  const ang=dot(lever,[q.m11*x+q.m12*y+q.m13*z,q.m21*x+q.m22*y+q.m23*z,q.m31*x+q.m32*y+q.m33*z])
  const mass=receiver.mass()
  const impulse=1.028*closing/(1/mass+(occupied?along*along:1)/own+Math.max(0,ang))
  receiver.applyImpulseAtPoint(xyz(mul(n,impulse)),xyz(at),true)
  respond(vadd(incoming,n,-impulse/own))
  return {at,normal:n,impulse,speed:norm(vec(receiver.linvel())),spin:receiver.angvel().y,sourceMass:own,mass}
}
