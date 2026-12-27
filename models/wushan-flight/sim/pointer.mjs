// SPDX-License-Identifier: MIT
// Mouse flight director. Input changes a direction in world space. The error
// from the nose shrinks to zero even with a stationary, off-centre mouse.
const rad=Math.PI/180
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
export function delta(a,b){
 return Math.atan2(Math.sin(a-b),Math.cos(a-b))
}
export class FlightPointer {
 constructor(){this.reset()}
 reset(m={}){
    this.speedGoal=m.speed||0;this.yaw=m.yaw||0;this.pitch=0;this.rawPitch=0
    this.active=false;this.vertical=false;this.horizontal=false
    this.pendingX=this.pendingY=0
 }
 level(m){this.reset(m);this.active=this.horizontal=this.vertical=true}
 // Capture the jet's nose, including a climb or dive, rather than its
 // previous mouse target. The existing director rolls out of the turn.
 holdDirection(m){
    this.level(m)
    this.pitch=this.rawPitch=m.pitch
 }
 point(dx,dy,h,zoom,m){
    if(!dx&&!dy)return
    if(m.kind!=='f'){
       // Integrate each helicopter axis before rejecting jitter. Opposite
       // one-pixel moves cancel, while a slow deliberate drag still adds up.
       this.pendingX+=dx;this.pendingY+=dy
       dx=Math.abs(this.pendingX)>1?this.pendingX:0
       dy=Math.abs(this.pendingY)>1?this.pendingY:0
       if(!dx&&!dy)return
       if(dx)this.pendingX=0
       if(dy)this.pendingY=0
       if(!this.active){this.yaw=m.yaw;this.speedGoal=m.speed}
    }else if(!this.active)this.reset(m)
    this.active=true
    const scale=clamp(850/Math.max(480,h),.60,1.5)*clamp(zoom,.4,1.3)
    if(dx){
       this.horizontal=true
       const old=delta(this.yaw,m.yaw)
       this.yaw=m.yaw+clamp(old-dx*.00168*scale,-76*rad,76*rad)
    }
    if(m.kind!=='f'){
       if(dy){
          if(!this.vertical)this.speedGoal=m.speed
          const max=m.kind==='z'?84:61
          this.speedGoal=clamp(this.speedGoal-dy*max*.0034*scale,-12,max)
          this.vertical=true
       }
       return
    }
    if(dy){
       if(!this.vertical)this.rawPitch=m.grounded?0:m.pitch
       this.vertical=true
       this.rawPitch=clamp(this.rawPitch-dy*.00102*scale,-49*rad,57*rad)
       this.pitch=Math.abs(this.rawPitch)<.82*rad?0:this.rawPitch
    }
 }
 // A keyboard input takes over its own axis. Do not turn back to an
 // obsolete direction when the player lets go.
 controls(m,i){
    if(i.bank||i.rudder){this.horizontal=false;this.pendingX=0}
    if(i.pull||i.brake){this.vertical=false;this.pendingY=0}
    if(!this.horizontal)this.yaw=m.yaw
    if(!this.vertical)this.rawPitch=this.pitch=m.pitch
    if(!this.horizontal&&!this.vertical)this.active=false
    if(this.horizontal)i.aimYaw=this.yaw
    if(m.kind==='f'){
       if(this.vertical)i.aimPitch=this.pitch
    }else if(this.vertical)i.speedGoal=this.speedGoal
 }
}
export function guideTurn(s,target,dt){
 const err=delta(target,s.yaw),v=s.speed
 if(s.grounded){
    const rate=clamp(v/18,0,1)*.16/(1+.042*v)
    const steering=Math.abs(err)<.4*rad?0:clamp(err*1.8,-rate,rate)
    s.yaw+=steering*dt
    s.roll*=Math.exp(-6*dt)
    return
 }
 // Bank into the turn, soften the bank near the selected heading and limit
 // the rate with airspeed. Never overshoot on the last substep.
 const maxRate=clamp(75/Math.max(100,v),.136,.55)
 const goal=clamp(2.1*err,-maxRate,maxRate)
 const bank=clamp(-Math.atan(goal*Math.max(v,100)/27),-Math.min(1.14,4.4*Math.abs(err)),Math.min(1.14,4.4*Math.abs(err)))
 s.roll+=(bank-s.roll)*(1-Math.exp(-5.8*dt))
 const coordinated=clamp(-Math.tan(s.roll)*27/Math.max(100,v),-maxRate,maxRate)
 const rate=.2*goal+.8*coordinated
 s.yaw+=Math.sign(err)*clamp(Math.sign(err)*rate*dt,0,Math.abs(err))
}
export function guidePitch(s,target,dt){
 const rate=clamp(85/Math.max(120,s.speed),.28,.68)
 const demand=s.y>=15499?Math.min(0,target):target
 const e=demand-s.pitch
 s.pitch+=clamp(e*(1-Math.exp(-4.9*dt)),-rate*dt,rate*dt)
}
