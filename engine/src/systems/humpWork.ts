// SPDX-License-Identifier: MIT
// Mechanical work along accepted wheel tracks. Heights are measured above
// the local road, whose longitudinal grade is already in the drive model.
import type {Entity,Vec} from '../content/schema'
import {humpBase,humpHeight,nearHump,type SpeedHump} from '../content/speedHumps'
import {clamp,forward,right,vadd} from '../kernel/math'
import {chassisMass,personMass} from '../kernel/physics'
import {G,type Corners,type Vehicle} from '../kernel/protocol'
import {cornerSteer,hubX} from './cabin'
import {forkPoint,toVehicle} from './riding'

type Spec=NonNullable<Entity['ride']>
type Pose=Pick<Vehicle,'yaw'|'pitch'|'roll'|'steer'|'axles'|'springs'>
type Contact={heights:Corners;loose:number;axles?:Vehicle['axles']}
const zeta=.45
const release=Math.exp(-zeta*Math.PI/(2*Math.sqrt(1-zeta*zeta)))

// Fraction of a road input felt at the body, independent of the true
// tyre contact height. A long, heavy chassis isolates short wavelengths
// most strongly. These reference dimensions tune the ride, not the map.
export function humpResponse(e:Entity,h:SpeedHump,payload=0,occupied=true){
  const s=e.ride!,mass=chassisMass(e,occupied)+payload
  const radius=((s.frontRadius??s.wheelRadius)+s.wheelRadius)*.5
  const inertia=mass*(s.wheelbase/3)*(radius/.31)
  const body=1/(1+inertia/2100)
  return h.kind==='small'?body/(1+inertia/85*(.18/h.halfLength)):body
}

// Instability is accumulated only over upward, load-bearing hub travel.
// Two duplicated slots describe one tyre. A tyre leaving or landing
// halfway up a hump must not contribute the entire height at once.
export function riderRise(a:Contact,b:Contact){
  let rise=0
  for(const i of [0,2])if(!((a.loose|b.loose)&(1<<i)))
    rise+=Math.max(0,b.heights[i]-a.heights[i])
  return rise
}

/** Dimensionless demand on the rider's ability to rebalance. Scale the
 * rise by the combined centre-of-mass lever and by excess specific kinetic
 * energy. Use the signed roadway grade, not the tyre's climb up the paint.
 * The recovery time and reserve are game parameters, not accident odds. */
export function riderImpulse(e:Entity,rise:number,speed:number,grade:number,steer:number,lean:number,wet:number){
  const s=e.ride!
  if(!rise||s.cabin||s.cart||e.body?.shape!=='box'||Math.abs(speed)<=4)return 0
  const mass=chassisMass(e,true),rider=personMass/mass
  const height=s.offset[1]*(1-rider)+(s.seat[1]+.28)*rider
  const leverage=clamp(height/s.wheelbase,.45,1.3)
  const energy=(speed*speed-16)/(2*G)
  const slope=clamp(1-10*grade*Math.sign(speed),.5,1.8)
  const turning=clamp(Math.abs(lean)*3+Math.abs(steer)*2)
  return rise*energy*leverage*slope*(1+turning+.35*wet)/.17
}

// A tyre rolls up the tangent before the hub reaches the rise. Evaluate
// the upper envelope of the tyre circle and the authored cross-section.
// Points farther than reach from the hub cannot lift even a small wheel.
function lift(h:SpeedHump,q:Vec,yaw:number,r:number){
  const run=forward(yaw),a=Math.min(r,h.height)
  const reach=Math.sqrt(a*(2*r-a))
  let high=0
  for(let k=-8;k<=8;k++){
    const d=k*reach/8
    const y=humpHeight(h,q[0]+d*run[0],q[2]+d*run[2])
    if(y>high)high=Math.max(high,y-(r-Math.sqrt(Math.max(0,r*r-d*d))))
  }
  return high
}

/** Same hub, steering trail and corner ordering as rollAxles and roadFit.
 * Keep axle load split across two slots even for a single front tyre. */
export function humpContact(humps:readonly SpeedHump[],s:Spec,foot:Vec,v:Pose):Contact{
  const heights:Corners=[0,0,0,0]
  let loose=0
  const bike=!s.cabin&&!s.cart
  for(let i=0;i<4;i++){
    const front=i<2,bit=1<<i
    if((v.axles?.air??0)&(front?1:2)||v.axles?.falling?.[i]){
      loose|=bit
      continue
    }
    if(i%2&&(bike||front&&s.cabin?.trike)){
      heights[i]=heights[i-1]
      if(loose&(bit>>1))loose|=bit
      continue
    }
    const r=front?s.frontRadius??s.wheelRadius:s.wheelRadius
    const hub=(front?s.frontHub:s.rearHub)??[0,r,(front?-1:1)*s.wheelbase/2]
    const turn=bike?front?v.steer:0:cornerSteer(s,v.steer,i)
    let local:Vec
    if(bike)local=turn?forkPoint(s,hub,turn):hub
    else{
      local=[hubX(s,i),r+(v.springs?.[i]??0),hub[2]]
      if(s.cart&&front){
        local[0]+=Math.sin(turn)*s.cart.trail
        local[2]+=(Math.cos(turn)-1)*s.cart.trail
      }
    }
    const trike=s.cabin?.trike
    const offset=bike?s.tyres?.[i/2]?.offsetX:
      front&&trike?trike.front.offsetX:((trike?trike.rear[i-2]:s.cabin?.tyres?.[i])?.outset??0)*(i%2?1:-1)
    if(offset)local=vadd(local,right(turn),offset)
    const q=vadd(foot,toVehicle(local,v.yaw,v.pitch,v.roll))
    // Adjacent gate strips can be under different axles on the same tick.
    const h=nearHump(humps,q[0],q[2],r)
    if(!h)continue
    const y=lift(h,q,v.yaw+turn,r)
    // Exclude a different deck crossing the same XZ, and wheels lifted
    // clear by the rest of the chassis when suspension travel runs out.
    if(Math.abs(q[1]-r-humpBase(h,q[0],q[2])-y)>.048)loose|=bit
    else heights[i]=y
  }
  return {heights,loose,axles:v.axles}
}

