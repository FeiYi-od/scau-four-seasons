// SPDX-License-Identifier: MIT
// Ownership, collision and input change immediately. Only the rendered pose
// moves between the seated and standing eyes; neither endpoint is a look-at target.
const quietMotion=matchMedia('(prefers-reduced-motion: reduce)');
let saddle=null;
function stopSaddle(){
 if(!saddle)return;
 saddle=null;
 document.body.classList.remove('seatStart','takingSeat','leavingSeat');
 request();
}
quietMotion.addEventListener('change',()=>{if(quietMotion.matches)stopSaddle()});
function cameraPose(v){
 const [,,,distance,yaw,pitch]=v;
 return {eye:direction(yaw,pitch).map((x,i)=>v[i]-distance*x),yaw,pitch};
}
function saddleAngle(from,to){return ((to-from)%360+540)%360-180}
function seatChange(bike,ride,walk,gettingOff,previous){
 if(document.hidden||!renderer||!mode)return;
 // Update focusable actions in the input event, even when no animation plays.
 updateWalk();
 if(quietMotion.matches)return;
 const seat=cameraPose(ride),foot=cameraPose(walk);
 const dist=Math.hypot(...subtract(foot.eye,seat.eye));
 // Large rack corrections and teleports are not a walk across the intervening scene.
 if(dist>3.58||Math.abs(saddleAngle(seat.yaw,foot.yaw))>146)return;
 const reversing=previous&&previous.bike.key===bike.key&&previous.off!==gettingOff;
 const start=reversing?previous.t:gettingOff?0:1;
 const duration=clamp(499+dist*64+Math.abs(saddleAngle(seat.yaw,foot.yaw))*1.14,615,840);
 saddle={bike,seat,foot,off:gettingOff,at:performance.now(),duration,start,t:start,from:reversing?previous.last:null};
 document.body.classList.add('seatStart',gettingOff?'leavingSeat':'takingSeat');
 request(true);
}
function saddleFrame(now){
 if(!saddle)return null;
 const m=saddle,{bike,seat,foot,off}=m;
 const t=m.start+(off?1:-1)*Math.max(0,now-m.at)/m.duration;
 if((off?t>=1:t<=0)||quietMotion.matches){
   saddle=null;moving=false;
   document.body.classList.remove('seatStart','takingSeat','leavingSeat');
   return null;
 }
 m.t=t;
 if((off?t:1-t)>.46)
   document.body.classList.remove('seatStart');
 function phase(lo,hi){const x=clamp((t-lo)/(hi-lo),0,1);return x*x*(3-2*x)}
 const travel=phase(.12,1),stand=phase(.06,.54),pan=phase(.045,.966);
 let yaw=seat.yaw+saddleAngle(seat.yaw,foot.yaw)*pan;
 // Follow the grips briefly, then look back at the parked vehicle.
 const nod=phase(0,.31)*(1-phase(.31,.90));
 let pitch=seat.pitch+(foot.pitch-seat.pitch)*pan+nod*clamp(28-seat.pitch,0,9);
 const eye=seat.eye.map((x,i)=>x+travel*(foot.eye[i]-x));
 const base=bike.basis.bikeOrigin[2]-1.52763*bike.basis.bikeUp[2];
 const floor=base+travel*(foot.eye[2]-1.65-base);
 eye[2]=floor+(seat.eye[2]-base)*(1-stand)+1.65*stand+.05*nod-.021*phase(0,.11)*(1-phase(.11,.25));
 // A second F can change the destination (e.g. looking over the shoulder).
 // Preserve the last rendered pose, then ease out only the endpoint difference.
 if(m.from){
   m.delta={yaw:saddleAngle(yaw,m.from.yaw),pitch:m.from.pitch-pitch,eye:subtract(m.from.eye,eye)};
   m.from=null;
 }
 if(m.delta){
   const weight=off?1-phase(m.start,1):phase(0,m.start);
   yaw+=m.delta.yaw*weight;pitch+=m.delta.pitch*weight;
   for(let i=0;i<3;i++)eye[i]+=m.delta.eye[i]*weight;
 }
 m.last={eye,yaw,pitch};
 const length=18-2*travel;
 const view=[...direction(yaw,pitch).map((x,i)=>eye[i]+x*length),length,yaw,pitch];
 const side=dot(subtract(foot.eye,seat.eye),bike.basis.bikeRight)>0?1:-1;
 const near=phase(.012,.295),far=phase(.094,.395);
 const change={t,stand,travel,floor,side,pan,zoom:phase(.16,.94),legs:phase(.075,.36),
   hands:side>0?[far,near]:[near,far]};
 return {view,rider:{...bike,change}};
}
