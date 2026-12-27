// SPDX-License-Identifier: MIT
import {residentPoint,stature} from './stature'
import {offset} from './impact'
import type {Vec} from '../../content/schema'
import {clamp,dist,forward,vadd} from '../../kernel/math'
import {DT,G,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import type {Emit,Person,PlayerSlot,SoftMatch} from './state'

// Distance to the supporting surface is independent of the stride solver.
// The same parabola raises the capsule, optical target and rig. An incoming
// round is still free to hit the player at any point during this movement.
export const push=7,flight=36,land=11,rest=4*HZ
export function lift(m:Person,t:number){
  if(!m.jump)return 0
  const u=t-m.jump.at-push
  return u<=0||u>=flight?0:.5*G*u*(flight-u)*DT*DT
}
export function feet(m:Person,t:number):Vec{
  const h=lift(m,t)
  return m.impact?vadd(m.p,offset(m.impact,t)):h?[m.p[0],m.p[1]+h,m.p[2]]:m.p
}
export function boundPose(m:Person,t:number){
  if(!m.jump)return
  const u=t-m.jump.at-push
  if(u>=flight+land)return
  const squat=u<=0?Math.sin(Math.PI*clamp(1+u/push)):Math.sin(Math.PI*clamp((u-flight)/land))
  return {tuck:Math.sin(Math.PI*clamp(u/flight)),squat,lead:m.jump.lead,height:lift(m,t)}
}

function behindLowBall(w:World,b:SoftMatch,slot:PlayerSlot,m:Person){
  const p=w.physics,t=w.state.tick
  for(const id in b.shots){
    const shot=b.shots[id]
    if(shot.by===slot.id||t-shot.at<10||b.slots.find(s=>s.id===shot.by)?.team===slot.team||p.stored.has(id))continue
    const a=p.p(id),x=a[0]-m.p[0],z=a[2]-m.p[2],d=x*x+z*z
    if(d<.46||d>38||a[1]-m.p[1]>1.3)continue
    const eye=forward(m.yaw+(m.headYaw??0)),range=Math.sqrt(d)
    if(x*eye[0]+z*eye[2]<.3*range)continue
    const u=p.velocity(id)
    // Require the round itself to close faster than a runner. Sprinting
    // over a slow or stationary pellet must not count as an attack.
    if(x*u[0]+z*u[2]>=-3.8*range)continue
    const vx=u[0]-m.v[0],vz=u[2]-m.v[2]
    const dt=-(x*vx+z*vz)/(vx*vx+vz*vz||1)
    if(dt<.16||dt>.39||Math.hypot(x+dt*vx,z+dt*vz)>.29)continue
    const y=a[1]-m.p[1]+u[1]*dt-G*dt*dt*.5
    if(y>.163||y<-.29)continue
    if(p.cast(residentPoint(w,slot.id,m.p,1.5),a,.018,[slot.id,id]))continue
    return id
  }
}

/** React only to an incoming low round. Uphill travel is continuous
 * grounded movement, even when the next stride gains several centimetres. */
export function anticipateBound(w:World,b:SoftMatch,s:PlayerSlot,i:number,emit:Emit){
  const m=w.state.social!.people[s.id],t=w.state.tick
  if(m.jump&&t-m.jump.at>=rest)delete m.jump
  if(m.jump||(t+i*2)%7||t<s.readyAt||s.reload!==undefined||t<s.invulnerable||
    (m.crouch??0)>.2||s.fire!==undefined&&t-s.fire<33||s.blocked||m.retreat)return
  const ball=behindLowBall(w,b,s,m)
  if(!ball)return
  const p=w.physics,ignore=[s.id]
  const at=m.p,next=vadd(at,m.v,(flight+push)/HZ)
  const ground=p.support(next,.29,.3,ignore)
  if(!ground||Math.abs(ground.y-at[1])>.235)return
  next[1]=ground.y
  const rise=.5*G*(flight*DT*.5)**2
  // The middle of a jump is above a diagonal head cast. Carry a full
  // standing capsule at peak height even if the runner brakes or bounds
  // in place. The ordinary low sweep still covers the grounded approach.
  const high=Math.max(at[1],ground.y)+rise,h=stature(w,s.id,m)
  if(dist(next,at)>1.82||p.standBlocker(next,ignore,.088,0,h)||
    !p.clearStandingSegment([at[0],high,at[2]],[next[0],high,next[2]],ignore,h)||
    p.cast(vadd(at,[0,.67,0]),vadd(next,[0,.72,0]),.248,ignore))return
  const lead=(m.stride??0)<.5?1:-1
  const cause=emit('resident.jumped',s.id,ball,
    {reason:'low-round',at:[...at],lead},b.shots[ball].cause)
  m.jump={at:t,cause:cause.id,lead}
  // The action uses both arms for balance until the feet recover.
  s.next=Math.max(s.next,t+push+flight+land)
}
