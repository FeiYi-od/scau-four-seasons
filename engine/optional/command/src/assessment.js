import {frontFor} from './battlefield.js';
import {objective} from './initiative.js';
import {connected} from './fronts.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// Shared by the map and the sim. Contacts are passed explicitly by the caller.
// Do not query the other player's orders, unit health or hidden locations.
export function assessment(s,t,contacts){
 const r=s.rules,own=s.u.filter(u=>u.t===t&&!u.dead&&!u.out);
 const real=r.exercise==='real',window=real?null:objective(r,s.time);
 const clock=s.wg?.holdClock||[0,0],crisis=clock[1-t]>0;
 const garrison=new Set();
 const fronts=s.zones.map(z=>{
  const lane=Math.floor(z.i/3),home=z.i%3===(t?2:0),middle=z.i%3===1;
  const held=connected(s,t,z.i),enemy=connected(s,1-t,z.i);
  const closed=z.closed>s.time,inside=own.filter(u=>dist(u,z)<r.radius);
  const near=own.reduce((n,u)=>n+Number(dist(u,z)<118),0);
  const seen=contacts.reduce((n,u)=>n+Number(dist(u,z)<128),0);
  const threat=seen>0||z.contest;
  const danger=!closed&&(z.contest||held&&seen>0||home&&enemy);
  const need=Math.max(0,Math.min(5,seen+(z.contest?2:1)-near));
  const high=window?.zone===z.i&&window.left>0;
  const priority=closed?-600:(danger?225:0)+(threat?need*65:0)+(home&&enemy?190:0)+
    (high?(window.live?320:160):0)+(crisis&&enemy?400:0)+(clock[t]&&held&&threat?250:0);
  if(held&&inside.length&&own.length>r.armies*2){
   // Keep at least one local section. Prefer units that can remain on site
   // without being recalled from a route or a signed mission.
   const eligible=inside.filter(u=>!u.pending&&!u.path?.length);
   const guard=eligible.sort((a,b)=>(b.k===2)-(a.k===2)||dist(a,z)-dist(b,z))[0];
   if(guard)garrison.add(guard.i)
  }
  const score=priority+(middle?90:0)+(home&&!held?130:0)+(enemy?30:0)-(held&&!threat?540:0)-
    27*Math.max(0,near-seen)-(own.length?Math.min(...own.map(u=>dist(u,z)))*.14:0);
  return {z,lane,held,home,middle,enemy,danger,closed,threat,seen,near,priority,high,score}
 });
 const ranked=fronts.filter(f=>!f.closed).sort((a,b)=>b.score-a.score||a.z.i-b.z.i);
 const support=[0,1,2].map(i=>{
  const sector=frontFor(r,i%r.armies);
  // Avoid sending aircraft to an empty lane on a two-battalion map.
  const target=ranked.find(f=>f.lane===sector&&(f.danger||f.threat));
  return target?.z.i??(i<r.armies?3*sector+1:ranked.find(f=>f.threat)?.z.i??4)
 });
 return {fronts,ranked,garrison,support,crisis}
}
// Suggest one nearby uncommitted company. A return order is scheduled by
// the host. Existing phase plans, individual travel and combat take priority.
export function reliefGroup(s,t,i){
 const z=s.zones[i];if(!z||z.closed>s.time)return [];
 const lane=Math.floor(i/3),groups=new Map();
 for(const u of s.u){
  if(u.t!==t||u.dead||u.out||u.pending||u.engage>=0||u.safe||s.plans?.[u.i])continue;
  const job=s.tasks?.[u.i];
  if(job?.until||job?.zone===i||u.stance==='scout'||dist(u,z)<s.rules.radius)continue;
  if(!job&&(u.path?.length||u.mode!=='hold'))continue;
  if(job&&job.kind!=='reserve'&&job.front==null)continue;
  if(s.zones.some(p=>connected(s,t,p.i)&&dist(u,p)<s.rules.radius))continue;
  if(!groups.has(u.group))groups.set(u.group,{cost:0,ids:[]});
  const g=groups.get(u.group);g.ids.push(u.i);
  g.cost+=dist(u,z)+(frontFor(s.rules,u.army)===lane?0:230)+(job?.front!=null?165:0)
 }
 const rank=g=>g.cost/g.ids.length-28*g.ids.length;
 return [...groups.values()].sort((a,b)=>rank(a)-rank(b))[0]?.ids||[]
}
