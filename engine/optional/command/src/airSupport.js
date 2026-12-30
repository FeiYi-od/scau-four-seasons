import {footprint} from './areaEffects.js';
import {frontIds,inSector,objectiveOpen} from './breakthrough.js';
import {blastSites} from './earthworks.js';
import {exerciseScale} from './airCombat.js';
import {LETTERS,boundsFor,mapPoint} from './battlefield.js';
// Fictional, local game space. A command names a point or a chip. All
// timing, geometry, occupancy and scoring are resolved by the simulation.
export const cooldown=75,warning=4.5,closure=12;
export {mapPoint};
// A padded turn point keeps the moving model inside the map. Only the
// flight circle uses the inset. The user's actual marker never moves.
export function flightCenter(r,x,z,pad=158){
 const [l,b,h,f]=boundsFor(r);
 return [Math.max(l+pad,Math.min(h-pad,x)),Math.max(b+pad,Math.min(f-pad,z))]
}
export function zoneAt(s,x,z){
 return s.zones.findIndex(v=>(x-v.x)**2+(z-v.z)**2<=s.rules.radius**2)
}
export const where=(s,id)=>id>=0&&s.zones[id]?LETTERS[id]+' · '+s.zones[id].name:'自由落点';
export const canDrop=(a,time)=>a?.k===2&&a.hp>0&&time>=(a.available||0)&&a.mode!=='run';
export function requestDrop(s,a,id,log,x,z){
 if(!canDrop(a,s.time))return 0;
 if(id!==undefined){
  if(!Number.isInteger(id)||!s.zones[id])return 0;
  ({x,z}=s.zones[id]);
 }else{
  if(!mapPoint(s.rules,x,z))return 0;
  id=zoneAt(s,x,z);
 }
 // A coordinate over a later (or completed) objective is ordinary ground.
 // Never allow it to close an inactive flag or reset a secured one.
 if(id>=0&&!objectiveOpen(s,id))id=-1;
 a.zone=id;a.mode='run';a.manual=true;a.goal=[x,z];
 s.stats[a.t].orders++;
 log(s,'F-16C 飞往'+where(s,id)+'，投放前可返航取消',a.t);
 return 1
}
// A computer-controlled flight should not keep suspending its own capture
// timer just because a flag still has the other colour.
function wouldInterrupt(s,t,z){
 return s.battle&&z&&!t&&s.u.some(u=>u.t===t&&!u.dead&&!u.out&&
  (u.claimZone===z.i&&u.occupying>0||u.men?.some(p=>p.hp&&(p.x-z.x)**2+(p.z-z.z)**2<=s.rules.radius**2)))
}
export function autoSupport(s,a,bot,log){
 const t=a.t;
 if(a.k!==2||a.manual||!canDrop(a,s.time)||s.time<(s.rules.difficulty==='easy'?125:58)||
  !(bot===2||(t===0&&bot===3)||(t===1&&(bot===true||bot===1)))||s.time<(a.check||0))return;
 a.check=s.time+6;
 const contacts=s.u.filter(u=>u.t!==t&&!u.dead&&!u.out&&s.sight[t]?.[u.i]&&(!s.battle||inSector(s.battle.phase,u.x,u.z)&&!wouldInterrupt(s,t,s.zones[zoneAt(s,u.x,u.z)])));
 // The AI knows the public objectives and exactly the same live contacts as a player.
 const candidates=s.zones.filter(z=>(!s.battle||frontIds(s.battle.phase).includes(z.i)&&!z.secured)&&(!s.battle&&(z.contest||z.team===1-t)||contacts.some(u=>Math.hypot(u.x-z.x,u.z-z.z)<s.rules.radius))&&
   !wouldInterrupt(s,t,z)&&!(z.closed>s.time)&&!s.raids.some(r=>r.zone===z.i&&!r.done));
 const choice=candidates.find(z=>z.i===s.activeZone)||candidates.find(z=>z.contest)||candidates[s.stats[t].drops%candidates.length];
 const free=contacts.find(v=>contacts.some(u=>u!==v&&Math.hypot(u.x-v.x,u.z-v.z)<s.rules.radius));
 const point=(!choice?.contest&&free)||(!choice&&contacts[0]);
 if(!choice&&!point)return;
 if(requestDrop(s,a,point?undefined:choice.i,log,point?.x,point?.z))a.manual=false
}
export function airEffects(P,s,log,damage){
 if(!s.air?.length)return;
 for(const a of s.air){
  if(a.mode!=='run'||!a.hp)continue;
  const [x,z]=a.goal;
  const [tx,tz]=flightCenter(s.rules,x,z);
  if(Math.hypot(a.x-x,a.z-z)>132&&Math.hypot(a.x-tx,a.z-tz)>88)continue;
  a.available=s.time+cooldown;a.mode='orbit';a.next=a.available;
  if(!a.manual&&wouldInterrupt(s,a.t,s.zones[a.zone])){a.available=s.time+6;continue}
  const y=P.height(x,z)+.72;
  const h={n:++s.serial,t:a.t,at:s.time,until:s.time+warning,zone:a.zone,done:false,start:[a.x,a.y,a.z],end:[x,y,z]};
  const hit=P.hit(...h.start,...h.end,s.damage);
  if(hit){h.stop=[hit.x,hit.y,hit.z];h.fort=hit.fort}
  s.raids.push(h);s.stats[a.t].drops++;
  log(s,where(s,h.zone)+' · 投弹预警，离开警示圈可规避')
 }
 for(const h of s.raids){
  if(h.done||s.time+1e-6<h.until)continue;
  h.done=true;
  const z=objectiveOpen(s,h.zone)?s.zones[h.zone]:null,ground=h.end;
  if(h.fort||!h.stop)blastSites(s,ground[0],ground[2],s.rules.radius,220,log);
  if(h.stop){
   h.end=h.stop;h.blocked=true;
   log(s,where(s,h.zone)+' · 建筑或地形挡住了演习弹');continue
  }
  if(z&&s.rules.mode!=='eliminate')z.closed=s.time+closure;
  for(const v of s.u){
   if(v.t===h.t||v.dead||v.out)continue;
   const blast=footprint(P,s,v,ground[0],ground[1],ground[2],s.rules.radius);
   if(blast)damage(v,h.t,Math.round(110*exerciseScale(s.rules)),blast)
  }
  log(s,where(s,h.zone)+(z&&s.rules.mode!=='eliminate'?' · 暂停占领和计分 '+closure+' 秒':' · 演习弹落地'))
 }
 s.raids=s.raids.filter(h=>s.time<h.until+7);
}
export const publicRaids=(s,t)=>(s.raids||[]).map(({start,stop,...v})=>v.t===t?{...v,start:[...start],end:[...(stop||v.end)]}:{...v,end:[...v.end]});
