// SPDX-License-Identifier: MIT
// The simulation, replay and observers always see the latest fixed tick.
// Only rendering blends the final pair. No extrapolation through contacts.
import type {World} from '../kernel/world'
import type {Actor,TravelState,Vehicle} from '../kernel/protocol'
import type {Quat,Vec} from '../content/schema'
import {clamp,dist,wave} from '../kernel/math'
import type {Facing} from '../systems/facing'

const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const angle=(a:number,b:number,t:number)=>wave(a+wave(b-a)*t)
const lerp=(a:Vec,b:Vec,t:number):Vec=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const phase=(p:number,q:number,t:number)=>(p+((q-p+1.5)%1-.5)*t+1)%1

function copyActor(a:Actor):Actor{
  const facing=a.facing?{...a.facing}:undefined
  if(facing?.course)facing.course={...facing.course}
  if(facing?.pivot)facing.pivot={...facing.pivot}
  return {...a,seated:a.seated?{...a.seated}:null,...a.righting&&{righting:{...a.righting}},tether:a.tether?{...a.tether,
    ...(a.tether.other?{other:{...a.tether.other}}:{}),...(a.tether.next?{next:{...a.tether.next}}:{})}:undefined,stance:a.stance?{...a.stance}:undefined,p:[...a.p],v:[...a.v],facing,transition:a.transition?{...a.transition}:null}
}
function body(old:Actor,now:Actor,t:number){
  const a={...now,p:lerp(old.p,now.p,t),yaw:angle(old.yaw,now.yaw,t),pitch:mix(old.pitch,now.pitch,t)}
  if(old.seated&&now.seated)a.seated={...now.seated,yaw:angle(old.seated.yaw,now.seated.yaw,t)}
  if(now.stance)a.stance={...now.stance,phase:mix(old.stance?.phase??0,now.stance.phase,t)}
  if(old.facing&&now.facing){
    const x=old.facing,y=now.facing
    a.facing={...y,yaw:angle(x.yaw,y.yaw,t),rate:mix(x.rate,y.rate,t)}
    if(x.course&&y.course)a.facing.course={...y.course,look:mix(x.course.look,y.course.look,t)}
    if(y.pivot&&x.pivot&&x.steps===y.steps)
      a.facing.pivot={...y.pivot,index:mix(x.pivot.index,y.pivot.index,t)}
  }
  if(old.tether&&now.tether){
    const prev=old.tether,other=prev.other??prev.next
    const blend=(n:NonNullable<Actor['tether']>)=>{
      // Both tips can leave in the same tick. Match the physical wrist,
      // including when the surviving cable is promoted to primary.
      const p=prev.hand===n.hand?prev:other
      if(!p||n.start!==p.start||n.hand!==p.hand||n.host!==p.host)return n
      return {...n,length:mix(p.length,n.length,t),tension:mix(p.tension,n.tension,t)}
    }
    a.tether={...blend(now.tether),...(now.tether.other?{other:blend(now.tether.other)}:{})}
  }
  if(now.stride!==undefined)a.stride=phase(old.stride??.22,now.stride,t)
  if(old.righting&&now.righting)a.righting={...now.righting,index:mix(old.righting.index,now.righting.index,t)}
  if(old.transition&&now.transition)a.transition={...now.transition,index:mix(old.transition.index,now.transition.index,t)}
  if(old.water&&now.water&&old.water.id===now.water.id)
    a.water={...now.water,depth:mix(old.water.depth,now.water.depth,t)}
  return a
}
function ride(x:Vehicle,y:Vehicle,t:number):Vehicle{
  return {...y,yaw:angle(x.yaw,y.yaw,t),pitch:mix(x.pitch,y.pitch,t),roll:mix(x.roll,y.roll,t),
    steer:mix(x.steer,y.steer,t),speed:mix(x.speed,y.speed,t),support:mix(x.support,y.support,t),
    ...y.crank!==undefined&&{crank:mix(x.crank??0,y.crank,t)},
    frontTravel:mix(x.frontTravel,y.frontTravel,t),wheelTravel:mix(x.wheelTravel,y.wheelTravel,t)}
}

