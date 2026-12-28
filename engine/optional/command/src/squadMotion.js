// Authoritative actor states. These are gameplay values in the campus scene.
export const muzzle=p=>p.pose===2?.41:p.pose===1?1.01:1.33;
export const torso=p=>p.pose===2?.31:p.pose===1?.81:p.k===1?1.48:1.09;
export function changePose(m,pose,now){
 if((m.pose||0)===pose)return;
 // Feet stay planted for the first part of a rise. The longer ready time
 // also gates shooting, independent of how quickly the aim settles.
 m.riseUntil=pose===0?now+(m.pose===2?.28:.16):0;
 m.pose=pose;
 m.poseReady=now+(pose===2?.58:.38);
 m.nextLow=now+1.35
}
export function fits(P,m,q){
 const a=Math.atan2(q.x-m.x,q.z-m.z),x=Math.sin(a),z=Math.cos(a);
 const X=m.x-1.06*x,Z=m.z-1.06*z;
 return P.segment(X,Z,m.x+.92*x,m.z+.92*z,.32)&&
  Math.abs(P.height(X,Z)-P.height(m.x+.92*x,m.z+.92*z))<.27
}
// Return a clear pose or -1. Keep a raised pose briefly after changing target.
export function firingPose(P,s,m,q,now,clear){
 if(m.cover?.arrived&&clear(P,s,m,q,1.33))return 0;
 const prone=!m.cover&&!(m.uprightUntil>now)&&((m.id*7)%5<3||m.pose===2)&&
    (m.pose===2||!(m.nextLow>now))&&fits(P,m,q);
 if(prone&&clear(P,s,m,q,.41))return 2;
 if(clear(P,s,m,q,1.01))return 1;
 return clear(P,s,m,q,1.33)?0:-1
}
const group=m=>(m.j^(m.j>>1))&1;
export function coordinate(s,u,now){
 if(!s.battle||!u.path.length||u.mode!=='push'||u.stance!=='assault'||u.safe||u.aa||u.jobSite||
    u.infil||u.people<4||u.sup>=55||u.waitLine>now||!(u.engage>=0||u.brakeUntil>now||u.contactAt>now)){
  u.bound=null;return
 }
 let team=u.bound;
 if(team?.go&&team.until>now&&team.people===u.people)return;
 if(team&&team.people!==u.people){
  // A casualty can remove the only ready member of the supporting half.
  // Keep the current turn, but require a living replacement before release.
  team.go=false;team.people=u.people
 }
 let mask=0,ready=0;
 for(const m of u.men)if(m.hp&&!m.avoid){
  mask|=1<<group(m);
  if(m.aiming&&!m.relocating&&!m.crawling&&m.speed<.4&&!(m.poseReady>now))ready|=1<<group(m)
 }
 if(mask!==3){u.bound=null;return}
 if(!team||team.until<=now){
  const lead=team?1-team.lead:ready===1?1:ready===2?0:u.i%2;
  team=u.bound={lead,people:u.people,start:now,until:now+3.9+(u.i%4)*.24,go:false}
 }
 // An unready group cannot release its partner simply because time elapsed.
 if(ready&(1<<(1-team.lead)))team.go=true
}
export function assignment(u,m,now){
 const b=u.bound;
 if(!b||m.avoid||m.shiftUntil>now)return 0;
 if(group(m)!==b.lead)return 1;
 return b.go?2:0
}
export function progress(P,u,m,e,now){
 const b=u.bound;
 if(!b||!u.path.length||m.cover||m.avoid||m.shiftUntil>now)return false;
 if(m.boundStart!==b.start){
  m.boundStart=b.start;m.step=null;
  const [x,z]=u.path[0],heading=Math.atan2(x-u.x,z-u.z);
  const dx=Math.sin(heading),dz=Math.cos(heading);
  const forward=(m.x-u.x)*dx+(m.z-u.z)*dz;
  const length=Math.min(4.2+m.id%4*.56,9-forward,Math.hypot(x-u.x,z-u.z)-forward);
  if(length<1.4)return false;
  for(const n of [0,1,-1,2,-2]){
   const side=(n*1.7+.45)*(m.side<0?-1:1);
   const X=m.x+dx*length+dz*side,Z=m.z+dz*length-dx*side;
   if((X-e.x)**2+(Z-e.z)**2<23**2||(X-u.x)**2+(Z-u.z)**2>17**2)continue;
   if(P.segment(m.x,m.z,X,Z,.32)){m.step={x:X,z:Z};break}
  }
 }
 const p=m.step;
 if(!p||(m.x-p.x)**2+(m.z-p.z)**2<.6**2){m.step=null;return false}
 if(!P.segment(m.x,m.z,p.x,p.z,.32)){m.step=null;return false}
 m.tx=p.x;m.tz=p.z;m.track=false;m.role=2;m.lookUntil=now;
 return true
}
