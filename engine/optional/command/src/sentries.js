import {gap} from './earthworks.js';
import {smokeBlocks} from './tactics.js';
// Structures lend an observation or fire action to a nearby live squad.
// They never add personnel. A crew can service only one structure at a time.
export function service(P,s){
 if(!s.sites?.length)return;
 const posted=new Set();
 for(const b of s.sites){
  if(!b.built||(b.kind!=='tower'&&b.kind!=='nest'))continue;
  let close=9,guard;
  for(const u of s.u){
   if(u.t!==b.team||u.dead||u.out||u.k!==2||u.infil||posted.has(u.i)||!u.men||Math.abs(u.x-b.x)+Math.abs(u.z-b.z)>32)continue;
   for(const p of u.men)if(p.hp){
    const d=gap(b,p.x,p.z);
    if(d<close){close=d;guard=u}
   }
  }
  b.guard=guard?.i;
  if(!guard)continue;
  posted.add(guard.i);
  if(b.kind!=='nest'||guard.safe||guard.stance==='scout'||s.time<(b.nextFire||0))continue;
  b.nextFire=s.time+.5;
  const a=[b.x,b.y+b.h+.2,b.z];
  let choice=null,d=60*60;
  for(const v of s.u){
   if(v.dead||v.k!==2||v.t===b.team||!s.sight[b.team]?.[v.i]||!v.men)continue;
   for(const m of v.men)if(m.hp){
    const r=(m.x-b.x)**2+(m.z-b.z)**2;
    if(r>=d)continue;
    const end=[m.x,P.height(m.x,m.z)+1.08,m.z];
    if(smokeBlocks(s,...a,...end)||P.hit(...a,...end,s.damage,b.id))continue;
    d=r;choice={v,m,end}
   }
  }
  if(!choice)continue;
  const {v,m,end}=choice;
  guard.shots++;s.stats[b.team].shots++;b.nextFire=s.time+1.1;
  s.fx.push({n:++s.serial,t:s.time,duration:.15,a,b:end,from:guard.i,to:v.i,toMan:m.j,station:b.id,
   audience:b.seen,nLife:v.cycles||0,arc:0,blocked:false,done:false})
 }
}
export function towerSees(P,s,v){
 for(const b of s.sites||[]){
  if(!b.built||b.kind!=='tower'||b.team===v.t||b.guard==null||s.u[b.guard]?.dead||
     (b.x-v.x)**2+(b.z-v.z)**2>135**2)continue;
  const a=[b.x,b.y+b.h+.18,b.z],z=[v.x,P.height(v.x,v.z)+1.25,v.z];
  if(!smokeBlocks(s,...a,...z)&&!P.hit(...a,...z,s.damage,b.id))return true
 }
 return false
}
