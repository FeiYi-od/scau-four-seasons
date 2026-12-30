// A local reaction inside the game. Individual group orders are preserved.
// Only a contact this side currently sees can influence a move into cover.
const sq=(u,x,z)=>(u.x-x)**2+(u.z-z)**2;
export function react(s,u,e,P,dt){
 if(!u.people||u.k!==2)return false;
 const stop=()=>{delete u.seeking;delete u.shelter;return false};
 if(u.pending||u.safe||u.jobSite||u.infil||u.mode==='move'||u.mode==='return'||u.stance==='scout')return stop();
 if(u.shelter&&(u.path.length||s.time>u.shelter.until||sq(u,u.shelter.x,u.shelter.z)>2))delete u.shelter;
 if(!u.seeking&&s.time>=(u.lookAtCover||0)){
  u.lookAtCover=s.time+1.35+(u.i%8)*.13;
  const threat=e||s.u[u.contact];
  const have=!!(threat&&!threat.dead&&s.sight[u.t]?.[threat.i]&&sq(u,threat.x,threat.z)<9000);
  const local=s.u.filter(v=>!v.dead&&v!==u&&v.t===u.t&&sq(v,u.x,u.z)<225);
  const crowded=!u.path.length&&local.some(v=>v.i<u.i&&sq(v,u.x,u.z)<12);
  if(!crowded&&(!have||u.shelter||u.sup<3&&u.engage<0))return false;
  const points=[];
  if(have&&P.footCover){
   const pt=P.footCover(u.x,u.z,8,{from:[threat.x,threat.z],damage:s.damage});
   if(pt)points.push(pt)
  }
  for(const b of s.sites||[])if(have&&b.built&&sq(b,u.x,u.z)<130){
   for(const side of [-1,1]){
    for(const end of [-1,0,1]){
     points.push([b.x+side*(b.dx+1.12),b.z+end*b.dz]);
     points.push([b.x+end*b.dx,b.z+side*(b.dz+1.12)])
    }
   }
  }
  for(let j=0;j<12;j++){
   const angle=j*2.39996+u.slot,d=3+(j%3)*1.7;
   points.push([u.x+Math.sin(angle)*d,u.z+Math.cos(angle)*d])
  }
  let best=Infinity,dest=null;
  for(const [x,z] of points){
   const dist=sq(u,x,z);if(dist<.25||dist>81)continue;
   if(local.some(v=>sq(v.seeking||v,x,z)<14)||!P.segment(u.x,u.z,x,z,.4))continue;
   if(P.hit(u.x,P.height(u.x,u.z)+.9,u.z,x,P.height(x,z)+.9,z,s.damage))continue;
   const wall=have&&!!P.hit(threat.x,P.height(threat.x,threat.z)+1.5,threat.z,x,P.height(x,z)+.86,z,s.damage)?.solid;
   if(!wall&&!crowded)continue;
   const score=dist+(wall?0:100);
   if(score<best){dest={x,z,wall,expires:s.time+4.4};best=score}
  }
  if(dest)u.seeking=dest
 }
 const p=u.seeking;if(!p)return false;
 const d=Math.sqrt(sq(u,p.x,p.z));
 if(s.time>=p.expires)return stop();
 if(d<.2){
  if(p.wall)u.shelter={x:u.x,z:u.z,until:s.time+6};
  u.lookAtCover=s.time+4;u.v=0;delete u.seeking;return true
 }
 const a=Math.min(1,dt*3.25/d),x=u.x+(p.x-u.x)*a,z=u.z+(p.z-u.z)*a;
 if(!P.segment(u.x,u.z,x,z,.4)||P.hit(u.x,P.height(u.x,u.z)+.9,u.z,x,P.height(x,z)+.9,z,s.damage))return stop();
 u.yaw=Math.atan2(p.x-u.x,p.z-u.z);u.x=x;u.z=z;u.v=3.25;u.engage=-1;return true
}
