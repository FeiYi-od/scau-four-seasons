// SPDX-License-Identifier: MIT
import {delta,guideTurn,guidePitch} from './pointer.mjs'
// Arcade flight in SI units. Positive yaw points left, positive bank right.
// Profile values describe the game envelope, not real aircraft procedures.
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const chase=(x,y,k,dt)=>x+(y-x)*(1-Math.exp(-k*dt))
const step=(x,y,amount)=>x+clamp(y-x,-amount,amount)
export const profiles={
 f:{cruise:200,maxAlt:15500}, z:{cruise:70,max:84,maxAlt:5100}, u:{cruise:52,max:61,maxAlt:4300}
}
export const sonic=h=>Math.sqrt(1.4*287.05*(288.15-.0065*clamp(h,0,11000)))
export const topSpeed=h=>sonic(h)*(1.22+.78*clamp(h/11000,0,1))
export const onRunway=(x,z)=>Math.abs(x)<1697&&Math.abs(z-1900)<28
export const onPad=(x,z)=>Math.hypot(x+900,z-2050)<16
export function start(kind,mode='tour'){
 const jet=kind==='f',park=mode==='start',approach=mode==='approach',high=mode==='high'
 const s={kind,mode,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,speed:profiles[kind].cruise,vs:0,slip:0,
  throttle:jet?.36:.5,gear:+!jet,flaps:0,gearDown:!jet,flapDown:false,grounded:park,
  afterburner:false,braking:false,fault:'',stalled:false,travel:0}
 if(park||approach){
    Object.assign(s,{x:jet?(park?-1500:-3220):-900,z:jet?1900:2050,y:park?0:jet?94:53,
       speed:park?0:jet?85:0,throttle:park?0:.39,gearDown:true,gear:jet&&approach?0:1,
       flapDown:jet,flaps:jet&&park?1:0,vs:park?0:jet?-4.3:-3,pitch:jet&&approach?.028:0})
 }
 if(high&&jet)Object.assign(s,{x:-12800,y:11200,z:-150,speed:390,throttle:1})
 return s
}
export function surfaces(s,dt){
 s.gear=step(s.gear,+s.gearDown,dt/2.35)
 s.flaps=step(s.flaps,+s.flapDown,dt/1.45)
}
function fighter(s,i,dt,auto){
 const v=s.speed,ground=s.grounded
 s.afterburner=i.boost&&!i.reduce&&s.throttle>=.999&&!i.brake&&!auto
 s.braking=i.brake||(auto&&ground)
 const limit=topSpeed(s.y),dirt=.64*s.gear+.56*s.flaps
 // Drag rises quadratically. Full dry power is balanced below the afterburner limit.
 const thrust=(s.afterburner?17.08:9.55*s.throttle)
 const drag=(v/limit)**2*(16.8+29*dirt)+(dirt*1.1+.28)*Math.min(1,v/60)
 const loss=(ground?.88:0)+(s.braking?(ground?7.8:3+v*.023):0)
 const acc=thrust-drag-loss-9.81*Math.sin(s.pitch)
 s.speed=auto&&!ground?chase(v,75+Math.min(10,s.y*.15),.5,dt):clamp(v+dt*acc,0,limit*1.015)
 const rotation=82-s.flaps*11
 const steer=ground?clamp(v*.085,0,1)*.55/(1+v*.05):.16
 if(!auto&&Number.isFinite(i.aimYaw)&&!i.bank&&!i.rudder)guideTurn(s,i.aimYaw,dt)
 else{
 s.yaw+=dt*((i.rudder+(ground?i.bank:0))*steer-clamp(Math.tan(s.roll)*16/Math.max(v,75),-.55,.55))
 s.roll=chase(s.roll,ground?0:-i.bank*74*D,2.5,dt)
 }
 const stall=clamp((rotation-2-v)/23,0,1)
 s.stalled=!ground&&stall>.05
 if(ground){
    const rotate=i.pull>0||(!i.pull&&i.aimPitch>.047)
    s.travel+=dt*v
    s.pitch=chase(s.pitch,!s.braking&&rotate&&v>rotation-8?.155:0,4.2,dt)
    if(rotate&&!s.braking&&v>rotation&&s.pitch>.065){s.grounded=false;s.vs=3.4}
    else s.vs=0
 }else if(auto){
    const descent=clamp((s.x+1340)*.05,-94,0)
    s.vs=chase(s.vs,clamp((-descent-s.y)*1.2-(s.y>5?4:1.1),-5.4,-1.05),3,dt)
    s.pitch=chase(s.pitch,s.y<8?.111:.031,1.5,dt)
 }else{
    // Damped pitch makes it possible to trim out of a climb with the keyboard.
    const follow=Number.isFinite(i.aimPitch)&&!i.pull
    if(follow)guidePitch(s,i.aimPitch,dt)
    else s.pitch=i.pull?clamp(s.pitch+i.pull*dt*.427,-.92,1.06):chase(s.pitch,0,.93,dt)
    const sink=s.flaps*s.gear*clamp((.58-s.throttle)*23,0,6)*clamp(s.y/5,.31,1)
    const lift=Math.sin(s.pitch)*v-22*stall-(follow||Number.isFinite(i.aimYaw)?0:(1-Math.cos(s.roll))*9)-sink
    s.vs=chase(s.vs,lift,3.4,dt)
 }
}
function helicopter(s,i,dt,auto,terrain){
 const v=s.speed,max=profiles[s.kind].max
 s.afterburner=false
 const flyByMouse=Number.isFinite(i.speedGoal)
 // W/S are momentary. Taking control of a tour has no such history, so
 // leaving the keys alone preserves cruise or a selected mouse speed.
 if(!auto){
    if(i.pull)s.keyDrive=true
    else if(flyByMouse||v===0)s.keyDrive=false
 }
 const hover=!i.pull&&(flyByMouse?i.speedGoal===0:!!s.keyDrive)
 s.braking=i.brake||hover&&Math.abs(v)>.05
 if(auto){
    s.throttle=s.y>5?.39:.465
    s.vs=chase(s.vs,s.y>5?-3:-.88,3,dt)
 }else{
    const collective=(+i.boost)-(+i.reduce)
    if(i.altitudeHold){
       // Roll on collective promptly on the pad, then progressively in
       // flight. Releasing both keys damps climb without a reverse bobble.
       const target=collective>0?1:collective<0||s.grounded?0:.5
       const response=s.grounded?8:collective?2.65:11
       s.throttle=chase(s.throttle,target,response,dt)
    }
    let lift=(s.throttle-.5)*(s.kind==='z'?26:20)
    if(i.altitudeHold&&!collective)lift=0
    if(i.altitudeHold&&lift<0&&s.y<205){
       const gap=Math.max(0,s.y-terrain.height(s.x,s.z))
       lift=Math.max(lift,-(.82+.37*gap))
    }
    s.vs=chase(s.vs,lift,i.altitudeHold?(collective?3.9:13):2.35,dt)
    if(i.altitudeHold&&!collective&&Math.abs(s.vs)<.001)s.vs=0
 }
 if(s.grounded&&s.throttle>.507)s.grounded=false
 if(s.grounded){
    s.speed=s.slip=s.vs=s.yawRate=0
    if(!auto)s.rollDemand=s.pitchDemand=0
    s.pitch=chase(s.pitch,0,8,dt);s.roll=chase(s.roll,0,8,dt)
    return
 }
 // Ground-referenced speed hold. Lean into acceleration and gently flare
 // under braking instead of pitching in response to speed alone.
 const accel=s.kind==='z'?7.7:6.8
 const goal=clamp(i.brake||hover?0:i.pull?(i.pull<0?max:-12):flyByMouse?i.speedGoal:v,-12,max)
 // Arcade hover assist brakes harder at cruise, tapering through the last
 // few metres. Limit the visible flare separately from the speed change.
 const limit=s.braking?(auto?10:Math.min(32,9+.7*Math.abs(v))):accel
 const drive=clamp((goal-v)*(s.braking?(auto?2.25:4.6):1.36),-limit,limit)
 s.speed=clamp(v+drive*dt,-12,max)
 if(Math.abs(goal-s.speed)<.065)s.speed=goal
 const steer=Number.isFinite(i.aimYaw)&&!i.rudder&&!i.bank
 const maxRate=.83-.45*Math.min(1,Math.abs(v)/max)
 const err=steer?delta(i.aimYaw,s.yaw):0
 const desired=steer?clamp(err*2.28,-maxRate,maxRate):i.rudder*maxRate+i.bank*.33*clamp(Math.abs(v)/13,0,1)
 s.yawRate=chase(s.yawRate||0,desired,5.8,dt)
 let dyaw=s.yawRate*dt
 if(steer&&Math.abs(dyaw)>Math.abs(err)&&dyaw*err>0){dyaw=err;s.yawRate=0}
 s.yaw+=dyaw
 if(auto){
    const lean=-i.bank*.32-clamp(s.yawRate*Math.abs(v)*.024,-.39,.39)
    s.roll=chase(s.roll,clamp(lean,-.49,.49),3.5,dt)
    s.pitch=chase(s.pitch,clamp(-drive*.033-s.speed*.00135,-.32,.26),3,dt)
 }else{
    const lean=-i.bank*.21-clamp(s.yawRate*Math.abs(v)*.017,-.28,.28)
    const tilt=clamp(-drive*.019-s.speed*.001,-.205,.169)
    s.rollDemand=chase(s.rollDemand??s.roll,clamp(lean,-.36,.36),6.2,dt)
    s.pitchDemand=chase(s.pitchDemand??s.pitch,tilt,6.2,dt)
    s.roll=step(s.roll,chase(s.roll,s.rollDemand,4.5,dt),.82*dt)
    s.pitch=step(s.pitch,chase(s.pitch,s.pitchDemand,4.5,dt),.53*dt)
 }
 s.slip=chase(s.slip,i.bank*7*(1-clamp(Math.abs(s.speed)/24,0,1)),3.7,dt)
}
// Preserve the incident velocity and contact point before stopping the
// flight integrator. The wreck animation has its own clock and rigid parts.
export function impact(s,hit,reason){
 const name={tree:'树木',building:'建筑',obstacle:'障碍物',ground:'地面',water:'水面'}
 s.fault=reason||hit.part+'触碰'+(name[hit.kind]||'障碍物')
 const v=s.kind==='f'?Math.sqrt(Math.max(0,s.speed**2-s.vs**2)):s.speed
 s.crash={...hit,vx:v*Math.cos(s.yaw)-s.slip*Math.sin(s.yaw),vy:s.vs,
    vz:-v*Math.sin(s.yaw)-s.slip*Math.cos(s.yaw),speed:Math.hypot(v,s.vs,s.slip||0)}
 s.afterburner=s.stalled=s.braking=false
 s.speed=s.throttle=s.slip=s.vs=0
}
export function sweepFlight(prev,s,terrain){
 if(!terrain.sweep||Math.min(s.y,prev.y)>2100)return false
 const hit=terrain.sweep(prev,s)
 if(!hit)return false
 for(const key of ['x','y','z','roll','pitch'])s[key]=prev[key]+(s[key]-prev[key])*hit.t
 s.yaw=prev.yaw+delta(s.yaw,prev.yaw)*hit.t
 impact(s,hit)
 return true
}
export function stepFlight(s,input,elapsed,terrain){
 if(s.fault)return
 const i={boost:false,reduce:false,brake:false,bank:0,pull:0,rudder:0,...input}
 const auto=s.mode==='approach',jet=s.kind==='f'
 for(let left=elapsed;left>1e-8;){
    const dt=Math.min(1/90,left)
    left-=dt
    const prev=terrain.sweep&&s.y<2120?{x:s.x,y:s.y,z:s.z,yaw:s.yaw,roll:s.roll,pitch:s.pitch,
       kind:s.kind,gear:s.gear,grounded:s.grounded}:null
    if(!auto&&(jet||!i.altitudeHold))s.throttle=clamp(s.throttle+((+i.boost)-(+i.reduce))*dt*(jet?.62:.47),0,1)
    if(s.grounded&&jet)s.gearDown=true
    surfaces(s,dt)
    if(jet)fighter(s,i,dt,auto)
    else helicopter(s,i,dt,auto,terrain)
    const v=jet?Math.sqrt(Math.max(0,s.speed**2-s.vs**2)):s.speed
    s.x+=(v*Math.cos(s.yaw)-s.slip*Math.sin(s.yaw))*dt
    s.z-=(v*Math.sin(s.yaw)+s.slip*Math.cos(s.yaw))*dt
    s.y+=s.vs*dt
    if(s.y>=profiles[s.kind].maxAlt){s.y=profiles[s.kind].maxAlt;s.vs=Math.min(0,s.vs);s.pitch=Math.min(0,s.pitch)}
    if(prev&&sweepFlight(prev,s,terrain))return
    if(Math.hypot(s.x,s.z)>73500)s.fault='已到练习空域边界'
    if(s.y<2100){
       const floor=(terrain.ground||terrain.height)(s.x,s.z)
       if(s.y<=floor+.0001||s.grounded){
          if(jet&&!onRunway(s.x,s.z))s.fault='已离开跑道'
          else if(jet&&s.gear<.999)s.fault='起落架未放妥'
          else if(!jet&&!onPad(s.x,s.z)&&!terrain.safe(s.x,s.z))s.fault='此处无法安全落地'
          else if(!s.grounded&&(s.vs<-(jet?7:4.5)||Math.abs(s.roll)>.24||s.pitch<-.17||Math.abs(v)>(jet?125:8)))s.fault='接地过快或姿态不稳'
          s.y=floor
          if(s.fault&&s.fault!=='已到练习空域边界'){
             // A gentle touchdown in an out-of-bounds zone is a training
             // error. It must not produce a violent impact at rest.
             const hard=Math.abs(v)>(jet?20:8)||s.vs<-(jet?7:4.5)||Math.abs(s.roll)>.24||s.pitch<-.17
             if(hard){
                const site=terrain.isWater?.(s.x,s.z)?'water':'ground'
                impact(s,{kind:site,x:s.x,y:floor,z:s.z,nx:0,ny:1,nz:0,t:1,
                   part:jet&&s.gear<.999?'机腹':jet?'起落架':'机体'},s.fault)
                return
             }
          }
          s.vs=0;s.grounded=true;s.stalled=false
          if(!jet&&!i.boost)s.throttle=Math.min(.5,s.throttle)
          if(auto)s.throttle=0
       }
    }
    if(s.fault){s.afterburner=false;return}
 }
}
