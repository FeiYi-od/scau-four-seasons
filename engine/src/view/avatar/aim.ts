// SPDX-License-Identifier: MIT
// Input angles and returned orientations are relative to the body, never the
// orbiting camera. Keep this sampler independent of skeleton and renderer.
export interface AimInput {
  yaw:number
  looking:number
  pitch:number
  time:number
  dt:number
  support:'free'|'ride'|'sit'|'carry'|'phone'
  onFoot?:boolean
  /** Compatibility with samplers that only send a cue while walking. */
  walking?:boolean
}
export type Aim={
  basis:number;target:number;shoulders:number;head:number;pitch:number;
  eyeX:number;eyeY:number;blink:number
  motion?:{head:number;chest:number;tilt:number;attention:number}
}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(x,b))
const ease=(x:number)=>clamp(x,0,1)**2*(3-2*clamp(x,0,1))
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
function blink(time:number){
  // Asymmetric lid travel. Three irregular blinks and an occasional double
  // blink; sampling the same point in a replay always gives the same result.
  const t=time%16.8
  const local=t<4?t-2.34:t<10?t-7.28:t<12.3?t-12.06:t-12.51
  return local>=0&&local<.185?ease(local/.068)-ease((local-.068)/.117):0
}

export function sampleAim(f:AimInput,last?:Aim):Aim{
  const {pitch,time,dt,yaw,support}=f
  const ride=support==='ride',sit=support==='sit',carry=support==='carry'
  const step=last?wrap(yaw-last.basis):0
  // Crossing the rear meridian must not whip a seated neck from one end
  // stop to the other. Change sides after the view returns into reach.
  let target=wrap(f.looking)
  if(last&&Math.abs(target)>2.7&&Math.abs(last.target)>2.6&&last.target*target<0)
    target=Math.sign(last.target)*Math.abs(target)
  const angle=Math.abs(target)
  const spineLimit=ride?.108:carry?.128:sit?.41:.49
  const shoulderTarget=clamp(target*(.041+.302*ease((angle-.075)/.92)),-spineLimit,spineLimit)
  const neckLimit=ride?.98:1.08
  const goal=clamp(target*.865,shoulderTarget-neckLimit,shoulderTarget+neckLimit)
  // Damp against a fixed world heading when the feet turn under the gaze.
  // A large basis discontinuity is a relocation or a new host.
  const reset=!last||Math.abs(step)>.75
  function follow(current:number,desired:number,response:number,rate:number){
    const delta=(desired-current)*(1-Math.exp(-response*dt))
    return reset?desired:current+clamp(delta,-rate*dt,rate*dt)
  }
  // A course change under load can arrive in one tick. Integrate the
  // critically damped response in closed form, preserving world angular
  // velocity as the pelvis turns. Do not delay the eyes or active aiming.
  const weight=ease(angle/.24)
  const attention=reset?weight:last.motion?.attention??ease(Math.abs(last.target)/.24)
  // Keep velocity as a stride stops or starts. An idle reversal first
  // redirects the eyes while the head and ribcage finish decelerating.
  const motion=(f.onFoot??f.walking)&&support==='free'?{
    head:0,chest:0,tilt:0,attention:attention+(weight-attention)*(1-Math.exp(-12*dt))
  }:undefined
  function turn(key:'head'|'chest'|'tilt',from:number,to:number,response:number,limit:number){
    if(!motion||reset)return to
    const v=last?.motion?.[key]??0
    const u=response*dt,e=Math.exp(-u),error=to-from
    motion[key]=clamp((v*(1-u)+response*u*error)*e,-limit,limit)
    return from+clamp(error*(1-(1+u)*e)+v*dt*e,-limit*dt,limit*dt)
  }
  const across=(last?.shoulders??0)-step*.28,view=(last?.head??0)-step
  const shoulders=clamp(motion?turn('chest',across,shoulderTarget,13,3.9):follow(across,shoulderTarget,9.5,3.9),-spineLimit,spineLimit)
  const head=clamp(motion?turn('head',view,goal,19,8.1):follow(view,goal,17,6.7),shoulders-neckLimit,shoulders+neckLimit)
  const angleY=clamp(.69*pitch,-.573,.51)
  const vertical=motion?turn('tilt',last?.pitch??0,angleY,19,5.4):follow(last?.pitch??0,angleY,16,5.4)
  const eyeX=follow(last?.eyeX??0,clamp(target-head,-.302,.302),43,12)
  const eyeY=follow(last?.eyeY??0,clamp(pitch-vertical,-.16,.16),39,9)
  return {basis:yaw,target,shoulders,head,pitch:vertical,eyeX,eyeY,blink:blink(time),motion}
}
