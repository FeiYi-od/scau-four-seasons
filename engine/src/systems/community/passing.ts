// SPDX-License-Identifier: MIT
import {residentPoint,stature} from './stature'
import type {Vec} from '../../content/schema'
import type {World} from '../../kernel/world'
import {clamp,delta,dot,forward,look,mul,plane,vadd,zero} from '../../kernel/math'
import {atHeight,visible} from './motion'
import type {Person,Resident} from './state'

export const walkingPace=1.19

/** A gap in the crowd might be on a different level, behind a railing
 * or over an unwalkable verge. Query only the resident's loaded ground. */
function reachable(w:World,e:Resident,m:Person,goal:Vec){
  const p=w.physics,skip=[e.id],d=plane(m.p,goal)
  if(p.outside(goal)||d<.08)return false
  const route=[e.p,...e.resident.walk??[]]
  let last=route.at(-1)!,near=false
  for(const next of route){
    const line=delta(next,last)
    const q=clamp(dot(delta(goal,last),line)/Math.max(.001,dot(line,line)))
    if(plane(goal,vadd(last,line,q))<3){near=true;break}
    last=next
  }
  if(!near)return false
  const dir=delta(goal,m.p),n=Math.ceil(d/.32)
  let y=m.p[1]
  for(let i=1;i<=n;i++){
    const q=vadd(m.p,dir,i/n);q[1]=y
    const floor=p.support(q,.21,.24,skip)
    if(!floor)return false
    y=floor.y+.014
  }
  goal[1]=y
  const height=stature(w,e.id,m)
  if(p.standBlocker(goal,skip,.094,0,height)||p.traceWalk(m.p,goal,skip,height))return false
  for(const [id,other] of Object.entries(w.state.social!.people)){
    if(id===e.id||Math.abs(other.p[1]-y)>1.4||!w.physics.object(id).isEnabled())continue
    if(plane(goal,other.p)<.76||other.retreat&&plane(goal,other.retreat.p)<.76)return false
  }
  return true
}

/** Predict closest approach without changing the player's controls.
 * Wait if the player is about to cross our route. Otherwise choose a
 * free side and commit briefly so a small change of aim cannot flip it. */
export function passing(w:World,e:Resident,m:Person,dest?:Vec){
  const {actor:a}=w,{p,v}=a
  if(a.riding||a.seated||a.transition||Math.abs(m.p[1]-p[1])>1.1)return
  const wish=dest?mul(forward(look(m.p,dest)),Math.min(walkingPace,plane(m.p,dest)*3)):zero()
  const relative=delta(wish,v)
  relative[1]=0
  const squared=dot(relative,relative)
  if(squared<.08)return
  const t=dot(delta(p,m.p),relative)/squared
  if(t<=0||t>(dest?1.24:.82)||plane(m.p,vadd(p,relative,-t))>.84)return
  if(!visible(w,residentPoint(w,e.id,m.p),atHeight(p),[e.id,'player',a.held??'',a.device?.offhand?.id??'']))return

  const speed=Math.hypot(v[0],v[2]),moving=speed>.28
  const wait={p:m.p,wait:true}
  if(!moving&&dest&&plane(dest,p)<.84)return wait
  const path=moving?mul(v,1/speed):forward(look(m.p,p))
  const side:Vec=[-path[2],0,path[0]]
  const offset=dot(delta(m.p,p),side)
  if(moving&&Math.abs(offset)>.93)return wait
  const sign=Math.abs(offset)<.045?1:Math.sign(offset)
  for(const turn of [sign,-sign]){
    const q=moving?vadd(m.p,side,1.03*turn-offset):vadd(p,side,1.12*turn)
    if(reachable(w,e,m,q))return {p:q,wait:false}
  }
  return wait
}

// Walk, veer either way, slow down or stop. The slight preference for
// keeping right breaks symmetry when two people approach head-on.
const options=[0,.24,-.24,.51,-.51,.81,-.81,1.17,-1.17,1.55,-1.55,1.85,-1.85].map(a=>[Math.cos(a),Math.sin(a)])
options.push([.55,0],[.32,.5],[.32,-.5],[0,0])

/** Follow the same route around other walkers. Score velocity changes
 * and the predicted clearance from each neighbour. Never project past
 * a scheduled stop or brake for someone on the other side of a wall. */
export function course(w:World,id:string,m:Person,target:Vec,speed:number){
  const people=w.state.social!.people,others:Pick<Person,'p'|'v'>[]=[]
  for(const key in people){
    const peer=people[key]
    if(key===id||Math.abs(peer.p[1]-m.p[1])>=1.27||plane(peer.p,m.p)>=3.85||!w.physics.object(key).isEnabled())continue
    if(!w.physics.cast(residentPoint(w,id,m.p),residentPoint(w,key,peer.p),.02,[],true))others.push(peer)
  }
  if(!others.length)return {target,speed}
  const a=w.actor
  if(!a.riding&&Math.abs(m.p[1]-a.p[1])<1.27&&plane(a.p,m.p)<3.85&&
    !w.physics.cast(residentPoint(w,id,m.p),atHeight(a.p),.02,[],true))others.push(a)

  const dir=forward(look(m.p,target)),distance=plane(m.p,target)
  const radius=.96-.19*clamp(1.29-distance),horizon=Math.min(1.24,distance/speed)
  let best=Infinity,step=target,pace=speed
  for(const [front,side] of options){
    const dx=speed*(dir[0]*front-dir[2]*side),dz=speed*(dir[2]*front+dir[0]*side)
    let cost=(front-1)**2+side*side+(side<0 ? .05 : 0)+.17*((m.v[0]-dx)**2+(m.v[2]-dz)**2)
    for(const other of others){
      const x=other.p[0]-m.p[0],z=other.p[2]-m.p[2]
      const vx=dx-other.v[0],vz=dz-other.v[2]
      const t=clamp((x*vx+z*vz)/Math.max(.001,vx*vx+vz*vz),0,horizon)
      const gap=Math.hypot(x-vx*t,z-vz*t)
      if(gap<radius)cost+=50*(radius-gap)**2*(1.7-.58*t)+140*Math.max(0,.73-gap)**2
    }
    if(cost<best){
      best=cost;step=vadd(m.p,[dx,0,dz]);pace=Math.hypot(dx,dz)
    }
  }
  return {target:step,speed:pace}
}
