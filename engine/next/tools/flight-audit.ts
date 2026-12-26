// SPDX-License-Identifier: MIT
// Replay the same real, level approach twice. In the first pass forbid
// help from the hands. Only a direct, unobstructed landing on both feet
// is a witness that a vault was unnecessary. The second pass uses the
// ordinary player request, with exactly the same run-up and time step.
import {Game,Person} from '../src/sim'
import {pace} from '../src/locomotion'
import {off,type P} from '../src/ground'

export function arcSurvey(game:Game){
 const g=game.g
 type Case={id:string,gap:number,angle:number,rise:number,start:number[],landing:number[],route?:string,
   result:'clear'|'assisted'|'missed',events:string[],measured?:{clear:boolean,landing:number[]}}
 const cases:Case[]=[]
 let attempts=0
 const foot=(v:P)=>[v.x,v.y,v.z].map(n=>+n.toFixed(4))
 function stable(v:P,yaw:number){
   if(!g.safe(v,1.57))return false
   for(const side of [-.11,.11])for(const length of [-.125,.135]){
     const p=off(v,yaw,side,length)
     if(Math.abs(g.floor(p.x,p.z,v.y+.076,.153)-v.y)>.073)return false
   }
   return true
 }
 function check(id:string,lip:P,yaw:number,rise:number){
   if(rise<.29||rise>.96)return
   for(const [gap,tilt] of [[1.45,0],[1.8,0],[2.15,0],[2.43,0],[2.19,-.34],[2.19,.34]]){
     const angle=yaw+tilt,sin=Math.sin(angle),cos=Math.cos(angle)
     const start={...off(lip,angle,0,-gap),y:lip.y-rise}
     const y=g.floor(start.x,start.z,start.y+.17,.33)
     if(Math.abs(y-start.y)>.092)continue
     start.y=y
     if(!stable(start,angle))continue
     attempts++
     function run(help:boolean){
       const a=game.p=new Person(0,start.x,start.z,angle)
       a.y=y;a.last=a.point()
       a.intent.vx=a.vx=sin*pace.run;a.intent.vz=a.vz=cos*pace.run;a.speed=pace.run
       if(help)a.request=.16

       game.events=[];game.tick=0
       let flight=false
       for(let j=0;j<95;j++){
         if(!help){
           // The ordinary request is consumed *after* the prepare step.
           // Its first frame is on the ground and does not advance the clock.
           if(j===1){a.prepare=.001;a.windup=pace.leap}
           a.canCatch=false
         }
         game.tick++
         game.walk(a,a.intent)
         if(a.climb)return {route:a.climb.kind,edge:foot(a.climb.edge),tick:j,clear:false,landing:foot(a)}
         if(!a.grounded)flight=true
         if(flight&&a.grounded){
           const beyond=(a.x-lip.x)*Math.sin(yaw)+(a.z-lip.z)*Math.cos(yaw)
           return {clear:beyond>.173&&stable(a,angle),landing:foot(a)}
         }
         if(!help){
           // Do not count an impact followed by a scrape along the lip.
           const length=(j+1)*pace.run/60
           if(Math.hypot(a.x-start.x-length*sin,a.z-start.z-length*cos)>.018)return
           if(!flight&&Math.abs(a.y-y)>.092)return
         }
       }
     }
     const reference=run(false)
     if(!reference?.clear)continue
     const second=run(true)
     cases.push({id,gap,angle:+angle.toFixed(6),rise:+rise.toFixed(3),start:foot(start),landing:reference.landing,route:second?.route,
       result:second?.clear?'clear':second?.route?'assisted':'missed',events:game.events.map(e=>e.name),measured:second})
   }
 }
 function summary(){
   const blocked=cases.filter(r=>r.result!=='clear')
   return {attempts,clearWitnesses:cases.length,assisted:blocked.filter(r=>r.route).length,missed:blocked.filter(r=>!r.route).length,
     lips:new Set(cases.map(r=>r.id)).size,cases}
 }
 return {check,summary}
}
