// SPDX-License-Identifier: MIT
import type {Vec} from '../../src/content/schema'
import type {World} from '../../src/kernel/world'
import type {Drop,Network} from './lanes'
import {clamp,delta,forward,look,mul,norm,plane,right,vadd,wave} from '../../src/kernel/math'
import {DT,G} from '../../src/kernel/protocol'

export type AirRoute={from:Vec;to:Vec;axis:Vec;seconds:number;release:number;yaw:number}
export const autoOpen=78
const cruise=46,trim=12,dragTime=1.45,openTime=1.55,glideSink=5.35
function smooth(value:number){
  const u=clamp(value)
  return u*u*(3-2*u)
}
// Motion is advanced on the simulation clock only. The camera, pilot and
// fabric read the same deployment and flare curves, even on a slow GPU.
export function boarding(line:AirRoute){
  return {exit:0,inflation:0,snatch:0,bank:0,heading:line.yaw,surge:0,
    flare:0,touch:0,speed:cruise,sink:0}
}
export type Descent=ReturnType<typeof boarding>
export function leaveCabin(d:Descent,line:AirRoute){
  // Retain the plane's forward momentum and push away from its starboard door.
  const push=vadd(mul(line.axis,cruise),right(line.yaw),2.5)
  d.heading=look([0,0,0],push)
  d.speed=norm(push)
  d.sink=1
  return [push[0],-d.sink,push[2]] as Vec
}
export function touchdown(d:Descent,age:number){
  d.touch=smooth(age/.56)
  d.sink=0
  d.speed*=Math.exp(-DT*12)
  d.bank*=Math.exp(-DT*9)
  d.surge*=Math.exp(-DT*9)
}
export function descend(d:Descent,p:Vec,altitude:number,elapsed:number,opening:number,
                       releaseSink:number,steer:Vec,approach?:Vec,steep=false){
  const open=opening>=0
  const hand=norm(steer)
  const gap=approach?plane(p,approach):0
  const remaining=approach?Math.max(0,p[1]-approach[1]):altitude
  const height=Math.min(altitude,remaining)
  const turn=approach&&gap>.35&&height>1.4?look(p,approach):!approach&&hand>.12?look([0,0,0],steer):d.heading
  d.exit=smooth(elapsed/.72)
  if(open){
    const u=clamp(opening/openTime)
    d.inflation=smooth((u-.04)/.96)
    d.snatch=4*u*(1-u)*clamp(releaseSink/24)
    d.flare=smooth(1-height/9)*d.inflation
    if(u<1){
      // At line stretch there is still a brief period of free fall. The
      // canopy then takes the load over 1.55 s instead of setting a speed.
      d.sink=releaseSink+(glideSink-releaseSink)*smooth(u)+G*opening*(1-u)**3
    }else{
      // An early manual exit may need extra range. Do not trade height for
      // range in the flare, where reducing impact speed takes priority.
      const reach=approach?smooth((gap/Math.max(1,remaining)-1.48)/1.1):0
      const trimSink=glideSink+.48*d.bank*d.bank+(approach?0:.72*clamp(hand))-reach*3.1
      const wanted=trimSink+(1.24-trimSink)*d.flare
      d.sink+=(wanted-d.sink)*(1-Math.exp(-DT/.13))
    }
  }else{
    // Quadratic drag below the kernel's 32 m/s vertical sweep limit.
    d.sink+=G*DT*(1-(d.sink/47)**2)
  }
  d.sink=clamp(d.sink,0,32)
  const flying=d.inflation
  const error=wave(turn-d.heading)
  const rate=(.74+.69*flying)*(.55+.45*d.exit)
  const bank=clamp(-error*2.65/rate,-1,1)
  d.bank+=(bank-d.bank)*(1-Math.exp(-DT/(.18+.05*flying)))
  d.heading=wave(d.heading-rate*d.bank*DT)
  // Aim for contact, not the point directly above it. Keep travelling
  // through the last few metres while bleeding speed into the round-out.
  // A point chosen from a map can be in a narrow court. Fly the last
  // metres on the open centreline instead of clipping its outer wall.
  const direct=1+(steep ? .95 : .28)*smooth((remaining-6)/14)
  const approachSpeed=gap*glideSink*direct/(remaining+1.23+2.15*d.flare)
  const glide=approach?clamp(approachSpeed,0,17.8):9.8+7.8*clamp(hand)
  const dive=trim+(approach?0:8*clamp(hand))
  const goal=dive+(glide-dive)*flying
  const tau=dragTime+(.38-dragTime)*flying
  d.speed+=(goal-d.speed)*(1-Math.exp(-DT/tau))
  const pitch=(1-flying)*d.exit+flying*clamp((d.speed-9)/10,-.3,.8)-d.flare*.66
  d.surge+=((pitch-d.snatch*.85)-d.surge)*(1-Math.exp(-DT/.16))
  const velocity=mul(forward(d.heading),d.speed)
  // Compensate gravity once. World still sweeps the real player capsule
  // against streamed terrain, roofs, vehicles and water every fixed tick.
  velocity[1]=G*DT-d.sink
  return velocity
}

