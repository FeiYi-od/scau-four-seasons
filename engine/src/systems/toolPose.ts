// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import {clamp,euler,yawQ} from '../kernel/math'
import {composeQ,type HandPose} from './handPose'

export type DeviceKind='camera'|'blaster'|'prop'
const mix=(x:number,y:number,t:number)=>x+(y-x)*t

/** Neutral stance in the chest's yaw frame (+Y up, -Z front). Pitch
 * belongs to the optical axis, not to the torso. Forearms fold at the
 * extremes to keep both contact points within reach of their shoulders.
 * The collision solver still has the last word on the real pose. */
export function handheldPose(tool:DeviceKind,pitch:number,phase:number,progress:number,crouch=0):HandPose{
  const h=clamp(progress),t=h*h*(3-2*h),a=clamp(pitch,-1.25,1.12)
  const x=Math.max(0,phase),tap=Math.sin(clamp(x/.145)*Math.PI)*Math.exp(-4*x)
  const s=Math.sin(a),c=Math.cos(a),low=clamp(crouch)
  if(tool==='camera'){
    // A crouch brings the face forward and down as the spine flexes.
    // Reach out over the knees at a low angle. The optical axis stays
    // independent of that motion, including part-way through the lift.
    const p:Vec=[mix(.065,.023,t),mix(1.19+s*.049,1.55+s*.218,t)-tap*.002-low*(.476+t*(.087-.026*s)),
      mix(-.428,-.215-c*.085,t)+tap*.002-low*t*(.038-.042*s+.056*(1-low))]
    return {p,q:composeQ(yawQ(.064*(1-t)),euler([mix(-.172+a*.22,a,t),0,-.083*(1-t)]))}
  }
  const down=t*Math.min(0,s)**4
  const p:Vec=[mix(.278,.19,t),mix(1.147,1.395,t)+s*mix(.264,.295,t)+tap*.01-low*(.476+.044*t)-.029*down,
    -(.335+.18*c+.034*t)+tap*.029+.019*down]
  return {p,q:composeQ(yawQ(.02+.018*(1-t)),euler([a*mix(.68,1,t)+tap*.072,0,-.077*(1-t)]))}
}

const ease=(v:number)=>{const p=clamp(v);return p*p*(3-2*p)}
/** The prop owns its grip, slide and rest/sight centre. Apply the chosen
 * hand, focus, body flexion, spring return and refill arc only once. */
export function carryPose(e:Entity,side:'left'|'right',pair:boolean,pitch:number,phase:number,
  progress:number,crouch:number,exchange=0,handoff?:{progress:number}):HandPose{
  const kind=e.grip!.tool as DeviceKind
  if(kind==='camera')return handheldPose(kind,pitch,phase,progress,crouch)
  const g=e.grip!.handling,long=g?.stance==='long',left=side==='left',sign=left?-1:1
  const t=ease(progress),angle=clamp(pitch,-1.25,1.12),s=Math.sin(angle),c=Math.cos(angle)
  const toy=kind==='blaster',pull=ease(exchange/.3)-ease((exchange-.818)/.182)
  const age=clamp(phase/(long?.175:.145)),tap=toy?Math.sin(age*Math.PI)*Math.exp(-age*.87):0
  const rest:Vec=g?.carry??(long?[.068,1.26,-.515]:pair?[.254,1.178,-.504]:[.278,1.147,-.515])
  const aim:Vec=g?.sight??(long?[.079,1.343,-.524]:pair?[.213,1.395,-.535]:[.19,1.395,-.549])
  // Pivot near the shoulder. Keep long props far enough ahead of the
  // chest that the rear pad cannot strike the eye at a low elevation.
  const reach=long?.197:mix(.264,.295,t),down=t*Math.min(0,s)**4
  const x=mix(rest[0],aim[0],t)
  const flex=long?crouch*.023*(1-t)*Math.max(0,s):0
  // In a relaxed two-hand carry the muzzle hangs below the support
  // hand. Aiming still ends on the same physical sightline.
  const tilt=long?mix(-.44+angle*.26,angle,t):angle*mix(.68,1,t)
  const y=mix(rest[1]-(long?.052:0),aim[1],t)+s*reach+tap*(long?.015:.01)-.029*down-flex-(long?crouch*t*.036:0)
  const z=mix(rest[2],aim[2],t)+(long?.197:.18)*(1-(long?Math.cos(tilt):c))+
    tap*(long?.044:.029)+.019*down-flex-(long?.06*down*crouch:0)
  const p:Vec=[sign*mix(x,long?.105:pair?.26:.097,pull),
    mix(y,long?1.305:pair?1.255:1.32,pull)-crouch*(.476+.044*t),
    mix(z,long?-.525:pair?-.415:-.396,pull)]
  const bank=long?-.084:pair?-.116:-.077
  const yaw=long?mix(.115,.009,t):mix(.038,pair?.024:.02,t)
  const pass=handoff?ease(Math.min(handoff.progress,1-handoff.progress)/.42):0
  if(pass){
    p[0]*=1-pass;p[1]=mix(p[1],1.245-.47*crouch,pass);p[2]=mix(p[2],-.43,pass)
  }
  return {p,q:composeQ(yawQ(sign*mix(yaw,long?.048:.13,pull)*(1-pass)),
    euler([mix(mix(tilt+tap*(long?.086:.072),long?.12:.315,pull),.04,pass),0,
      sign*mix(bank*(1-t),long?-.345:pair?.275:-.41,pull)*(1-pass)]))}
}
