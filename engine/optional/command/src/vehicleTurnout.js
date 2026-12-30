// Let the following driver pass on an open shoulder before asking a
// firing vehicle to leave its position. Check both the approach and exit.
export function shoulder(P,{u,m,waiter}){
 const w=waiter.u,r=waiter.m.r;
 const d=Math.hypot(u.x-w.x,u.z-w.z)||1,fx=(u.x-w.x)/d,fz=(u.z-w.z)/d;
 const across=m.r*Math.abs(fx*Math.sin(u.yaw)+fz*Math.cos(u.yaw))+
  m.length*.5*Math.abs(fx*Math.cos(u.yaw)-fz*Math.sin(u.yaw));
 for(const side of [-1,1]){
  const offset=side*(r+across+1.3),x=u.x+offset*fz,z=u.z-offset*fx;
  const bx=x-fx*5,bz=z-fz*5;
  if(P.segment(w.x,w.z,bx,bz,r)&&P.segment(bx,bz,x+fx*6,z+fz*6,r))return true
 }
 return false
}
function clearance(x,z,legs){
 let free=Infinity;
 for(const l of legs){
  const a=x-l.x,b=z-l.z,d=Math.max(0,Math.min(l.n,a*l.fx+b*l.fz));
  free=Math.min(free,(a-d*l.fx)**2+(b-d*l.fz)**2)
 }
 return Math.sqrt(free)
}
// A delegated vehicle between assignments may pull off the route only
// to a clear recess, never closer to its current visible target.
export function turnout(P,s,{u,m,waiter},target,equipment){
 const range=Math.hypot(u.x-target.x,u.z-target.z);
 const near=s.u.filter(v=>v&&v!==u&&!v.hidden&&!v.dead&&!v.out&&
  (v.t===u.t||!s.sight||s.sight[u.t]?.[v.i]===1)&&Math.hypot(u.x-v.x,u.z-v.z)<16);
 const required=Math.hypot(m.r,m.length*.5)+waiter.m.r+.85;
 let best=0,point;
 for(const length of [required+.15,7.5])for(let i=0;i<32;i++){
  const angle=u.yaw+i*Math.PI/16,fx=Math.sin(angle),fz=Math.cos(angle);
  const x=u.x+length*fx,z=u.z+length*fz,reach=Math.hypot(x-target.x,z-target.z);
  if(reach<range||!P.segment(u.x,u.z,x,z,m.r))continue;
  const space=clearance(x,z,waiter.legs);
  if(space<required)continue;
  const score=space+(reach-range)*.2-length*.24;
  if(score<=best)continue;
  const l=m.length*.32;
  if(!P.segment(x-l*fx,z-l*fz,x+l*fx,z+l*fz,m.r))continue;
  if(near.some(v=>{
   const a=v.x-u.x,b=v.z-u.z,k=Math.max(0,Math.min(length,a*fx+b*fz));
   const other=equipment[v.k];
   return Math.hypot(a-k*fx,b-k*fz)<Math.hypot(m.r,m.length*.5)+Math.hypot(other.r,other.length*.5)+.4
  }))continue;
  best=score;point=[x,z]
 }
 return point
}
