// SPDX-License-Identifier: MIT
import {residentPoint} from '../community/stature'
import type {Vec} from '../../content/schema'
import {approach,clamp,dist,forward,look,plane,vadd,wave,zero} from '../../kernel/math'
import {DT,HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {advance,decide,face,visible} from '../community/motion'
import type {Person,Emit} from '../community/state'
import type {Journey,Story} from './state'

type Walk=NonNullable<Story['walk']>
const lengths=new WeakMap<Walk,number[]>()
function fraction(walk:Walk,n:number,p:Vec){
  let d=lengths.get(walk)
  if(!d){
    d=[0]
    for(let i=1;i<walk.path.length;i++)d.push(d[i-1]+plane(walk.path[i-1],walk.path[i]))
    lengths.set(walk,d)
  }
  return clamp((d[n]-plane(p,walk.path[n]))/d[d.length-1])
}
function brake(w:World,id:string,m:Person){
  if(m.v[0]||m.v[2])advance(w,id,m,vadd(m.p,m.v),0,{face:false})
}

/** A companion follows surveyed ground, not a timeline. Wait for the
 * player at a bend, keep the place if they leave and resume on sight. */
export function accompany(w:World,id:string,m:Person,walk:Walk,j:Journey,emit:Emit,
  cue:(text:string,urgent?:boolean,gesture?:'laces')=>boolean){
  const t=w.state.tick,p=m.p,a=w.actor,d=dist(p,a.p),points=walk.path
  if(j.arrived!==undefined)return false
  delete m.retreat
  if(m.heard&&t-m.heard.tick>98)delete m.heard
  if(d>40){m.v=zero();delete m.seen;j.missing??=t;return false}
  const watch=()=>visible(w,residentPoint(w,id,p,1.48),w.eye,[id,'player',a.held??'',a.device?.offhand?.id??''],.035)
  if(t%9===0||d>8.2){
    if(d<8.2&&watch()){
      delete j.missing
      m.seen={id:'player',at:[...a.p],tick:t}
    }else{j.missing??=t;delete m.seen}
  }
  const goal=points[j.next],axis=forward(look(p,goal))
  const ahead=(a.p[0]-p[0])*axis[0]+(a.p[2]-p[2])*axis[2]
  const occupied=!!(a.riding||a.seated||a.transition||w.state.social!.reply)
  const hold=occupied||d>5.55||j.missing!==undefined&&t-j.missing>HZ*.82
  if((hold||j.wait!==undefined&&d>4.2)&&!(ahead>1.7&&d<9&&!occupied&&j.missing===undefined)){
    j.wait??=t
    brake(w,id,m)
    decide(m,id,t,'watch','waiting-for-company',emit,'player',j.cause)
    if(!j.missing||t-j.missing<.9*HZ)face(m,a.p,2.82)
    if(t-j.wait===Math.round(HZ*.55)&&d<9&&!occupied)cue(walk.wait,true,walk.waitGesture)
    return false
  }
  if(j.wait!==undefined){
    if(t-j.wait>HZ*1.35)cue(walk.back,true)
    delete j.wait
  }
  if(t-j.at<65){brake(w,id,m);face(m,goal,2.4);return false}
  if(t%9===0&&ahead>2.45&&!j.passed&&cue(walk.ahead))j.passed=true
  const progress=fraction(walk,j.next,m.p),line=walk.lines[j.line]
  if(line&&progress>=line.at&&d<5.9&&!j.missing&&cue(line.text))j.line++
  const gap=plane(m.p,goal)
  if(gap<(j.next===points.length-1?.17:.44)){
    if(j.next+1<points.length){j.next++;return false}
    if(d>4.7||!watch()){brake(w,id,m);face(m,a.p,2.5);return false}
    m.v=zero();m.step=0;m.headYaw=0
    decide(m,id,t,'greet','finish-walk',emit,'player',j.cause)
    return true
  }
  const turn=wave(look(p,goal)-m.yaw)
  if(Math.abs(turn)>1.15){
    brake(w,id,m);face(m,goal,3.6);return false
  }
  const pace=clamp((a.motion.sprint?3.19:2.64)-Math.max(0,-ahead-2.08)*.45,1.05,3.24)
  const speed=j.next===points.length-1?Math.min(pace,.53+gap*1.95):pace
  decide(m,id,t,'stroll','alongside',emit,'player',j.cause)
  const check=t%327<59&&d<4.9&&ahead<-.58
  m.headYaw=approach(m.headYaw??0,check?clamp(wave(look(p,a.p)-m.yaw),-.64,.64):0,2.36*DT)
  // Leave the centre line if a visitor or a parked vehicle blocks it.
  // Move a little to one side, never jump over an occupied footprint.
  const cross=axis[0]*(a.p[2]-p[2])-axis[2]*(a.p[0]-p[0])
  const side=cross>0?-1:1
  const tangent:Vec=[-axis[2],0,axis[0]]
  // Stop sidestepping as soon as our shoulders will pass. A visitor
  // walking parallel to the guide never steers him towards the wall.
  const close=ahead>0&&ahead<Math.min(2.25,gap+.15)&&Math.abs(cross)<.94&&d<2.39
  let to=goal
  if(close){
    const aheadFoot=vadd(p,axis,.79)
    const detour=vadd(aheadFoot,tangent,side*1.01)
    if(!w.physics.traceWalk(p,detour,[id]))to=detour
    else{
      const other=vadd(aheadFoot,tangent,-side*1.01)
      if(!w.physics.traceWalk(p,other,[id]))to=other
    }
  }
  if(advance(w,id,m,to,speed,{run:true})){
    delete j.blocked;delete j.stalled
  }else{
    j.blocked??=t
    if(t-j.blocked>HZ*.74&&!j.stalled&&cue(walk.blocked))j.stalled=true
    if(t-j.blocked>15){
      const left=vadd(p,tangent,side),right=vadd(p,tangent,-side)
      const free=(at:Vec)=>!w.physics.standBlocker(at,[id],.094)&&
        !w.physics.traceWalk(at,vadd(at,axis,.96),[id])
      const aim=free(left)?left:free(right)?right:undefined
      if(aim)advance(w,id,m,aim,1.13,{face:false})
    }
  }
  return false
}
