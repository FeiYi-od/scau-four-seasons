import {terrainView} from './matchTerrain.js';
import {openObjective} from './openField.js';
import {distance,claiming} from './sectorCommand.js';
import {hasRole} from './specialty.js';
import {postRoom} from './footTraffic.js';
import {frontIds} from './breakthrough.js';

// Only an AI-owned, unfinished project may be withdrawn on a sector change.
export function reviewProjects(s,t,order){
 const active=frontIds(s.battle.phase),now=s.time;
 for(const b of s.sites||[]){
  if(b.team!==t||b.built||b.automaticZone==null)continue;
  if(b.progress>b.observedWork){b.observedWork=b.progress;b.advancedAt=now}
  if(active.includes(b.automaticZone)&&!s.zones[b.automaticZone]?.secured&&
    now-b.advancedAt<(s.rules.pace==='realism'?100:42))continue;
  order(s,t,{mode:'build',assigned:true,kind:'remove',zone:b.id,ids:[b.worker]})
 }
}
export function prepareField(P,s,t,spares,lanes,order){
 if(!P?.segment||!P.hit||!s.sites||s.engineers[t].supply<20)return false;
 const owned=s.sites.filter(b=>b.team===t),known=terrainView(s,t)||[];
 if(owned.filter(b=>!b.built).length>=2)return false;
 const list=[];
 for(const {z,near,foot} of lanes){
  const open=openObjective(s,z);
  if(z.secured||foot<3||(!open&&near<.5))continue;
  const projects=owned.filter(b=>b.automaticZone===z.i||distance(b,z)<86);
  if(projects.length>=(open?4:2)||projects.some(b=>!b.built))continue;
  for(const u of spares){
   if(u.jobSite||u.manualOrder||u.infil||s.tasks[u.i]?.zone!==z.i||claiming(s,u,z))continue;
   const d=distance(u,z),engineer=hasRole(u,s.rules,2);
   // All living squads have an engineering detail. Prefer a specialist,
   // but don't leave the first construction slot empty for an entire phase.
   if(!engineer&&!open&&(projects.length||near<1.2||foot<5))continue;
   if(d>(open?166:engineer?133:102)||d<s.rules.radius*.72)continue;
   list.push({u,z,d,score:d*.76-56*engineer+projects.length*36,open,n:projects.length})
  }
 }
 list.sort((a,b)=>a.score-b.score||a.u.i-b.u.i);
 let queries=0;
 for(const {u,z,d,open,n} of list.slice(0,4)){
  const bearing=Math.atan2(u.z-z.z,u.x-z.x);
  for(let j=0;j<12;j++){
   const phase=(s.battle.phase*5+n*3+u.i*7+j*11)%23;
   const a=bearing+((phase-11)/11)*.76;
   const radius=open?(n%2?24+(phase%5):42+phase%13):Math.min(66,Math.max(30,d-7))+phase%6;
   const x=Math.round(z.x+Math.cos(a)*radius),y=Math.round(z.z+Math.sin(a)*radius);
   if(!P.clear(x,y,.45)||postRoom(P,x,y)<7)continue;
   if(known.some(b=>Math.abs(x-b.x)<8&&Math.abs(y-b.z)<8))continue;
   if(owned.some(b=>(b.x-x)**2+(b.z-y)**2<14**2))continue;
   if(s.u.some(v=>v.t===t&&!v.dead&&!v.out&&v!==u&&
    ((v.x-x)**2+(v.z-y)**2<8**2||v.k!==2&&v.path?.slice(0,3).some(p=>(p[0]-x)**2+(p[1]-y)**2<10**2))))continue;
   if(!open&&Math.hypot(x-u.x,y-u.z)>73)continue;
   if(P.connected&&!P.connected(u.x,u.z,x,y,.4))continue;
   const kind=n>0&&z.team===t&&s.engineers[t].supply>=75&&!owned.some(b=>b.kind==='aid'&&(b.automaticZone===z.i||distance(b,z)<115))?'aid':'sand';
   if(++queries>6)return false;
   const next=s.siteSequence;
   if(!order(s,t,{mode:'build',assigned:true,kind,x,z:y,action:Math.abs(Math.cos(a))>.7?'turn':undefined,ids:[u.i]}))continue;
   const b=s.sites.find(p=>p.id>next&&p.worker===u.i);
   if(b)Object.assign(b,{automaticZone:z.i,observedWork:0,advancedAt:s.time});
   return true
  }
 }
 return false
}