/** Remove the bump's contribution to chassis pitch before calling the
 * ordinary gradient controller. Wheel work accounts for it separately. */
export function roadPitch(s:Spec,pitch:number,contact:Contact){
  const [fl,fr,rl,rr]=contact.heights
  const dh=(fl+fr-rl-rr)*.5
  return dh?Math.asin(clamp(Math.sin(pitch)-dh/s.wheelbase,-1,1)):pitch
}

/** The tyre sweep reports the speed of the *hub* up the ramp. Only
 * part of that impulse reaches the frame. Approximate the rebound by
 * a quarter-cycle of damped free oscillation on transfer, once per
 * axle. Continue with ordinary ballistic motion afterwards. */
export function humpRebound(before:Contact,after:Contact){
  const a=after.axles
  if(!a?.air)return a
  const leaving=a.air&~(before.axles?.air??0)
  const [fl,fr,rl,rr]=before.heights
  const front=leaving&1&&fl+fr&&a.front>0?a.front*release:a.front
  const rear=leaving&2&&rl+rr&&a.rear>0?a.rear*release:a.rear
  return front===a.front&&rear===a.rear?a:{...a,front,rear}
}

// A short compression also excites the tyre/wheel mode above the sprung
// body's 2–4 Hz band. Express the equivalent damper per unit carried mass
// in s^-1. Limit the peak tyre load, including at the steep rubber edges.
// These are game calibration values, not measured vehicle parameters.
const compression=2*.85*2*Math.PI*14
type Crossing={response:number;height:number;drive:number}

/** In J/kg, gravity exchanges g dh with rolling kinetic energy. A
 * viscous suspension dissipates c/m * (dh/dt)^2 dt. Use an estimated
 * damping ratio 0.45 and natural frequencies of 2.0 / 3.0 / 4.0 Hz
 * (cabin, cycle, unsprung caster). No force while a wheel is airborne. */
export function humpSpeed(s:Spec,before:Contact,after:Contact,speed:number,dt:number,crossing?:Crossing){
  if(!speed||dt<=0)return speed
  const damping=2*zeta*2*Math.PI*(s.cabin?2:s.cart?4:3)
  const front=clamp(((s.rearHub?.[2]??s.wheelbase*.5)-s.offset[2])/s.wheelbase)
  let work=0,loaded=0
  const u=clamp((Math.abs(speed)-1)/2)
  const coupling=(crossing?.response??0)*u*u*(3-2*u)
  for(let i=0;i<4;i++){
    const bit=1<<i
    if(before.loose&bit)continue
    const share=(i<2?front:1-front)*.5
    if(after.loose&bit){
      // Pay for positive vertical speed at takeoff exactly once. Gravity
      // acts on that velocity in flight and touchdown is inelastic.
      const air=after.axles
      if(air&&before.heights[i]>0&&(air.air&(i<2?1:2))){
        // Use the last *supported* velocity. On full release rollAxles
        // has already damped pitch and integrated one gravity step.
        const launch=before.axles??air
        const vy=Math.max(0,i<2?launch.front:launch.rear)
        work+=share*.5*vy*vy
      }
      continue
    }
    const dh=after.heights[i]-before.heights[i]
    work+=share*(G*dh+damping*dh*dh/dt)
    if(crossing&&coupling){
      const rise=Math.max(0,dh)/dt
      if(rise)work+=share*coupling*dh*Math.min(8*G,compression*rise)
      // Unload the drive as the tyres take the impact. A complete axle
      // can interrupt thrust, a lone tread or a tapered edge only partly.
      loaded+=share*clamp(2*Math.max(before.heights[i],after.heights[i])/crossing.height)
    }
  }
  if(crossing&&loaded&&crossing.drive){
    // Withhold at most the extra drive above free roll this substep. No
    // artificial braking, speed target or impulse on the flat approaches.
    const loss=Math.min(Math.abs(speed),crossing.drive*clamp(2*loaded)*clamp(2*coupling))
    work+=loss*(Math.abs(speed)-.5*loss)
  }
  if(!work)return speed
  const energy=speed*speed-2*work
  // Preserve a rolling cart's existing coast allowance. A downhill
  // return must stay inside the speed range of a valid saved machine.
  const limit=Math.max(Math.abs(speed),s.maxSpeed,2.55)
  return energy>0?Math.sign(speed)*Math.min(limit,Math.sqrt(energy)):0
}
