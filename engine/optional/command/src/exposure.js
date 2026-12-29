import {mix} from './sectorSpace.js';
import {claim,postGap,heldZone,stays} from './shelter.js';

const sq=(x,z)=>x*x+z*z;
// A construction detail includes a few specialists and a larger escort.
// Keep those at their tools out of the rotation, without freezing the escort.
export const assignedHands=(u,m)=>!!(u.jobSite&&(!u.workHere||u.builders?.includes(m))||
 u.infil&&(!u.runners||u.runners.includes(m)));
// Each actor keeps one destination through the turn and the approach. Only
// coordinates and times survive serialization, never a target reference.
function move(m,p){
 m.post=m.stepAside=null;m.track=false;m.lookUntil=0;
 m.tx=p.x;m.tz=p.z;m.relocating=m.aiming=true
}
export function continueMove(P,s,u,m,now,permitted){
 const p=m.reposition;
 const arrived=sq(p.x-m.x,p.z-m.z)<.48**2;
 if(!arrived&&permitted&&!m.avoid&&!assignedHands(u,m)&&m.alertUntil>now&&
    now<p.until&&m.stuck<(m.strideUntil>now?2.95:1.85)&&p.mode===u.mode&&
    sq(u.x-p.ax,u.z-p.az)<7**2&&P.segment(m.x,m.z,p.x,p.z,.32)){
  move(m,p);return true
 }
 m.reposition=null;m.exposure=null;
 if(arrived){
  // Face the contact again before committing to another low pose.
  m.uprightUntil=now+2.25+mix(m.id+11)*1.8;
  m.breatheUntil=now+3.1+mix(m.id+37)*1.6
 }
 return false
}
function roomToMove(u,m,role,now){
 let moving=0,ready=0;
 for(const p of u.men)if(p!==m&&p.hp){
  if(p.reposition||p.role===2||p.avoid||p.crawling||p.relocating)moving++;
  else if(p.aiming&&p.speed<.45){
   ready++;
   // Leave the next place to a teammate who has already waited through
   // several reviews. A blocked or newly hidden request expires quickly.
   if(p.exposure?.request>now-.58&&!p.exposure.failures&&p.exposure.since+2.5<m.exposure.since)return false
  }
 }
 return moving<Math.max(1,Math.ceil(u.people*.32))&&(role!==1||ready>0)
}
function choose(P,s,u,m,q,ctx,seed,low){
 const zone=heldZone(s,u,m),order=s.tasks?.[u.i];
 const into=!zone&&order?.duty==='入点'&&s.zones?.[order.zone];
 const range=Math.hypot(u.x-m.x,u.z-m.z);
 const retry=m.exposure.failures||0;
 const tight=retry>0&&(m.tight||u.inFile||u.flowing);
 const squeezed=tight&&retry>=2;
 const limit=Math.max(16,range+(squeezed&&range<18?.5:tight?-.2:-1));
 const phase=seed*6.283+retry*1.846;
 const axial=Math.atan2(q.z-m.z,q.x-m.x);
 const goal=into||u,book=ctx.claims[u.t];
 const dx=goal.x-m.x,dz=goal.z-m.z,d=Math.hypot(dx,dz);
 const tx=q.x-m.x,tz=q.z-m.z,L=Math.hypot(tx,tz)||1;
 let best=null,score=-Infinity;
 // Prefer lateral space with a clear approach. A detached member closes
 // the distance to the formation instead of drifting further on every turn.
 for(let k=0;k<(squeezed?20:tight?16:12);k++){
  // Search fresh arcs on a retry. A narrow deck can have usable space
  // only along the travel axis, shorter than an open-ground stride.
  const a=k<12?phase+k*2.39996:k<16?axial+(k%2?Math.PI:0):
   axial+(k%2?-1:1)*(k<18?1.57:1.15);
  const r=k>=16?1.72:k>=12?(k<14?2.1:3.65):tight?1.95+((k+m.id+retry)%5)*.49:
   (low?2.75:3.7)+((k+m.id)%4)*.37;
  const X=Math.cos(a),Z=Math.sin(a),x=m.x+r*X,z=m.z+r*Z;
  if(!stays(s,zone,x,z)||sq(x-u.x,z-u.z)>limit**2)continue;
  if(u.workHere&&Math.abs(u.workHere.x-x)<u.workHere.dx+1.3&&Math.abs(u.workHere.z-z)<u.workHere.dz+1.3)continue;
  const previous=m.previousSpot;
  if(previous&&s.time<previous.until&&sq(m.x-previous.x,m.z-previous.z)<6.5**2&&
   (sq(x-previous.x,z-previous.z)<3.1**2||
   (m.x-previous.x)*X+(m.z-previous.z)*Z< -1.65))continue;
  const toward=(dx*X+dz*Z)/(d||1),forward=(tx*X+tz*Z)/L;
  if(into&&toward<(tight?-.1:.28)||forward>.6&&L<(tight?13:22))continue;
  const gap=postGap(book,ctx.bins,m,x,z);
  if(gap<(squeezed?1.32:tight?1.48:2)**2)continue;
  const value=Math.min(4,Math.sqrt(gap))+(into||range>13?3.1:range>9?.8:.13)*toward-
   Math.abs(forward)*1.6-.3*Math.abs(r-(low?3.15:4.35));
  if(value<=score||!P.segment(m.x,m.z,x,z,.32))continue;
  const middle=postGap(book,ctx.bins,m,(m.x+x)*.5,(m.z+z)*.5);
  if(middle<(squeezed?.88:tight?.94:1.18)**2)continue;
  best={x,z,r};score=value
 }
 return best
}
// Called only after a legal personal sight line was found. No contact means
// no periodic wandering by idle guards, regardless of the match clock.
export function exposed(P,s,u,m,q,now,ctx,role){
 if(m.cover||assignedHands(u,m)||m.avoid)return false;
 let a=m.exposure;
 if(!a||now-a.seen>2.15||sq(m.x-a.x,m.z-a.z)>1.4**2){
  a=m.exposure={x:m.x,z:m.z,since:now,seen:now,hp:m.hp}
 }
 a.seen=now;
 if(m.speed>.4||now<m.breatheUntil||ctx.shifts<=0)return false;
 const seed=mix(m.id*173+19+(m.changes||0)*41);
 const duration=now-a.since,wounded=m.hp<a.hp;
 const wait=(wounded?1.15:u.sup>24?2.2:3.25)+seed*2.6+(1-(m.stamina??1))*2.2;
 // Usually start during the reload. An actor that cannot get a shot past
 // teammates must eventually try another opening as well.
 if(duration<wait||!wounded&&m.ready<now+.78&&duration<wait+2.55)return false;
 a.request=now;
 if(now<u.changeAt||!roomToMove(u,m,role,now))return false;
 ctx.shifts--;
 const low=m.pose===2&&seed<.71||u.sup>24&&seed<.85;
 const p=choose(P,s,u,m,q,ctx,seed,low);
 if(!p){
  a.failures=(a.failures||0)+1;
  m.breatheUntil=now+.85+mix(m.id+a.failures)*.45;
  return false
 }
 m.previousSpot={x:m.x,z:m.z,until:now+22};
 m.changes=(m.changes||0)+1;
 u.changeAt=now+.32+seed*.24;
 m.stuck=0;
 m.reposition={x:p.x,z:p.z,low,ax:u.x,az:u.z,mode:u.mode,until:now+p.r/(low?.61:1.45)+1.9};
 claim(ctx.claims[u.t],m,p);move(m,p);
 return true
}
