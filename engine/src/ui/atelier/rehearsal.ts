// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import type {AvatarFrame} from '../../view/avatar'
import type {Point} from '../../view/avatar/geometry'

export const clips={idle:'待机',speak:'交谈',turn:'转头点头',walk:'步行',pose:'定格',blink:'闭眼',run:'跑步',
  crouch:'蹲走',pivot:'转身',bench:'坐下起身',bike:'骑乘上下车',driver:'进出驾驶座',carry:'抱球',phone:'掏手机',flight:'飞索落地'}
export type Motion=keyof typeof clips
export const duration=240
export const timed=(key:Motion)=>!['idle','pose','blink','speak'].includes(key)
const clamp=(n:number)=>Math.min(1,Math.max(0,n))
const ease=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}
export function phaseLabel(key:Motion,i:number){
  const t=i/duration
  if(key==='pivot')return t<.045?'预备':t<.39?'迈步':t<.545?'站稳':t<.89?'转回':'归位'
  if(key==='turn')return t<.245?'左看':t<.465?'右看':t<.55?'回正':t<.752?'低头':t<.937?'抬头':'回正'
  if(key==='flight')return t<.10?'起跳':t<.35?'牵引':t<.56?'换手':t<.74?'松索':t<.88?'落地':'回稳'
  if(key==='driver'||key==='bike'||key==='bench')return t<.18?'移重':t<.4?'入座':t<.6?'坐稳':t<.82?'起身':'站稳'
  if(key==='phone')return t<.29?'取出':t<.72?'查看':'收起'
  return clips[key]
}

/** Local rehearsal supplies exactly the contacts consumed by the world
 * controller. The four-second loop includes entry, dwell and exit. */
export function motionFrame(key:Motion,i:number,side:-1|1=-1):AvatarFrame{
  const t=i/duration,wave=t*Math.PI*2,dt=1/60,time=6+i*dt
  const f:AvatarFrame={action:'free',dt,time,grounded:true,vertical:0,speed:0,strafe:0,charge:0,
    release:0,steer:0,pitch:0,looking:0,carry:null,ride:null,held:null}
  const u=clamp(Math.min(t,1-t)/.4),dock=ease(u)
  if(key==='turn'){
    // Feed the same gaze targets as free look. Hold near the extremes
    // long enough to inspect a jaw, ear or collar at normal playback.
    const sweep=(a:number,b:number,c:number,d:number)=>ease((t-a)/(b-a))-ease((t-c)/(d-c))
    f.looking=.94*(sweep(.02,.14,.177,.308)-sweep(.177,.308,.41,.525))
    f.pitch=-.55*sweep(.538,.648,.687,.81)+.39*sweep(.704,.825,.863,.963)
  }else if(key==='walk'||key==='run'||key==='crouch'){
    f.speed=key==='run'?5.12:key==='walk'?1.46:1.08
    if(key==='crouch')f.crouch=ease(Math.min(t,1-t)/.16)
  }else if(key==='bench'){
    f.action='sit';f.side=side;f.contact=dock
    f.sitting={height:.455,depth:.421,yaw:0}
    f.transfer={stage:u,via:[0,0,-.53*dock],dock:[0,0,.53*(1-dock)]}
  }else if(key==='bike'){
    const x=.804*side*(1-dock)
    const p=(x0:number,y:number,z:number):Point=>[x0-x,y,z]
    f.action='ride';f.side=side;f.contact=dock;f.still=1-ease((Math.min(t,1-t)-.355)/.099)
    f.transfer={stage:u,gear:1,via:p(.804*side,0,0),dock:p(0,0,0)}
    f.ride={seat:[0,.7758,0],leftGrip:p(-.249,1.023,-.513),rightGrip:p(.249,1.023,-.513),
      leftRest:p(-.103,.214,-.316),rightRest:p(.103,.214,-.316)}
  }else if(key==='driver'){
    // A door, sill and footwell in the actor's moving frame. Mirror the
    // complete buck, including floor contacts, for a right-hand entry.
    const phase=u*.65+.19
    const turn=ease((phase+.14)/.42)*(1-ease((phase-.54)/.38))
    const yaw=side*(1.31*(1-ease(1.65*phase))+Math.PI*.5*turn)
    const inv=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-yaw)
    const x=side*1.118*(1-dock),z=.405*(1-dock)
    const p=(a:number,b:number,c:number):Point=>new Vector3(a-x,b,c-z).applyQuaternion(inv).toArray()
    f.action='ride';f.side=side;f.contact=dock;f.still=0;f.yaw=yaw
    f.transfer={stage:u,gear:0,via:p(side*1.118,0,.405),dock:p(0,0,0)}
    f.ride={seat:[0,.405,0],leftGrip:p(-.169,.794,-.483),rightGrip:p(.169,.794,-.483),
      leftRest:p(-.123,.244,-.571),rightRest:p(.123,.244,-.571),
      cabin:{lowSeat:true,steps:[p(side*.363,.239,-.158)],door:{rotation:inv,
        seat:new Vector3(...p(0,.405,0)),opening:{span:0,edge:.262,clear:.989}}}}
  }else if(key==='carry'){
    f.action='carry';f.held={round:true,halfWidth:.122}
    f.carry=[.045*Math.sin(wave),1.075+.28*dock,-.373-.046*Math.sin(wave)**2]
  }else if(key==='phone'){
    f.action='phone';f.handset=ease((Math.min(t,1-t)-.075)/.211)
  }else if(key==='flight'){
    const air=clamp((t-.087)/.767)
    f.grounded=air===0||air===1
    if(!f.grounded){
      f.speed=9.5;f.vertical=10.8*Math.cos(air*Math.PI)
      f.flight={bank:.56*Math.sin(wave),seconds:air*3.068,brace:ease((air-.848)/.152)}
      if(t<.578){
        const left={hand:'left' as const,aim:[-5,8,-4] as Point,elapsed:t*4,tension:24}
        const right={hand:'right' as const,aim:[6,6,-7] as Point,elapsed:(t-.304)*4,tension:26}
        f.line=t<.304?left:t<.417?{...left,other:right}:right
      }
    }
  }
  return f
}
