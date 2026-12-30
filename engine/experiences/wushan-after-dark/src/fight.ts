import {Vector3} from 'three'
import {HZ} from 'ws/kernel/protocol'
import {wave,plane,look,forward,right,delta,dot,vadd} from 'ws/kernel/math'
import {advance,visible,face} from 'ws/systems/community/motion'
import {feet} from 'ws/systems/community/bound'
import {residentEntry} from 'ws/systems/melee'
import {CONTACT_TICKS,PUNCH_TICKS,PUNCH_HIT,strikePose,toWorld,strikeRadius,smooth} from 'ws/systems/strike'
import {reactPose} from 'ws/view/avatar/reaction'
import {withDigits} from 'ws/view/ragdoll'
import {refreshFit} from 'ws/view/atelier/frameRig'
import {ContactSurface} from 'ws/view/avatar/contactSurface'

export const enemy='night.stranger'
const R=strikeRadius('punch')
const ease=x=>Math.min(1,Math.max(0,x))

export function duel(w,view,models,phase,onHit,onSwing){
 const {man,hero,pose}=models
 let a=w.actor,m=w.state.social.people[enemy]
 const player=withDigits({root:hero.root,rig:hero.rig}),cloth=new ContactSurface()
 let next=0,attack=-999,side=1,stop,spot,impact,guard=0
 const now=()=>w.state.tick
 const active=()=>['fight','down','won'].includes(phase())
 const swing=t=>({kind:'punch',side,phase:ease((t-attack)/PUNCH_TICKS),stop,surface:spot})
 function start(p,initialYaw){
   m.p=[...p];m.v=[0,0,0];m.yaw=initialYaw??look(p,a.p);delete m.impact
   w.physics.warp(enemy,m.p)
   view.neighbours.nightRig=withDigits({root:man.root,rig:man.rig})
   attack=-999;guard=0;next=now()+HZ*1.16
 }
 // Limit only the inward component before the ordinary swept controller.
 // Preserve circling, backward steps, support tests and collision with the bus.
 w.nightSpacing=d=>{
   if(!active()||Math.abs(m.p[1]-a.p[1])>1.7)return
   const t=now(),p=feet(m,t),sep=plane(a.p,p)
   if(sep>1.35||sep<.001)return
   const n=forward(look(a.p,p))
   const gap=phase()==='won'?1.03:.927
   const excess=Math.min(Math.max(0,dot(d,n)),Math.max(0,dot(d,n)+gap-sep))
   d[0]-=n[0]*excess;d[2]-=n[2]*excess
 }
 function step(){
   const t=now(),d=plane(a.p,m.p),age=t-attack
   if(m.impact){m.v=[0,0,0];attack=-999;next=Math.max(next,t+40);return}
   if(age>=PUNCH_TICKS){
     face(m,a.p,7.4)
     if(d>.958)advance(w,enemy,m,a.p,Math.min(d>3?3.2:1.65,(d-.935)*9),{run:d>3,face:false})
     else m.v=[0,0,0]
     if(t>=next&&d<.988&&Math.abs(wave(m.yaw-look(m.p,a.p)))<.18){
       attack=t;side=-side;next=t+137;spot=stop=undefined;m.v=[0,0,0];onSwing()
     }
     return
   }
   if(age<=4||age>PUNCH_HIT||stop!==undefined)return
   const point=u=>toWorld(m.p,m.yaw,strikePose(swing(u)).point)
   const from=point(t-1),to=point(t),dir=forward(m.yaw)
   const u=residentEntry(delta(from,a.p),delta(to,from),a.facing?.yaw??a.yaw,1,.35*(a.stance?.phase??0),R+.018)
   if(!(u>=0&&u<=1)||!visible(w,vadd(m.p,[0,1.29,0]),to,[enemy,'player'],R))return
   stop=age-1+u
   const pos=vadd(from,delta(to,from),u)
   hero.root.updateMatrixWorld(true)
   const dist=cloth.distance(hero.rig.hip.parent,new Vector3(...vadd(pos,dir,-.21)),new Vector3(...dir),.36)
   const fit=dist===undefined?-.025:Math.max(-.14,Math.min(.024,dist-.21-R-.028))
   const hit=delta(vadd(pos,dir,fit),m.p)
   spot=[dot(hit,right(m.yaw)),hit[1],-dot(hit,dir)]
   if(view.guarding||view.evading>.25){onHit(true);return}
   impact={at:t,response:'flinch',dir,side,from:[0,0,0],to:[0,0,0]}
   w.nightDrop=dir
   onHit(false)
 }
 function draw(state,dt){
   if(!active())return
   const t=state.tick,person=state.social.people[enemy],v=person.v,yaw=person.yaw
   const age=t-attack,hit=person.impact
   const attackFrame=age>=0&&age<PUNCH_TICKS&&!hit&&!(age>29&&state.melee)?swing(t):null
   if(attackFrame&&age>=5){
     const tip=strikePose(attackFrame).point
     const surface=spot??tip,limit=.224-plane(a.p,person.p)
     if(surface[2]<limit){
       const peak=spot??strikePose({...attackFrame,phase:PUNCH_HIT/PUNCH_TICKS}).point
       attackFrame.surface=[peak[0],peak[1],peak[2]+limit-surface[2]]
     }
   }
   const aim=phase()!=='fight'||hit?.response==='fall'?0:hit ? .23 :
     .71+.06*Math.sin(t*.086)+.2*smooth(1-(next-t)/23)
   guard+=(aim-guard)*(1-Math.exp(-dt*14))
   // Draw the defending forearm back beside the cheek on the attack
   // side. Never let the idle guard occupy the incoming strike corridor.
   const incoming=state.melee,ageIn=incoming?t-incoming.start:-1
   const brace=incoming?.kind==='punch'?smooth(ageIn/7)*(1-smooth((ageIn-17)/16)):0
   const reach=brace?{[incoming.side>0?'L':'R']:{x:-incoming.side*.104,y:.066,z:-.172,weight:brace,curl:1.23}}:undefined
   pose(man,feet(person,t),yaw,t/HZ,dt,{guard,speed:dot(v,forward(yaw)),strafe:dot(v,right(yaw)),
     pitch:-.05,locomotion:true,reach,melee:attackFrame,looking:Math.sin(t*.063)*.046})
 }
 view.nightContact=(state,frame)=>{
   if(!impact||state.ragdoll||phase()!=='fight')return
   const age=state.tick-impact.at
   if(age<0||age>54||frame.melee&&age>7)return
   reactPose(player,impact,Math.max(0,age-CONTACT_TICKS),.83*(1-smooth((age-30)/20)),ease(age/CONTACT_TICKS))
   refreshFit(hero.rig.hip.parent)
 }
 return {start,step,draw,reset(){
   a=w.actor;m=w.state.social.people[enemy];next=0;attack=-999;guard=0;side=1
   stop=spot=impact=undefined;view.neighbours.nightRig=undefined
   w.nightDrop=undefined;w.nightFinisher=false
 },clear(){
   view.neighbours.nightRig=undefined;w.nightDrop=undefined;w.nightFinisher=false
   m.p=[910,-70,480];m.v=[0,0,0];delete m.impact;w.physics.warp(enemy,m.p)
 },get attack(){return {attack,side,stop,spot}}}
}
