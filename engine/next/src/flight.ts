// SPDX-License-Identifier: MIT
// A positive edge query is only an opportunity for assistance. Rehearse
// the unaided jump first. Use the same horizontal capsule, acceleration,
// lift and semi-implicit falling step as the player. No side effects, no
// speculative move of either the body or the obstacle.
import R from '@dimforge/rapier3d-compat'
import {rot,type Ground} from './ground'
import type {Person} from './sim'
import type {Traverse} from './traversal'
import {pace} from './locomotion'
export const launchSpeed=5.48,gravity=15.3
const dt=1/60,radius=.235,height=1.57
const orientation=rot(0)
const shins=new R.Capsule(.382,.059)
const down={x:0,y:-1,z:0}

// End at the obstacle being considered. A wall *after* a clear hurdle
// must not give the first hurdle ownership of the jump.
function corridor(g:Ground,a:Person,ticks:number,edge?:Traverse){
 const airborne=!a.grounded
 let x=a.x,z=a.z,y=a.y,vx=a.vx,vz=a.vz,vy=airborne?a.vy:launchSpeed
 const sin=Math.sin(edge?.angle??a.yaw),cos=Math.cos(edge?.angle??a.yaw)
 const nx=a.intent.vx,nz=a.intent.vz
 const finish=edge?edge.front+(edge.landing?Math.min(edge.cap??.48,1.2)+radius:radius+.095):Infinity
 // Bound the last unaided landing by the centre of a shoe, including
 // a roof with a second higher obstacle behind its near edge.
 const test={x,y,z}
 let blocked=0
 for(let j=-ticks;j<48;j++){
   const step=Math.hypot(nx-vx,nz-vz)
   const accel=j<0?(vx*(nx-vx)+vz*(nz-vz)<-.012?16.2:12.8):3.4
   const w=Math.min(1,accel*dt/Math.max(.0001,step))
   vx+=(nx-vx)*w;vz+=(nz-vz)*w
   // A grounded foot steps up kerbs. Once airborne the same clearance
   // would pass through a bench. Use the actual slide on a scratch pose
   // and allow a small glancing contact, never a sustained obstruction.
   const dx=vx*dt,dz=vz*dt
   test.y=y
   g.slide(test,dx,dz,height,j<0)
   blocked+=Math.hypot(test.x-x-dx,test.z-z-dz)
   if(blocked>.016)return false
   x=test.x;z=test.z
   if(j<0){
     const step=g.floor(x,z,y+.292,.525)
     if(!Number.isFinite(step)||y-step>.22)return false
     y=step
     continue
   }
   vy-=gravity*dt
   if(vy>0&&g.world.castRay(new R.Ray({x,y:y+height-.08,z},{x:0,y:1,z:0}),vy*dt+.1,false))return false
   const next=y+vy*dt
   if(vy<0){
     const floor=g.floor(x,z,y+.06,.068-vy*dt)
     if(floor>=next){
       // Allow a normal landing *on* a surface. A rail under a single
       // ankle is not a landing. Require a full patch on both sides.
       if(edge&&(x-a.x)*sin+(z-a.z)*cos<edge.front+.125)return false
       if(Math.abs(floor-a.y)<.098&&!edge)return true
       for(const along of [-.124,.132])for(const side of [-.108,.108]){
         const p={x:x+along*sin+side*cos,y:floor+.074,z:z+along*cos-side*sin}
         const support=g.world.castRayAndGetNormal(new R.Ray(p,down),.15,false)
         if(!support||support.normal.y<.80)return false
       }
       return g.safe({x,y:floor,z},height)
     }
   }
   y=next
   if((x-a.x)*sin+(z-a.z)*cos>finish)return true
   if(!edge&&j>=30)return true
 }
 return !edge
}

// Preserve the captured gather for open ground. Close to a low barrier a
// runner can push off on the support already beneath them. Shorten only
// if the entire unassisted arc works. Never increase height or velocity.
export function gatherForJump(g:Ground,a:Person,edge?:Traverse){
 const base=a.speed>1?pace.leap:pace.jump
 const projected=Math.hypot(a.vx,a.vz)
 // A broad upward step has no far face. Keep its single planted stride
 // instead of overshooting the landing with a shortened running launch.
 if(edge?.lead!==undefined&&!edge.cap)return {duration:base,free:false}
 if(projected<1.12||a.vx*a.intent.vx+a.vz*a.intent.vz<projected*.45||
    edge&&edge.edge.y-a.y>.96)return {duration:base,free:false}
 if(!edge){
   const line={x:a.vx/projected,y:0,z:a.vz/projected}
   const hit=g.world.castShape({x:a.x,y:a.y+.701,z:a.z},orientation,line,shins,0,.26+projected*(base+.33),false)
   if(!hit||Math.abs(hit.normal1.y)>.5)return {duration:base,free:true}
 }
 const count=Math.ceil(base/dt-.001)
 for(const ticks of [count,Math.ceil(count*.72),Math.ceil(count*.48)]){
   if(corridor(g,a,ticks,edge))return {duration:ticks===count?base:ticks*dt,free:true}
 }
 return {duration:base,free:false}
}

export function needsCatch(g:Ground,a:Person,t:Traverse){
 const along=a.vx*Math.sin(t.angle)+a.vz*Math.cos(t.angle)
 const intent=a.intent.vx*Math.sin(t.angle)+a.intent.vz*Math.cos(t.angle)
 // No pull towards a neighbouring wall on a retreating or tangential jump.
 if(along<-.18||intent<-.25)return false
 if(along<.16&&intent<.18){
   // A deliberate vertical jump next to a tall surface can catch it.
   // A low hurdle, strafe, release while running or a backwards jump can't.
   if(t.kind!=='ledge'||t.front>.51||Math.cos(t.angle-a.yaw)<.86||
     Math.hypot(a.intent.vx,a.intent.vz)>.18||Math.hypot(a.vx,a.vz)>.24||a.vy<-.25)return false
 }
 if(t.edge.y-a.y>Math.max(0,a.vy)**2/(2*gravity)+.045)return true
 return !corridor(g,a,0,t)
}
