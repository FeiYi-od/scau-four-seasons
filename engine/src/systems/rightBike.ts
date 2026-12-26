// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import {HZ,type Actor,type Vehicle} from '../kernel/protocol'
import {clamp,delta,dist,forward,look,plane,right,vadd,wave} from '../kernel/math'
import {fitWheels,vehicleBody,vehicleClearance,vehicleFoot,vehicleQ} from './riding'

/** A righting attempt contains no mutable references to actor or physics.
 * Both the partial recovery and walking around the low end are replayable. */
export type LiftBike={
  id:string;side:-1|1;path:Vec[];stand:Vec
  start:Vec;end:Vec;yaw:number;roll:number;pitch:number;slope:number
  initialYaw:number;initialPitch:number;approach:number;lift:number
  index:number;cause:number;ride:boolean
}
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}
const lerp=(a:Vec,b:Vec,t:number)=>vadd(a,delta(b,a),t)
const approachLength=(path:Vec[])=>path.slice(1).reduce((d,b,i)=>d+dist(path[i],b),0)
const bendTicks=43,leaveTicks=27
export const liftDuration=(r:LiftBike)=>r.approach+bendTicks+r.lift+leaveTicks
function pathAt(path:Vec[],t:number){
  let d=approachLength(path)*clamp(t)
  for(let i=1;i<path.length;i++){
    const length=dist(path[i-1],path[i])
    if(d<=length&&length)return lerp(path[i-1],path[i],d/length)
    d-=length
  }
  return path.at(-1)!
}

export function liftPhase(r:LiftBike){
  const reach=r.index-r.approach
  const progress=smooth((reach-bendTicks)/r.lift)
  const release=smooth((reach-bendTicks-r.lift)/leaveTicks)
  const contact=smooth(reach/bendTicks)*(1-release)
  const roll=r.roll*(1-progress)
  // The helper's feet track the bars, which travel around the tyres,
  // not on a line between first and last hand position.
  const arc=Math.min(Math.PI*.5,Math.abs(r.roll))
  const advance=arc<.015?progress:1-Math.sin(arc*(1-progress))/Math.sin(arc)
  const at=reach<0?pathAt(r.path,r.index/r.approach):lerp(r.path.at(-1)!,r.stand,advance)
  const bearing=wave(r.yaw+r.side*Math.PI/2)
  // Aim the body through bends, with a point behind the feet as
  // well as one ahead. A polyline corner must not snap the head.
  const faces=reach<0?look(pathAt(r.path,(r.index-20)/r.approach),pathAt(r.path,(r.index+20)/r.approach)):bearing
  const settle=smooth((r.index-r.approach+29)/29)
  const target=wave(faces+wave(bearing-faces)*settle)
  const yaw=wave(r.initialYaw+wave(target-r.initialYaw)*smooth(r.index/19))
  const pitch=r.pitch+(r.slope-r.pitch)*progress
  const gaze=r.initialPitch+(-.32-.365*contact*(1-progress)-r.initialPitch)*smooth(r.index/29)
  return {at,yaw,gaze,roll,pitch,contact,progress}
}

function ground(p:Physics,point:Vec,host?:string){
  const found=p.support(point,.38,.41)
  if(!found)return
  const foot:Vec=[point[0],found.y+.014,point[2]]
  if(p.canStand(foot,host))return foot
}

function usable(p:Physics,path:Vec[]){
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    if(p.traceWalk(a,b,['player']))return false
    const n=Math.ceil(plane(a,b)/.115)
    for(let j=1;j<n;j++){
      const q=lerp(a,b,j/n),at=ground(p,q)
      if(!at||Math.abs(at[1]-q[1])>.154)return false
    }
  }
  return true
}

function approach(p:Physics,a:Vec,near:Vec,axle:Vec,yaw:number,side:number,length:number){
  if(usable(p,[a,near]))return [a,near]
  const over=right(yaw),run=forward(yaw)
  const plans:Vec[][]=[]
  for(const end of [1,-1]){
    const corner=vadd(axle,run,(length*.5+.36)*end)
    const across=ground(p,vadd(corner,over,side*1.28))
    const back=ground(p,vadd(corner,over,-side*.472))
    const mid=ground(p,vadd(corner,over,side*.56))
    if(across)plans.push([a,across,near])
    if(mid)plans.push([a,mid,near])
    if(back&&across)plans.push([a,back,across,near])
    if(back&&mid)plans.push([a,back,mid,near])
  }
  return plans.sort((a,b)=>approachLength(a)-approachLength(b)).find(path=>approachLength(path)<5.4&&usable(p,path))
}

