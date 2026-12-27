// SPDX-License-Identifier: MIT
// Helicopter-only flight director. World positions and rates are in metres and seconds.
import {route,sites,tourLength,closest} from './campus.js'
import {delta} from './pointer.mjs'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const ease=(a,b,k,dt)=>a+(b-a)*-Math.expm1(-k*dt)
const step=(x,y,d)=>x+clamp(y-x,-d,d)
const wrap=u=>u-Math.floor(u)
const point=u=>route.getPointAt(wrap(u))
const heading=(u,d=18)=>{
 const a=point(u-d/tourLength),b=point(u+d/tourLength)
 return Math.atan2(a.z-b.z,b.x-a.x)
}
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)
// Limit speed BEFORE bends. Both aircraft use the same sight points.
const samples=720
const profile=Array.from({length:samples},(_,i)=>{
 const u=i/samples,p=point(u)
 let nearest=Infinity
 for(const [,x,z] of sites)nearest=Math.min(nearest,Math.hypot(x-p.x,z-p.z))
 const curvature=Math.abs(delta(heading(u+32/tourLength),heading(u-32/tourLength)))/64
 return Math.min(15+Math.max(0,nearest-55)*.13,Math.sqrt(4.3/Math.max(.001,curvature)),45)
})
for(let i=samples*2-1;i>=0;i--){
 const next=profile[(i+1)%samples]
 profile[i%samples]=Math.min(profile[i%samples],Math.sqrt(next*next+5*tourLength/samples))
}
function speedAt(u){
 const x=wrap(u)*samples,i=Math.floor(x)
 return profile[i]+(profile[(i+1)%samples]-profile[i])*(x-i)
}
export function director(m,terrain){
 const z=m.kind==='z',cruise=z?45:37
 let u=.989,stage='route',target=null,slower=false
 const stageLabel={route:'环校巡飞',brake:'平稳减速',climb:'爬升净空',align:'对准航向',fly:'飞往',hold:'定点悬停',join:'汇入环线'}
 function place(){
    const p=point(u)
    Object.assign(m,{x:p.x,y:p.y,z:p.z,yaw:heading(u),speed:Math.min(cruise,speedAt(u)),vs:0})
 }
 function command(goal){
    // Keep the current transform, even if the new target is behind the pilot.
    target=goal?{...goal,alt:Math.max(115,terrain.height(goal.x,goal.z)+70)}:null
    stage='brake'
    Object.assign(m,{mode:'tour',braking:false,stalled:false,afterburner:false,keyDrive:false})
 }
 function altitude(h,dt){
    const diff=h-m.y,vs=clamp(diff*.78,-6.2,z?9:7.8)
    m.vs=step(m.vs,vs,dt*4.8)
    m.y=Math.max(terrain.height(m.x,m.z),m.y+m.vs*dt)
    if(Math.abs(diff)<.015&&Math.abs(m.vs)<.03){m.y=h;m.vs=0}
 }
 function turn(a,dt){
    const err=delta(a,m.yaw)
    m.yaw+=clamp(err*-Math.expm1(-2.1*dt),-dt*.57,dt*.57)
 }
 function tick(dt){
   const before=m.yaw,v=m.speed
   if(stage==='route'){
     const demand=Math.min(cruise,speedAt(u))*(slower?.58:1)
     m.speed=step(v,demand,(v>demand?3.4:2.25)*dt)
     u=wrap(u+(v+m.speed)*dt*.5/tourLength)
     const p=point(u)
     m.x=p.x;m.z=p.z
     turn(heading(u+(m.speed*.44)/tourLength),dt)
     altitude(point(u+m.speed*1.25/tourLength).y,dt)
   }else if(stage==='brake'){
     m.speed=step(v,0,dt*9)
     m.x+=Math.cos(m.yaw)*m.speed*dt;m.z-=Math.sin(m.yaw)*m.speed*dt
     const floor=terrain.height(m.x,m.z)
     const escape=m.y<floor+35&&Math.abs(m.speed)>.2
     m.vs=step(m.vs,escape?8:0,dt*7)
     m.y=Math.max(floor,m.y+m.vs*dt)
     if(!m.speed){
       if(!target){
          u=closest(m.x,m.z)
          const p=point(u)
          target={x:p.x,z:p.z,alt:p.y,join:true,name:'环校航线'}
       }
       stage='climb'
     }
   }else if(stage==='join'){
     turn(heading(u),dt);altitude(target.alt,dt)
     if(Math.abs(delta(heading(u),m.yaw))<.009&&Math.abs(m.y-target.alt)<.12){
        stage='route';target=null
     }
   }else if(stage==='hold'){
     altitude(target.alt,dt)
   }else{
     const d=distance(m,target),a=Math.atan2(m.z-target.z,target.x-m.x)
     const height=target.alt+(Math.max(150,target.alt)-target.alt)*clamp((d-10)/225,0,1)
     altitude(height,dt)
     if(d>.05)turn(a,dt)
     if(stage==='climb'&&m.y>Math.min(126,height-2))stage='align'
     if(stage==='align'&&(d<=.05||Math.abs(delta(a,m.yaw))<.048))stage='fly'
     if(stage==='fly'){
       const maxSpeed=d>3200?(z?68:52):cruise
       const goal=Math.min(maxSpeed,Math.sqrt(7*d),d*1.1)
       m.speed=step(v,goal,(v>goal?4.1:3.3)*dt)
       const k=Math.min(1,m.speed*dt/Math.max(.0001,d))
       m.x+=(target.x-m.x)*k;m.z+=(target.z-m.z)*k
       if(d<.04&&m.speed<.24){
         m.x=target.x;m.z=target.z;m.speed=0
         if(Math.abs(m.y-target.alt)<.3&&Math.abs(m.vs)<.4)stage=target.join?'join':'hold'
       }
     }
   }
   m.grounded=false;m.slip=0;m.yawRate=delta(m.yaw,before)/dt
   const acc=(m.speed-v)/dt
   m.pitch=ease(m.pitch,clamp(-.017*acc-.001*m.speed,-.14,.16),2.6,dt)
   m.roll=ease(m.roll,clamp(-Math.atan(m.yawRate*m.speed/16),-.27,.27),2.8,dt)
   m.throttle=ease(m.throttle,clamp(.5+m.vs*.033+Math.abs(m.speed)*.0016+acc*.012,.22,.95),3,dt)
 }
 return {
   place,command,get stage(){return stage},get target(){return target},
   get slow(){return slower},set slow(value){slower=value},
   get label(){
     if(stage==='route')return slower?'慢速观景':'环校巡飞'
     if(!target)return stageLabel[stage]
     const tag=stage==='hold'?target.name:Math.round(distance(m,target))+' m'
     return stage==='fly'?'飞往'+target.name+' · '+tag:stageLabel[stage]+' · '+tag
   },
   update(dt){for(let t=dt;t>1e-8;t-=1/45)tick(Math.min(t,1/45))}
 }
}