type Previous={p:Vec;q:Quat;vehicle?:Vehicle}
export class Presentation{
  private tick=-1
  private epoch=-1
  private prior?:Actor
  // The shuttle and opponent are authored by the rally solver, so neither
  // appears in the rigid body bindings. Snapshot only the moving vectors.
  private rally?:TravelState['badminton']
  private phase?:NonNullable<TravelState['badminton']>['phase']
  private cork:Vec=[0,0,0]
  private receiver:Vec=[0,0,0]
  private running:Vec=[0,0,0]
  private basis?:Facing
  private contact?:number
  private bodies=new Map<string,Previous>()
  private fraction=1
  constructor(private w:World){}

  /** Called once, immediately before the last substep of a display frame.
   * Capture neither static geometry nor an entire serialised game save. */
  remember(ids:Iterable<string>){
    const w=this.w,p=w.physics
    this.tick=w.state.tick;this.epoch=w.events.epoch
    this.basis=w.actor.facing
    this.contact=w.state.melee?.stop
    this.prior=copyActor(w.actor)
    const b=this.rally=w.state.badminton
    this.phase=b?.phase
    if(b)for(let i=0;i<3;i++){
      this.cork[i]=b.shuttle.p[i]
      this.receiver[i]=b.opponent.p[i]
      this.running[i]=b.opponent.v[i]
    }
    this.bodies.clear()
    for(const id of ids){
      const v=w.state.vehicles[id]
      // A driver can be an NPC. Sample the chassis in the same time frame as
      // the seat and camera, including when viewed from the pavement.
      if(v&&!v.service&&id!==w.actor.seated?.host&&id!==w.actor.riding&&id!==w.actor.transition?.host&&id!==w.actor.righting?.id&&v.fall?.phase!=='loose'&&!v.coast)continue
      if(!v&&(w.state.gates[id]?.dir===0||p.object(id).isSleeping()))continue
      this.bodies.set(id,{p:p.p(id),q:p.q(id),vehicle:v?{...v}:undefined})
    }
  }
  at(fraction=1):TravelState{
    const w=this.w,s=w.state,a=s.actor,prev=this.prior
    this.fraction=1
    if(!prev||fraction>=1||!Number.isFinite(fraction)||this.tick+1!==s.tick||this.epoch!==w.events.epoch||
      // Resolve the first contact at the exact tick before blending out.
      (s.melee?.stop!==undefined&&s.melee.stop!==this.contact)||
      this.basis!==a.facing||a.transition?.kind!==prev.transition?.kind||a.transition?.host!==prev.transition?.host||
      a.riding!==prev.riding||a.seated?.slot!==prev.seated?.slot||dist(a.p,prev.p)>.65)return s
    const t=this.fraction=clamp(fraction)
    let vehicles=s.vehicles
    for(const [id,b] of this.bodies)if(b.vehicle){
      if(vehicles===s.vehicles)vehicles={...s.vehicles}
      vehicles[id]=ride(b.vehicle,vehicles[id],t)
    }
    const shown={...s,vehicles,actor:body(prev,a,t),tick:this.tick+t}
    const b=s.badminton
    // Same display time for the racket, receiver, cork, trail and lens.
    // Preserve exact contacts on faults. Never draw the reset from a
    // landing point to a server, or across a replacement match.
    if(b&&this.rally===b&&b.phase===this.phase&&(b.phase==='flight'||b.phase==='serve'||b.phase==='point')){
      shown.badminton={...b,
        shuttle:b.phase==='point'?b.shuttle:{...b.shuttle,p:lerp(this.cork,b.shuttle.p,t)},
        opponent:{...b.opponent,p:lerp(this.receiver,b.opponent.p,t),v:lerp(this.running,b.opponent.v,t)}}
    }
    return shown
  }
  position(id:string,current:Vec):Vec{
    const b=this.fraction<1?this.bodies.get(id):undefined
    return b&&dist(b.p,current)<.96?lerp(b.p,current,this.fraction):current
  }
  rotation(id:string,current:Quat):Quat{
    const prev=this.fraction<1?this.bodies.get(id)?.q:undefined
    if(!prev)return current
    // Equivalent quaternions q and -q represent the same orientation.
    const dot=prev[0]*current[0]+prev[1]*current[1]+prev[2]*current[2]+prev[3]*current[3]
    const t=this.fraction,b=dot<0?-t:t,a=1-t
    const x=a*prev[0]+b*current[0],y=a*prev[1]+b*current[1],z=a*prev[2]+b*current[2],w=a*prev[3]+b*current[3]
    const scale=1/Math.hypot(x,y,z,w)
    return [x*scale,y*scale,z*scale,w*scale]
  }
}