// Rivals use the same drag, opening, brake and flare curves as the player.
// They have no second physics world. Each approaches one prevalidated walking
// node and stops there. Neither the player's altitude nor a frame skip can
// abruptly change the entire field's height or force an early touchdown.
export function approachRun(line:AirRoute,id:number,p:Vec,heading:number){
  const state=boarding(line),spread=Math.sin(id*2.25)
  const length=173+spread*13
  p[0]+=Math.sin(heading)*length
  p[2]+=Math.cos(heading)*length
  state.heading=wave(heading+spread*.124)
  state.sink=1
  return {state,openAt:autoOpen+spread*10,elapsed:0,deploy:-1,release:0,landedAt:-1}
}
export type ApproachRun=ReturnType<typeof approachRun>
const neutral:Vec=[0,0,0]
export function flyApproach(run:ApproachRun,p:Vec,site:Vec,clock:number){
  if(run.landedAt>=0)return true
  const d=run.state,height=p[1]-site[1]
  if(run.deploy<0&&height<=run.openAt){
    run.deploy=run.elapsed
    run.release=d.sink
  }
  const speed=descend(d,p,height,run.elapsed,run.deploy<0?-1:run.elapsed-run.deploy,run.release,neutral,site,true)
  run.elapsed+=DT
  p[0]+=speed[0]*DT;p[2]+=speed[2]*DT;p[1]-=d.sink*DT
  if(p[1]>site[1])return false
  p[0]=site[0];p[1]=site[1];p[2]=site[2]
  run.landedAt=clock
  return true
}

