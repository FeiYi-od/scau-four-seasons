// SPDX-License-Identifier: MIT
import type {Entity,Quat,Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import {DT,type Actor} from '../kernel/protocol'
import {clamp,delta,dot,euler,forward,norm,right,vadd,yawQ} from '../kernel/math'
import {composeQ,rotateBy,type HandPose} from './handPose'
import {crouchDepth} from './stance'
import type {Side} from './hands'

/** Anticipate a real surface crossing the reach of the hands. Query the
 * fully extended pose even when folded. Sampling the already retracted
 * prop would tell the wrists to extend again on every other tick. */
export function shelter(p:Physics,e:Entity,a:Actor,free:HandPose,step:Vec){
  const b=e.body!,d=a.device!
  if(b.shape!=='box'||d.kind!=='blaster')return
  const hand=d.offhand?.id===e.id?d.offhand:d
  const [width,height,length]=b.size
  const tip=vadd(free.p,rotateBy([0,0,-length*.5],free.q))
  const chest:Vec=[a.p[0],free.p[1],a.p[2]]
  const path=delta(tip,chest),reach=norm(path)
  if(reach<.05)return
  const axis:Vec=[path[0]/reach,path[1]/reach,path[2]/reach]
  const lead=clamp(dot(axis,step)/DT*.094,0,.56)
  const radius=clamp(Math.hypot(width,height)*.5+.018,.095,.22)
  const end=vadd(tip,axis,.065+lead)
  const hit=p.castGrip(chest,end,radius)
  // Leave a hand's breadth on approach. A sideways pass should not
  // throw the pad back into the chest when the post brushes one corner.
  const depth=hit?hit.distance+radius:Infinity
  const goal=clamp((reach+.18+lead-depth)/Math.max(.35,reach-.3))
  const old=hand.brace??0
  const next=clamp(goal,old-DT*4.8,old+DT*10)
  if(next>1e-6)hand.brace=next
  else delete hand.brace
}

/** Low carry in the actor's frame. Fold both wrists as one rigid grip.
 * No camera offset, collision mask change or position warp. */
export function folded(free:HandPose,e:Entity,a:Actor,side:Side,yaw:number):HandPose{
  const d=a.device!,h=d.offhand?.id===e.id?d.offhand:d
  const amount=h.brace??0
  if(!amount)return free
  const long=e.grip?.handling?.stance==='long',sign=side==='right'?1:-1
  const low=crouchDepth(a)
  const x=(d.offhand?.135:long?.077:.096)*sign
  const centre=vadd(vadd(a.p,forward(yaw),long?.119:.143),right(yaw),x)
  centre[1]+=(long?1.075:1.03)-.46*low
  const q=composeQ(yawQ(yaw),euler([long?-1.539:-1.46,0,-sign*.041]))
  const k=free.q.reduce((r,v,i)=>r+v*q[i],0)<0?-1:1
  const turn=free.q.map((v,i)=>v+(k*q[i]-v)*amount) as Quat
  const scale=1/Math.hypot(...turn)
  return {p:vadd(free.p,delta(centre,free.p),amount),q:turn.map(v=>v*scale) as Quat}
}