/** Sweep against the real road at the instantaneous lean. In particular
 * don't push the handlebar through a kerb when rotating about the tyres. */
export function rightingSample(p:Physics,e:Entity,r:LiftBike){
  const phase=liftPhase(r),{progress,pitch,roll}=phase
  const q=vehicleQ(r.yaw,pitch,roll),foot=lerp(r.start,r.end,progress)
  const centre=vehicleBody(foot,e.ride!,r.yaw,pitch,roll)
  const hull=p.leaning.get(e.id)!.shape
  if(progress>0&&progress<1){
    const d=.194
    const hit=p.castFixedShape(vadd(centre,[0,d,0]),vadd(centre,[0,-d,0]),hull,q)
    if(hit&&hit.distance>.004)centre[1]+=d-hit.distance+.005
  }
  return {...phase,centre,q,hull}
}
export function planRighting(p:Physics,e:Entity,v:Vehicle,a:Actor,ride:boolean):LiftBike|string{
  const low=v.roll>0?-1:1
  const first=planFromSide(p,e,v,a,ride,low)
  if(first!=='righting-blocked')return first
  // A bike braced by a neighbouring frame can still be almost vertical.
  // The rider may pull it from the other side only while both contacts
  // are within a handspan of the centre line. Never reach over a flat bike.
  const s=e.ride!
  const height=Math.max(.86,Math.abs(s.grip[1]),Math.abs(s.seat[1]))
  if(height*Math.sin(Math.min(Math.PI*.5,Math.abs(v.roll)))>.16)return first
  return planFromSide(p,e,v,a,ride,low===1?-1:1)
}
function planFromSide(p:Physics,e:Entity,v:Vehicle,a:Actor,ride:boolean,side:-1|1):LiftBike|string{
  const s=e.ride!,{yaw,pitch,roll}=v
  if(s.cabin||e.body?.shape!=='box'||!v.fall)return 'not-fallen'
  if(v.fall.phase==='loose'&&(!v.fall.quiet||Math.abs(roll)<.29))return 'bike-in-flight'
  const start=vehicleFoot(p.p(e.id),s,yaw,pitch,roll)
  const run=forward(yaw),across=right(yaw),pad=-(s.grip[2]+s.seat[2])*.5
  const floor=p.support(start,.53,.58)
  if(!floor)return 'no-ground'
  const axis:Vec=[start[0],floor.y+.01,start[2]]
  const length=e.body.size[2]
  const pitch0=clamp(pitch,-.42,.42)
  const lean=.86*Math.sin(Math.min(Math.PI*.5,Math.abs(roll)))
  const depth=.665+(side*roll>0?-Math.min(.085,lean):lean)
  // Neutral stance first. A leaning frame in a row of parked bikes
  // may have room for the bars but not for two shoes on the midline.
  // Find the approach once per stance, never per wheel proposal.
  const stances=[[0,0],[.102,0],[-.092,0],[0,.15],[0,-.15],[-.09,.16],[-.09,-.16]]
  const paths=new Map<number,Vec[]|undefined>()
  const route=(i:number)=>{
    if(!paths.has(i)){
      const [offset,dz]=stances[i]
      const near=ground(p,vadd(vadd(axis,across,side*(depth+offset)),run,pad+dz))
      const path=near&&approach(p,a.p,near,axis,yaw,side,length)
      paths.set(i,path&&approachLength(path)<=5.4&&dist(path.at(-1)!,start)<=2.1?path:undefined)
    }
    return paths.get(i)
  }
  // Roll the wheels a handspan along the bay if their old contact
  // patch would trap the handlebar. A small crosswise correction is
  // allowed during the lift, never a reposition before either hand lands.
  const bays=[[0,0]]
  for(const radius of [.17,.33]){
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8
      bays.push([Math.sin(a)*radius,Math.cos(a)*radius])
    }
  }
  for(const [acrossShift,rollBy] of bays){
    const base=vadd(vadd(axis,across,acrossShift),run,rollBy)
    const fit=fitWheels(p,e,base,yaw,pitch0,true,v.steer)
    if(!fit||Math.abs(fit.pitch)>.8){
      if(!acrossShift&&!rollBy)return 'no-ground'
      continue
    }
    const end=fit.p,slope=fit.pitch
    if(dist(start,end)>.75||vehicleClearance(p,e,end,yaw,slope,v.steer,true,0))continue
    stance:for(let j=0;j<stances.length;j++){
      const path=route(j)
      if(!path)continue
      const [offset,dz]=stances[j]
      const stand=ground(p,vadd(vadd(end,across,side*(.665+offset)),run,pad+dz),e.id)
      if(!stand||dist(end,stand)>1.23)continue
      const ticks=Math.max(22,Math.ceil(approachLength(path)*HZ/1.86))
      const lift=Math.round(60+Math.min(45,Math.abs(roll)*18+(s.pedals?0:11)+Math.hypot(rollBy,acrossShift)*31))
      const r:LiftBike={id:e.id,side,path,stand,start,end,yaw,roll,pitch,slope,initialYaw:a.yaw,initialPitch:a.pitch,
        approach:ticks,lift,index:0,cause:0,ride}
      let clear=true,previous=path.at(-1)!
      for(let i=1;i<=16;i++){
        r.index=ticks+bendTicks+Math.round(lift*i/16)
        const {at,centre,hull,q}=rightingSample(p,e,r)
        const foot=ground(p,at,e.id)
        // All stances share this exact wheel sweep. Once it hits
        // something, no other hand position can clear this bay.
        if(p.blocked(centre,hull,[e.id,'player'],q))break stance
        if(!foot||Math.abs(foot[1]-at[1])>.23||
           p.traceWalk(previous,foot,['player',e.id])){clear=false;break}
        previous=foot
      }
      r.index=0
      if(clear)return r
    }
    if(paths.size===stances.length&&![...paths.values()].some(Boolean))break
  }
  return 'righting-blocked'
}

