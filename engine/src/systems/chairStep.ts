// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import type {Transition} from '../kernel/protocol'
import {clamp,delta,dist,dot,forward,plane,right,vadd} from '../kernel/math'

type Room=Pick<Physics,'cast'|'support'>&Partial<Pick<Physics,'contactBox'>>
type Step=Pick<Transition,'via'|'dock'|'yaw'|'host'|'passenger'>
const smooth=(u:number)=>{const t=clamp(u);return t*t*(3-2*t)}
const interpolate=(a:number,b:number,t:number)=>a+(b-a)*t
export const sideTicks=132

/** Only a single, centred, chair-sized seat admits a step around the back.
 * Long benches, displaced slots and unusual heights keep their normal path. */
export function sideChair(p:Room,host:string,dock:Vec){
  const box=p.contactBox?.(host)
  if(!box||plane(box.p,dock)>.035)return
  const [width,h,depth]=box.half,height=box.p[1]+h-dock[1]
  const perch=height>.57&&height<=.79&&depth<.232&&width<.249
  if(width<.158||width>.281||depth<.145||depth>.269||height<.37||height>.505&&!perch)return
  return {width,depth,height}
}

type Post={x:number;z:number}
type Brace={y:number;z:number}
type KneeSpace={post?:Post;brace?:Brace}
export type Desk=KneeSpace&{height:number;reach:number}

/** A corner leg can sit directly in the arc from the outside shoe to
 * the knee bay. Read a fixed member in the lower opening, never a wall. */
function cornerPost(p:Room,host:string,dock:Vec,yaw:number){
  const f=forward(yaw),r=right(yaw)
  const start=vadd(vadd(dock,f,.335),[0,.246,0])
  for(const s of [-1,1]){
    const hit=p.cast(start,vadd(start,r,s*.355),.108,['player',host],true)
    const box=hit&&p.contactBox?.(hit.id)
    if(!box||box.half[0]>.088||box.half[2]>.088||box.half[1]<.13)continue
    const d=delta(box.p,dock),x=dot(d,r),z=-dot(d,f)
    if(Math.abs(x)<.148||Math.abs(x)>.354||z>-.23||z<-.446)continue
    return {x,z}
  }
}

export function kneeOffset(post:Post){
  return -Math.sign(post.x)*clamp(.298-Math.abs(post.x),0,.147)
}

// A narrow front rail below a high seat can support the balls of the
// feet. Require a real rail under both shoes at the same height.
function footRail(p:Room,host:string,dock:Vec,yaw:number,depth:number){
  const f=forward(yaw),r=right(yaw)
  const start=vadd(vadd(dock,f,depth-.015),[0,.424,0])
  const ignore=['player',host]
  const hit=p.cast(start,vadd(start,[0,-.31,0]),.023,ignore,true)
  const rail=hit&&p.contactBox?.(hit.id)
  if(!rail||rail.half[0]<.109||rail.half[2]>.041||rail.half[1]>.044)return
  const d=delta(rail.p,dock),y=d[1]+rail.half[1],z=-dot(d,f)
  if(y<.16||y>.33||z<-.237||z>-.129)return
  for(const s of [-1,1]){
    const q=vadd(vadd(dock,f,-z),r,.081*s)
    const h=p.support(vadd(q,[0,y,0]),.05,.05,ignore)
    if(!h||Math.abs(h.y-dock[1]-y)>.008)return
  }
  return {y,z}
}

function kneeSpace(p:Room,host:string,dock:Vec,yaw:number,chair=sideChair(p,host,dock)):KneeSpace{
  if(!chair)return {}
  const brace=chair.height>.57&&footRail(p,host,dock,yaw,chair.depth)
  if(brace)return {brace}
  const post=cornerPost(p,host,dock,yaw)
  return post?{post}:{}
}

/** A desktop must span the lap. The forward sweep measures the edge,
 * the support rays ensure a wall or a post is not mistaken for a desk. */
