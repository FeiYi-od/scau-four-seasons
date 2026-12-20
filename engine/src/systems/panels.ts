// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import type {World} from '../kernel/world'
import type {Physics} from '../kernel/physics'
import {delta,dot,forward,inBox,norm,vadd} from '../kernel/math'

type Motion=NonNullable<Entity['slide']>
export const panelHandHeight=1.18,panelReach=1.92
function yawPoint([x,y,z]:Vec,yaw:number):Vec{
  const c=Math.cos(yaw),s=Math.sin(yaw)
  return [x*c+z*s,y,-x*s+z*c]
}

/** The hinge is a local point on a vertical axis. The same pose drives
 * collision, rendering and save validation; the body origin stays centred. */
export function panelPose(e:Entity,fraction:number){
  const motion=e.slide!,yaw=e.yaw??0
  if('travel'in motion)return {p:vadd(e.p,motion.travel,fraction),yaw}
  const {pivot,angle}=motion.hinge,heading=yaw+fraction*angle
  return {p:vadd(e.p,delta(yawPoint(pivot,yaw),yawPoint(pivot,heading))),yaw:heading}
}

/** Upper bound on the path length of any corner over a full opening. */
export function panelPath(motion:Motion,size:Vec){
  if('travel'in motion)return norm(motion.travel)
  const {pivot:[x,,z],angle}=motion.hinge
  return Math.abs(angle)*Math.hypot(Math.abs(x)+size[0]/2,Math.abs(z)+size[2]/2)
}

export function panelSamples(motion:Motion,size:Vec,portion=1){
  // Subdivide by corner displacement, not centre displacement. A middle
  // pivot can spin a panel without moving its centre at all. The compiler
  // bounds tip speed and minimum thickness, keeping this loop bounded.
  const advance=panelPath(motion,size)*Math.abs(portion)
  return Math.max(1,Math.ceil(advance/Math.min(.012,size[0]*.4,size[2]*.4)))
}

export function panelBlocker(physics:Physics,e:Entity,from:number,to:number){
  if(e.body?.shape!=='box')return null
  const {size}=e.body,n=panelSamples(e.slide!,size,to-from)
  const ignore=[e.id]
  for(let i=1;i<=n;i++){
    const {p,yaw}=panelPose(e,from+(to-from)*i/n)
    if(physics.personAtPanel(p,size,yaw))return 'player'
    const hit=physics.box(p,size,ignore,yaw,false,-.0004)
    if(hit)return hit
  }
  return null
}

// Use the actual door for visibility and reach, and the authored opening
// for aim. An occupant can be taken through an open door, never through a
// closed one. Looking up/down distinguishes leaves on top of one another.
export function panelAim(w:World,e:Entity){
  const motion=e.slide,actor=w.actor
  if(!motion?.manual||actor.riding||actor.transition||actor.seated)return
  const sensor=w.defs.get(motion.gate)!,eye=w.eye
  if(!inBox(eye,sensor.p,sensor.zone!.size))return
  const point=w.position(e.id),hand=vadd(actor.p,[0,panelHandHeight,0])
  const reach=norm(delta(point,hand))
  if(reach>panelReach)return
  const direction=forward(actor.yaw,actor.pitch)
  const score=(p:Vec)=>{
    const d=delta(p,eye)
    return dot(direction,d)/Math.max(.01,norm(d))
  }
  const opening=score(e.p),leaf=score(point)
  const align=Math.max(opening,leaf-.022)
  if(align<.84)return
  if(w.physics.cast(hand,point,.015,['player',e.id,actor.held??'']))return
  return align-reach*.006
}

/** An optional storage aperture guides the wrist, never the rigid body.
 * Keep a carried prop in front of the panel until its measured extents
 * line up with the opening. A shelf, another prop or a closing leaf can
 * oppose the same damped grip used everywhere else. */
export function shelfGrip(w:World,item:Entity){
  const a=w.actor
  if(a.held!==item.id||a.charge||!item.body)return
  const eye=w.eye,aim=forward(a.yaw,a.pitch)
  for(const e of w.doors){
    const pocket=e.slide!.pocket
    if(!pocket||w.state.gates[e.id].fraction<.995||e.body?.shape!=='box')continue
    const slot=w.defs.get(pocket)!,size=slot.zone!.size
    const dr=delta(slot.p,e.p),depth=Math.hypot(dr[0],dr[2])
    const axis:Vec=[dr[0]/depth,0,dr[2]/depth],side:Vec=[axis[2],0,-axis[0]]
    const from=delta(eye,e.p),normal=dot(aim,axis),back=-dot(from,axis)
    if(normal<.2||back<.18||back>1.12||Math.abs(dot(from,side))>.48)continue
    const aimPoint=vadd(from,aim,back/normal)
    if(Math.abs(aimPoint[1])>e.body.size[1]/2||Math.abs(dot(aimPoint,side))>e.body.size[0]/2)continue
    if(w.physics.cast(eye,vadd(e.p,aimPoint),.008,['player',item.id]))continue
    const extent=w.physics.extent(item)
    if(extent.some((v,i)=>v+.017>size[i]/2))continue
    const width=Math.abs(side[0])*extent[0]+Math.abs(side[2])*extent[2]
    const deep=Math.abs(axis[0])*extent[0]+Math.abs(axis[2])*extent[2]
    if(width>e.body.size[0]/2-.04||extent[1]>e.body.size[1]/2-.026)continue
    const margin=delta(w.position(item.id),slot.p)
    const ready=Math.abs(dot(margin,side))+width<e.body.size[0]/2-.038&&Math.abs(margin[1])+extent[1]<size[1]/2-.014
    const travel=Math.min(depth,.674-back,ready?depth:-deep-.09)
    const target=vadd(e.p,axis,travel)
    target[1]=Math.max(slot.p[1]-size[1]/2+extent[1]+.046,Math.min(slot.p[1],a.p[1]+.56))
    if(target[1]<a.p[1]+.36||target[1]>a.p[1]+1.65||Math.hypot(target[0]-a.p[0],target[2]-a.p[2])>.85)continue
    return {target,slot,inside:extent.every((r,i)=>Math.abs(margin[i])+r<=size[i]/2+.004)}
  }
}