// Clip a chord through the chosen landmark against the actual terrain extent.
// Always approach from the longer end, leaving enough room to glide.
export function itinerary(net:Network,drop:Drop,rand:()=>number):AirRoute{
  const [x,z,w,h]=net.data.area
  const axis:Vec=[1,0,(rand()<.5?-1:1)*(.18+.27*rand())]
  const offset=mul(axis,1/norm(axis))
  function length(dx:number,dz:number){
    return Math.min(((dx>0?x+w-17:x+17)-drop.p[0])/dx,((dz>0?z+h-17:z+17)-drop.p[2])/dz)
  }
  let run=length(-offset[0],-offset[2]),out=length(offset[0],offset[2])
  // At a map corner the shorter diagonal may not have enough space to
  // slow down after exit. Reflect the track toward campus before takeoff.
  if(Math.max(run,out)<650){
    offset[2]*=-1
    run=length(-offset[0],-offset[2]);out=length(offset[0],offset[2])
  }
  if(run<out){
    ;[run,out]=[out,run]
    offset[0]*=-1;offset[2]*=-1
  }
  const to=vadd(drop.p,offset,out)
  to[1]=210
  // Allow enough airspace for exit inertia and a moving final approach.
  // Limit the uneventful ride to the chosen landmark, not the whole atlas.
  const fall=3.86+Math.max(0,210-drop.p[1]-autoOpen-68)/32
  const drift=trim*fall+(cruise-trim)*dragTime*(1-Math.exp(-fall/dragTime))
  const gap=Math.min(run-5,drift+64)
  const release=clamp((run-gap)/cruise,.1,8.8)
  const entry=vadd(drop.p,offset,-Math.min(run,gap+release*cruise))
  entry[1]=210
  return {from:entry,to,yaw:look(entry,to),axis:offset,seconds:plane(entry,to)/cruise,release}
}
export function along(line:AirRoute,seconds:number){
  return vadd(line.from,delta(line.to,line.from),seconds/line.seconds)
}
export function groundAt(w:World,[x,,z]:Vec){
  const nav=w.space.navigation.outdoor!
  return nav.surfaceAt(x,z)
}
// A clear vertical column alone can be on the far side of a building.
// On manual handoff, sweep a corridor down the curved approach as well.
// Segment lengths stay within the campus cover index's local ray extent.
function approachClear(w:World,start:Vec,goal:Vec){
  const top=start[1]-goal[1]
  if(top<1)return plane(start,goal)<2
  const along=delta(start,goal)
  const spread=plane(start,goal)
  if(spread>top*2.4)return false
  const cover=w.space.navigation.outdoor!.data.cover
  let previous=start
  for(let i=5;i>=0;i--){
    const t=i/6,next=vadd(goal,along,t*t)
    next[1]=goal[1]+.9+t*(top-.9)
    if(cover?.cast(previous,next)||w.physics.cast(previous,next,.62,['player']))return false
    previous=next
  }
  return true
}
// Forecast only on an explicit handoff. Fly a copy through the same turn,
// brake and flare equations, checking short chords against roof / facade
// cover. A failed request must leave the pilot and manual marker untouched.
export function canRejoin(w:World,descent:Descent,goal:Vec,steep:boolean){
  const start=w.actor.p,height=start[1]-goal[1]
  if(descent.inflation<1||height<14||plane(start,goal)>height*2.4)return false
  const cover=w.space.navigation.outdoor!.data.cover,d={...descent}
  const free:Vec=[0,0,0]
  let p=start,prev:Vec=[start[0],start[1]+.9,start[2]]
  for(let i=1;i<=60/DT;i++){
    const alt=p[1]-groundAt(w,p)
    if(alt<.1&&plane(p,goal)>1)return false
    const v=descend(d,p,alt,2,2,0,free,goal,steep)
    v[1]-=G*DT
    p=vadd(p,v,DT)
    const final=p[1]-goal[1]<.1
    if(i%24===0||final){
      const next:Vec=[p[0],p[1]+.9,p[2]]
      if(cover?.cast(prev,next)||w.physics.cast(prev,next,.58,['player']))return false
      if(final)return plane(p,goal)<1
      prev=next
    }
  }
  return false
}
export function landingAt(w:World,net:Network,x:number,z:number,origin?:Vec):Drop|undefined{
  const road=w.space.navigation.outdoor!,g=road.roads
  const [left,top,width,height]=net.data.area
  const pin:Vec=[clamp(x,left+38,left+width-38),0,clamp(z,top+38,top+height-38)]
  const clear=(p:Vec)=>{
    if(!road.parking(p))return false
    const q:Vec=[p[0],p[1]+.075,p[2]]
    const from:Vec=[p[0],p[1]+1.6,p[2]],to:Vec=[p[0],p[1]+56,p[2]]
    if(road.data.cover?.cast(from,to)||road.data.isWet(p[0],p[2]))return false
    const physics=w.physics
    physics.ensure(q)
    return !!physics.support(q,.35,.45,['player'])&&physics.canStand(q,undefined,.08)&&!physics.cast(from,to,.52,['player'])
  }
  // Check an open approach in the same walkable component. The road mask
  // includes isolated pockets, e.g. interior courts behind a closed wall.
  for(const radius of [6,26,55]){
    const here=road.nearest(pin,radius,{},p=>clear(p)&&(!origin||approachClear(w,origin,p)))
    if(here<0)continue
    const p=road.point(here),hub=net.points[net.closest(p)]
    if(plane(hub,p)>180||!road.route(p,hub,{radius:4}))continue
    const q=w.physics.support([p[0],p[1]+.075,p[2]],.35,.45,['player'])
    if(!q)continue
    p[1]=q.y+.016
    return {p,label:g.district(p[0],p[2])[1]+' · 自选落点'}
  }
}