/** Move an overturned bicycle as it is. The orientation of the bay
 * may change but the player still has to grasp and lift this same frame.
 * If the road is banked the next physics tick re-establishes support. */
export function sideParking(p:Physics,e:Entity,v:Vehicle,base:Vec,yaw:number,pitch:number){
  const q=vehicleQ(yaw,pitch,v.roll)
  const at=vehicleBody(base,e.ride!,yaw,pitch,v.roll)
  const hull=p.leaning.get(e.id)!.shape
  const h=p.castFixedShape(vadd(at,[0,1.03,0]),vadd(at,[0,-.71,0]),hull,q)
  if(!h||h.distance<.09)return
  at[1]+=1.033-h.distance
  if(Math.abs(at[1]-base[1])>1||p.blocked(at,hull,[e.id],q))return
  return at
}

export function validRighting(a:Actor,v:Vehicle|undefined,seq:number){
  const r=a.righting!
  const point=(q:Vec)=>Array.isArray(q)&&q.length===3&&q.every(Number.isFinite)
  if(!r||!v||v.fall?.phase!=='down'||a.held||a.riding||a.transition||a.seated||a.tether||!a.grounded||
    !Number.isSafeInteger(r.cause)||r.cause<=0||r.cause>seq||![1,-1].includes(r.side)||typeof r.ride!=='boolean'||
    !point(r.start)||!point(r.end)||!point(r.stand)||!Array.isArray(r.path)||r.path.length<2||r.path.length>4||
    !r.path.every(point)||dist(r.start,r.end)>.75||dist(r.end,r.stand)>1.23||dist(r.path.at(-1)!,r.start)>2.1||
    approachLength(r.path)>5.5||![r.approach,r.lift,r.index].every(Number.isSafeInteger)||
    r.approach<22||r.approach>270||r.lift<60||r.lift>105||r.index<0||r.index>=liftDuration(r)||
    ![r.yaw,r.roll,r.pitch,r.slope,r.initialYaw,r.initialPitch].every(t=>Number.isFinite(t)&&Math.abs(t)<=Math.PI+.001))return false
  const phase=liftPhase(r)
  return Math.abs(v.yaw-r.yaw)<.0001&&Math.abs(phase.pitch-v.pitch)<.005&&Math.abs(phase.roll-v.roll)<.005&&
    plane(phase.at,a.p)<.006&&Math.abs(phase.at[1]-a.p[1])<.27
}