export function deskRest(p:Room,host:string,dock:Vec,yaw:number,chair=sideChair(p,host,dock)){
  if(!chair)return
  const f=forward(yaw),r=right(yaw),at=vadd(vadd(dock,f,chair.height>.57?.641:.714),[0,chair.height+.28,0])
  const ignore=['player',host]
  const top=p.support(at,.093,.069,ignore)
  if(!top)return
  const samples=[top.y]
  for(const sign of [-1,1]){
    const q=p.support(vadd(at,r,sign*.155),.093,.069,ignore)
    if(!q||Math.abs(q.y-top.y)>.032)return
    samples.push(q.y)
  }
  // A single ray can start in the lower edge of a thin divider. Support
  // both wrists on the surface shared by the other two probes.
  const height=samples.sort((a,b)=>a-b)[1]-dock[1],start=vadd(dock,[0,height-.018,0])
  const edge=p.cast(start,vadd(start,f,.723),.019,ignore,true)
  if(!edge||edge.distance<.12)return
  return {height,reach:edge.distance+.05,...kneeSpace(p,host,dock,yaw,chair)}
}

// All legacy seat landings are at least 49 cm in front. Keep the
// distinction geometric so old saves and input recordings need no flags.
export const sideLanding=(t:Step)=>!t.passenger&&dot(delta(t.via,t.dock),forward(t.yaw))<.27
/** Reject a mirrored or distant landing from a damaged snapshot. */
export function validSideLanding(t:Transition){
  const [x,z]=local(t)
  const atBack=x*t.side>.33&&x*t.side<.54&&z>.51&&z<.83
  const alongside=x*t.side>.58&&x*t.side<.88&&z>-.06&&z<.21
  return (atBack||alongside)&&Math.abs(t.via[1]-t.dock[1])<.09&&
    (t.kind==='sit'?plane(t.walk,t.dock)<=2.08&&Math.abs(t.walk[1]-t.dock[1])<=.29:dist(t.walk,t.via)<.001)
}

/** Offsets below are in the chair's local frame. +X is right, +Z is
 * behind. Walk through the gap between chairs before crossing the seat.
 * Nothing traverses the centre of the backrest or the desk at its front. */
export function chairRoot(viaX:number,viaZ:number,stage:number){
  const across=smooth((stage-.478)/.365)
  const step=smooth(stage/.536)
  const squeeze=sideTurn(stage)
  const wait=smooth((stage-.244)/.26)*(1-smooth((stage-.516)/.219))
  return {x:viaX*(1-across)*(1-.103*squeeze),z:viaZ*(1-step)+wait*.118,settle:smooth((stage-.452)/.548)}
}
export const sideTurn=(t:number)=>smooth(t/.164)*(1-smooth((t-.448)/.15))

export const clearBack=(stage:number)=>.157*smooth((stage-.253)/.24)*(1-smooth((stage-.56)/.278))

export function chairFoot(viaX:number,viaZ:number,stage:number,s:number,height:number,depth:number,space?:KneeSpace){
  const outside=viaX*s>0
  const enter=smooth((stage-(outside?.209:.004))/.208)
  const stride=clamp((stage-(outside?.666:.406))/(outside?.288:.303))
  const plant=smooth(stride),perch=clamp((height-.389)/.131)
  // First narrow the feet while still in the aisle. Stagger the next
  // two landings fore and aft, so the shoes need not pass abreast.
  const stance=interpolate(.104,.022,smooth(stage/.222))
  const x=interpolate(viaX+s*stance,s*.134,smooth((stride-.555)/.445))
  const back=interpolate(viaZ+s*.023,outside?.214:-.022,enter)
  const front=-Math.max(.421,depth*.5+.194)+.018*s-.062*perch
  // Reach around the front corner before the shin crosses the cushion.
  const clear=outside?0:(.075+.012*s)*Math.sin(Math.PI*smooth((stride-.18)/.82))
  const z=interpolate(back,front,smooth(stride/.543))-clear
  const lift=.058*Math.sin(enter*Math.PI)+(outside?.064:.036)*Math.sin(stride*Math.PI)
  const {post,brace}=space??{}
  if(brace){
    // Lift first, pass the forward leg, then draw the heel in over
    // the rung. The upper shin stays in front of the cushion.
    const narrow=outside?.021*Math.sin(Math.PI*smooth(stride/.57)):0
    const x=interpolate(viaX+s*stance-s*narrow,s*.061,smooth((stride-.39)/.371))
    const through=interpolate(back,-depth*.5-.143,smooth(stride/.448))
    const z=interpolate(through,brace.z+.076,smooth((stride-.696)/.304))
    const rise=smooth((stride-.057)/.338)
    return {x,z,lift:lift+brace.y*rise,plant}
  }
  if(post){
    const margin=Math.sign(viaX)*Math.max(Math.abs(viaX),Math.abs(post.x)+.179)+s*.022
    const flank=interpolate(viaX+s*stance,margin,smooth((stride-.023)/.211))
    const x=interpolate(flank,s*.111+kneeOffset(post),smooth((stride-.447)/.405))
    const through=Math.min(post.z-.237,front-.089)
    const step=interpolate(back,through,smooth(stride/.488))
    const z=interpolate(step,front-.011,smooth((stride-.801)/.199))
    return {x,z,lift:lift*(outside?.71:1),plant}
  }
  return {x,z,lift,plant}
}

