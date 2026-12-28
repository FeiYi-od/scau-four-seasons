import {changePose,firingPose} from './squadMotion.js';
import {exposed} from './exposure.js';
import {heldZone,stays} from './shelter.js';
// Breakthrough only. Numbers here tune the on-screen spacing of the game actors.
export const footReach=59;
export const gameReach=(s,u,eq)=>s.battle&&u.k===2?footReach:eq[u.k].range;
const sq=(a,b)=>a*a+b*b;
const dist2=(a,b)=>sq(a.x-b.x,a.z-b.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// Check the segment, not an infinite line. The unit bound includes stragglers.
// No references to actors are retained in serialized simulation state.
export function obstructed(s,unit,m,q){
 const dx=q.x-m.x,dz=q.z-m.z,L=Math.sqrt(dx*dx+dz*dz);
 if(L<.01)return true;
 const X=dx/L,Z=dz/L;
 for(const u of s.u){
  if(u.dead||u.t!==unit.t)continue;
  const x=u.x-m.x,z=u.z-m.z,d=x*X+z*Z;
  if(!u.men){
   if(d>0&&d<L&&Math.abs(x*Z-z*X)<1.55)return true;
   continue
  }
  const r=(u.spreadBound||0)+.75;
  if(d< -r||d>L+r||Math.abs(x*Z-z*X)>r)continue;
  for(const a of u.men)if(a!==m&&a.hp){
   const ax=a.x-m.x,az=a.z-m.z,k=ax*X+az*Z;
   if(k>0&&k<L&&Math.abs(ax*Z-az*X)<.47)return true
  }
 }
 return false
}
function settle(m,x,z){
 m.tx=x;m.tz=z;m.track=false
}
function offset(P,s,u,m,q,back){
 const zone=heldZone(s,u,m);
 const a=Math.atan2(q.x-m.x,q.z-m.z),X=Math.sin(a),Z=Math.cos(a),dir=m.id%2?1:-1;
 for(const side of [dir,-dir,0]){
  const length=back?3.8:.55,step=side*(back?1.35:1.65);
  const x=m.x-X*length+Z*step,z=m.z-Z*length-X*step;
  if(stays(s,zone,x,z)&&P.segment(m.x,m.z,x,z,.32))return {x,z}
 }
}
// Prefer a previously seen member while the same contact remains available.
// Retain the exact id on adjacent updates, even when another soldier is nearer.
function pick(m,v,now){
 if(!v.men)return dist2(m,v)<=footReach**2?v:null;
 const lock=m.foe===v.i&&v.men[m.victim];
 if(lock?.hp&&dist2(m,lock)<=footReach**2&&now>=(m.skipUntil||0))return lock;
 const n=v.men.length,first=(m.id*7+(m.retry||0)*5+Math.floor(now/5))%n;
 let target=null,D=footReach**2;
 for(let i=0;i<n;i++){
  const p=v.men[(i+first)%n];if(!p.hp||p===lock&&now<m.skipUntil)continue;
  const d=dist2(m,p);
  if(d<D){target=p;D=d;if(d<48**2)break}
 }
 return target
}
export function attend(P,s,u,m,v,now,clear,fire,ctx,role){
 const q=pick(m,v,now);if(!q)return false;
 const d=dist2(m,q);
 const pose=firingPose(P,s,m,q,now,clear);
 if(pose<0){
  m.retry=(m.retry||0)+1;m.blocked=v.i;m.blockedUntil=now+1.05;
  m.skipUntil=now+.87;return false
 }
 const changed=m.foe!==v.i||m.victim!==q.j||m.life!==(v.cycles||0)||now>(m.focusUntil||0);
 if(changed){
  m.foe=v.i;m.victim=q.j;m.life=v.cycles||0;m.steadyAt=now+.24+.045*(m.id%5);
 }
 u.contactAt=now+1;m.focusUntil=now+.95;m.aiming=true;m.look=Math.atan2(q.x-m.x,q.z-m.z);m.lookUntil=now+.85;
 if(d<36**2&&u.mode==='push')u.brakeUntil=now+.68;
 if(!m.cover&&m.shiftUntil>now&&m.shiftTo){
  settle(m,m.shiftTo.x,m.shiftTo.z);m.relocating=true;return true
 }
 // A meeting in a doorway should separate the actors before they resume.
 // A trapped actor may still react if there is no reachable space.
 const back=!m.cover&&d<12**2&&dist2(m,u)<14**2;
 if(back){
  const p=offset(P,s,u,m,q,true);
  if(p){
   m.shiftTo=p;m.shiftUntil=now+1.38;m.relocating=true;settle(m,p.x,p.z);return true
  }
 }
 if(ctx&&exposed(P,s,u,m,q,now,ctx,role))return true;
 settle(m,m.x,m.z);
 if(m.speed<.55)changePose(m,pose,now);
 if(m.crawling)return true;
 if(now<m.steadyAt||m.speed>.28||Math.abs(wrap(m.look-m.yaw))>.13||now<m.ready)return true;
 if(obstructed(s,u,m,q)){
  m.retry=(m.retry||0)+1;m.skipUntil=now+.8;m.blocked=v.i;m.blockedUntil=now+.7;
  const p=!m.cover&&now>=(m.trySide||0)&&dist2(m,u)<11**2&&offset(P,s,u,m,q,false);
  if(p){
   m.trySide=now+3+(m.id%3)*.38;m.shiftTo=p;m.shiftUntil=now+1.05;
   m.relocating=true;settle(m,p.x,p.z)
  }
  return true
 }
 if(!(now<m.poseReady)&&(m.pose||0)===pose)fire(P,s,u,m,v,q,true);
 return true
}

// Let incoming squads keep an interval behind a group already in contact.
// Stop only for an actual engagement ahead, never recursively for other queues.
export function waitForSpace(s,u,pass){
 if(!s.battle||!u.men||u.mode!=='push'||!u.path.length||u.infil||u.jobSite||u.stance!=='assault')return false;
 if(u.passUntil>s.time)return false;
 if(s.time<u.lineAt)return s.time<u.waitLine;
 u.lineAt=s.time+.35+u.i%4*.05;
 const [x,z]=u.path[0],dx=x-u.x,dz=z-u.z,L=Math.hypot(dx,dz);
 if(L<.1)return false;
 let ahead=0;
 for(const v of s.u){
  if(u.flowing&&v.engage<0)continue;
  if(v===u||v.t!==u.t||v.dead||!v.men||v.people<3||v.out)continue;
  const a=v.x-u.x,b=v.z-u.z;
  if(a*a+b*b>17**2||a*dx+b*dz<=L*1.5||Math.abs(a*dz-b*dx)>L*8.5)continue;
  if((v.engage<0||v.v>.2)&&++ahead<2)continue;
  if(!u.queueStart||s.time-u.waitLine>1.1){u.queueStart=s.time||.001;u.retriesHere=0;u.nextTry=0}
  const age=s.time-u.queueStart;
  if(pass&&age>=1.1&&s.time>=u.nextTry&&u.retriesHere<2){
   const found=pass(s,u,v,u.retriesHere);
   if(found!=null){u.retriesHere++;u.nextTry=s.time+1}
   if(found){
    u.passUntil=s.time+6;u.queueStart=u.waitLine=0;return false
   }
  }
  // A single narrow entrance can have no alternative. Resume walking along
  // the legal original path under personal separation instead of deadlocking.
  if(age>=4.2){
   u.passUntil=s.time+6;u.queueStart=u.waitLine=0;return false
  }
  u.waitLine=u.lineAt;return true
 }
 u.queueStart=u.waitLine=0;
 return false
}