function local(t:Step){
  const d=delta(t.via,t.dock)
  return [dot(d,right(t.yaw)),-dot(d,forward(t.yaw))]
}
export function chairSample(t:Step,stage:number){
  const [x,z]=local(t),pose=chairRoot(x,z,stage)
  const p=vadd(vadd(t.dock,right(t.yaw),pose.x),forward(t.yaw),-pose.z)
  p[1]=interpolate(t.via[1],t.dock[1],pose.settle)
  return {p,contact:pose.settle}
}

/** A seated shin fits under an open desk. A solid cabinet or an ankle
 * rail must still stop it. Sweep the head, shoulders, trunk, both feet
 * and both shins over the same step as the renderer, in either direction. */
export function chairPassage(p:Room,t:Step,a:number,b:number,space=kneeSpace(p,t.host,t.dock,t.yaw)){
  const chair=sideChair(p,t.host,t.dock)
  if(!chair)return 'chair'
  const r=right(t.yaw),f=forward(t.yaw),[x,z]=local(t)
  const ignore=['player',t.host],all=['player']
  const world=(dx:number,y:number,dz:number):Vec=>[
    t.dock[0]+r[0]*dx-f[0]*dz,t.dock[1]+y,t.dock[2]+r[2]*dx-f[2]*dz]
  const sweep=(from:Vec,to:Vec,radius:number,foot=false)=>{
    if(dist(from,to)<.00002)to[1]+=.00003
    return p.cast(from,to,radius,foot?all:ignore)?.id
  }
  const from=chairRoot(x,z,a),to=chairRoot(x,z,b)
  const band=(h:number,radius:number,lean:number,yielding=.93)=>{
    const v=(q:typeof from,stage:number)=>world(q.x,h-(.91-chair.height-.11)*q.settle*yielding,
      q.z-lean*q.settle-(space.brace?clearBack(stage)+.073*q.settle:0))
    return sweep(v(from,a),v(to,b),radius)
  }
  const hips=space.brace?band(.909,.134,.019,.65)||band(.99,.152,.014):
    band(.651,.135,.002,.42)||band(.862,.164,.008)
  const obstruction=hips||band(1.139,.158,.034)||
    band(1.386,.231,.048)||band(1.592,.163,.089)
  if(obstruction)return obstruction
  for(const s of [-1,1]){
    const start=chairFoot(x,z,a,s,chair.height,2*chair.depth,space)
    const end=chairFoot(x,z,b,s,chair.height,2*chair.depth,space)
    const check=(h:number,dz:number,radius:number)=>{
      const shin=(q:typeof start)=>{
        const bend=space.brace?clamp((h-.09)/.29)*smooth((q.plant-.542)/.43):0
        return world(q.x+.049*s*bend,h+q.lift,q.z+dz-Math.max(0,q.z+.405)*bend)
      }
      return sweep(shin(start),shin(end),radius,true)
    }
    const hit=check(.09,0,.067)||check(.083,-.148,.065)||check(.227,0,.094)||check(.412,0,.109)||
      check(.506,.019,.094)
    if(hit)return hit
    if(end.lift<.019){
      const support=p.support(world(end.x,0,end.z-.047),.08,.08,ignore)
      if(!support||Math.abs(support.y-t.dock[1])>.055)return 'floor'
    }
  }
  return null
}

// A raised heel crosses a narrow rail in only a few simulation ticks.
// Keep shorter chords in that part of the turn, even during preflight.
const ordinary=[.095,.21,.315,.409,.494,.545,.6,.663,.737,.799,.864,.935,1]
const compact=[...ordinary.slice(0,4),...Array.from({length:26},(_,i)=>(57+3*i)/sideTicks)]
export function chairPath(p:Room,t:Step){
  const space=kneeSpace(p,t.host,t.dock,t.yaw)
  let prev=0
  for(const next of space.brace||space.post?compact:ordinary){
    const hit=chairPassage(p,t,prev,next,space)
    if(hit)return hit
    prev=next
  }
  return null
}
