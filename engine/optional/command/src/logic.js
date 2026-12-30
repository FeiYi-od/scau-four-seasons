import {terrainView} from './matchTerrain.js';
import {packFoot} from './members.js';
import {siegeView} from './siege.js';
import {dent,visibleSites} from './earthworks.js';
import {commandView} from './fieldworks.js';
import {ratio} from './organization.js';
import {allowance} from './resupply.js';
import {airIntel} from './airCombat.js';
import {publicRaids} from './airSupport.js';
import {airView} from './aviation.js';
import {observation,seenBy,sightStats} from './visibility.js';
import {reloadScale,vetReloadScale} from './tactics.js';
import {wargameView} from './wargame.js';
export {seenBy,sightStats};
// Match-local visibility, projectile paths and damage to scene surfaces.
// "vision" and projectile tuning are game parameters used only by this exercise.
const MAX_PATCHES=12;
const seat=t=>2**t; // The two audiences for a world event, never a unit id.
const sq=(x,y,z)=>x*x+y*y+z*z;
const near=(a,b)=>sq(a.x-b.x,a.y-b.y,a.z-b.z);

export function perspective(s,team){
 if(team!==0&&team!==1)throw Error('Unknown seat');
 const seen=i=>seenBy(s,team,i);
 const target=i=>seen(i)?i:-1;
 const u=s.u.map(a=>{
  if(a.t===team){
   // Never send detour/scheduler state, queued jobs or pathfinding internals.
   const {i,t,k,slot,group,army,x,z,hp,yaw,gun,v,flash,vision,wait,safe,cd,dead,out,mode,shots,stance}=a;
   return {i,t,k,slot,group,army,x,z,hp,yaw,gun,v,flash,...(a.people!=null?{people:a.people,cap:a.cap,...(a.men&&!a.dead?{foot:packFoot(a,s.time)}:{})}:{}),vision,wait,safe,cd,dead,out,mode,shots,stance,
    ...(a.occupying?{occupying:a.occupying,claimZone:a.claimZone}:{}),...(a.manualOrder?{manualOrder:true}:{}),
    ...(a.heldBack?{heldBack:true}:{}),...(a.entry?{entry:a.entry}:{}),...(a.jobSite?{jobSite:a.jobSite}:{}),...(a.infil?{infil:true}:{}),...(a.shelter?{shelter:true}:{}),sup:Math.round(a.sup||0),smokeCd:Math.ceil(a.smokeCd||0),covered:!!a.covered,vet:a.vet||0,kills:a.kills||0,maxHp:a.maxHp,
    aa:!!a.aa,flak:a.flak??-10,home:a.home?[...a.home]:undefined,path:a.path.map(([x,z])=>[x,z]),
    breach:a.breach?{x:a.breach.x,y:a.breach.y,z:a.breach.z}:null,
    ...(a.men&&!a.dead&&a.mode==='push'&&a.path.length?{paceHold:a.brakeUntil>s.time?'contact':a.waitLine>s.time?'queue':a.reroutedAt+6>s.time?'bypass':''}:{}),
    pending:!!a.pending,...(a.routeFailed&&(a.retryOrder||s.tasks[i]?.kind==='zone'&&(s.tasks[i].retries||0)<3)?{replanning:true}:{}),routeFailed:!!a.routeFailed,regroup:!!a.regroup,lock:target(a.lock),engage:target(a.engage),contact:target(a.contact)};
  }
  if(!seen(a.i))return {i:a.i,t:a.t,k:a.k,slot:a.slot,group:a.group,hidden:true,dead:1};
  const {i,t,k,slot,group,army,x,z,hp,yaw,gun,v,flash}=a;
  return {i,t,k,slot,group,army,x,z,hp,yaw,gun,v,flash,...(a.people!=null?{people:a.people,cap:a.cap,...(a.men&&!a.dead?{foot:packFoot(a,s.time,false)}:{})}:{}),sup:Math.round(a.sup||0),vet:a.vet||0,maxHp:a.maxHp,dead:0};
 });
 const mine=i=>s.u[i]?.t===team;
 // A shot first seen after launch must not expose an earlier, hidden origin.
 // Friendly projectiles retain the original impact point for their effects.
 const fx=s.fx.filter(h=>h.from<0||mine(h.from)||(u[h.from]&&!u[h.from].hidden&&
   (h.audience==null||h.audience&seat(team))&&(h.to===-1||!u[h.to]?.hidden)))
   .map(({audience,...h})=>h);
 const events=s.events.filter(m=>m.t===team||m.t===-1);
 const damage=s.damage.filter(d=>d.seen&seat(team)).map(({seen,...d})=>d);
 const wrecks=(s.wrecks||[]).filter(d=>d.t===team||d.seen&seat(team))
   .map(({id,t,x,y,z,k,yaw,at})=>({id,t,x,y,z,k,yaw,at}));
 const stats=s.stats.map((r,t)=>t===team||s.win!==-1?{...r}:{captures:r.captures,losses:r.losses});
 const tasks=s.u.map((a,i)=>{
  const task=mine(i)&&s.tasks?.[i];
  if(!task)return null;
  const {kind,zone,formation,guard,front}=task;
  return {kind,zone:task.held??zone,formation,...(s.battle&&task.autoSector===false?{assigned:true}:{}),...(task.reason?{reason:task.reason}:{}),...(task.duty?{duty:task.duty}:{}),...(task.until?{until:task.until}:{}),...(front!=null?{front}:{}),...(guard?{guard:true}:{})}
 });
 const plans=s.u.map((a,i)=>mine(i)?s.plans?.[i]??null:null);
 const commandLog=s.commandLog?.[team]||[];
 const smokes=(s.smokes||[]).filter(m=>m.until>s.time).map(({id,t,x,y,z,r,at,until})=>({id,t,x,y,z,r,at,until}));
 const history=s.win!==-1?(s.history||[]):[];
 const mvp=s.win!==-1?(s.mvp||[]):[];
 // Give a client a cache key derived exclusively from its visible geometry.
 const obstacles=terrainView(s,team),sites=s.sites&&visibleSites(s,team);
 let terrainEpoch=0;
 for(const b of obstacles||[])terrainEpoch=(Math.imul(terrainEpoch,33)+b.id-(b.damaged?256:0))|0;
 for(const b of sites||[])if(b.built)terrainEpoch=(Math.imul(terrainEpoch,33)+b.id)|0;
 return {u,...(s.obstacles?{obstacles,terrainEpoch}:{}),...(s.felled?.length?{felled:s.felled.filter(p=>p.seen&(1<<team)).map(({x,z,angle,at})=>({x,z,angle,at}))}:{}),...(s.battle?{battle:siegeView(s,team)}:{}),...(s.sites?{sites,terrainEpoch}:{}),...(s.engineers?{engineers:commandView(s,team)}:{}),logistics:allowance(s,team),...airIntel(s,team),air:airView(s,team),raids:publicRaids(s,team),wg:wargameView(s,team),fx,damage,wrecks,smokes,history,mvp,doctrines:s.doctrines,events,stats,tasks,plans,commandLog,rules:s.rules,stock:s.stock,reason:s.reason,
  activeZone:s.activeZone,timeline:s.timeline,score:s.score,kills:s.kills,win:s.win,time:s.time,zones:s.battle?s.zones.map(({present,...zone})=>zone):s.zones};
}

export function tactical(P,eq,log,call){
 const eye=a=>[a.x,P.height(a.x,a.z)+eq[a.k].barrel,a.z];
 const aim=b=>[b.x,P.height(b.x,b.z)+eq[b.k].aim,b.z];
 const {sight,trace,visible}=observation(P,eye,aim,path,log);
 // Curve progress q in [0,1]: mix(a,b,q) + Y * 4*arc*q*(1-q).
 // We sweep each chord against both the ground and static surfaces. If a
 // chord is clipped, rescale time and curvature to the surviving interval.
 function path(u,end,s,stats){
  const start=eye(u),dx=end[0]-start[0],dy=end[1]-start[1],dz=end[2]-start[2];
  const d=Math.hypot(dx,dy,dz);
  const duration=Math.max(.12,d/[80,86,72,68][u.k]),arc=1.75*duration*duration;
  const count=Math.min(32,Math.max(4,Math.ceil(d/4)));
  let x=start[0],y=start[1],z=start[2];
  for(let j=1;j<=count;j++){
   const q=j/count,X=start[0]+dx*q,Y=start[1]+dy*q+4*arc*q*(1-q),Z=start[2]+dz*q;
   if(stats)stats.hits++;
   const hit=P.hit(x,y,z,X,Y,Z,s?.damage);
   if(hit){
    const part=Math.min(1,Math.hypot(hit.x-x,hit.y-y,hit.z-z)/(Math.hypot(X-x,Y-y,Z-z)||1));
    const f=(j-1+part)/count;
    return {start,end:[hit.x,hit.y,hit.z],hit,arc:arc*f*f,duration:Math.max(.025,duration*f)};
   }
   x=X;y=Y;z=Z;
  }
  return {start,end,hit:null,arc,duration};
 }
 function destructible(h){return !!h?.fort||h?.solid&&Math.abs(h.ny)<.78&&h.y>P.height(h.x,h.z)+.14}
 function patchFor(s,hit){return s.damage.find(d=>d.hp>0&&near(d,hit)<2.15**2)}
 function shoot(s,u,p,to){
  const h=p.hit;
  u.gun=Math.atan2(p.end[0]-u.x,p.end[2]-u.z);
  u.cd=eq[u.k].reload*reloadScale(u)*vetReloadScale(u.vet||0,s)*(u.k===2?1+.65*(1-ratio(u)):1);u.flash=.16;u.shots++;s.stats[u.t].shots++;
  const audience=seenBy(s,1-u.t,u.i)?3:seat(u.t);
  s.fx.push({audience,n:++s.serial,t:s.time,duration:p.duration,arc:p.arc,a:p.start,b:p.end,from:u.i,to,
   fort:h?.fort,blocked:!!h,done:false,normal:h?[h.nx,h.ny,h.nz]:null,wall:!!destructible(h)});
 }
 function fire(s,u,e,check=false){
  if(u.dead||e.dead||u.t===e.t||(!check&&u.cd>0)||Math.hypot(e.x-u.x,e.z-u.z)>eq[u.k].range)return false;
  if(!check&&!visible(u,e,s))return false;
  const p=trace(u,e,s);
  if(p.hit&&!check)return false;
  shoot(s,u,p,e.i);
  if(check)log(s,p.hit?'弹道被实体截断':'弹道畅通，已发射');
  return true;
 }
 function breachPath(s,u,a){
  if(!a||u.k!==1&&u.k!==3||!Number.isFinite(a.x)||!Number.isFinite(a.z)||
     a.x<P.bounds[0]||a.z<P.bounds[1]||a.x>P.bounds[2]||a.z>P.bounds[3])return;
  const ground=P.height(a.x,a.z),y=a.y===undefined?ground+1.6:a.y;
  if(!Number.isFinite(y)||y<ground-.25||y>ground+55)return;
  const b=eye(u),dx=a.x-b[0],dy=y-b[1],dz=a.z-b[2],d=Math.hypot(dx,dy,dz);
  if(d<2.5||d>eq[u.k].range)return;
  // Cast a little past the picked mesh to handle quantized vertices.
  const k=.55/d,p=path(u,[a.x+dx*k,y+dy*k,a.z+dz*k],s);
  if(!destructible(p.hit))return;
  if(a.fort!=null){
   if(a.fort!==p.hit.fort)return;
   const b=(a.fort<0?s.obstacles:s.sites)?.find(v=>v.id===a.fort);
   if(!b||Math.abs(a.x-b.x)>b.dx+.05||Math.abs(a.z-b.z)>b.dz+.05||y<b.y-.05||y>b.y+b.h+.05)return
  }else if(near(p.hit,{x:a.x,y,z:a.z})>2.3**2)return;
  if(p.hit.fort>0){
   const b=s.sites?.find(v=>v.id===p.hit.fort);
   if(!b||b.team===u.t||!(b.seen&seat(u.t)))return
  }
  if(!p.hit.fort&&s.damage.length>=MAX_PATCHES&&!patchFor(s,p.hit))return;
  return p;
 }
 function strike(s,h,u){
  if(h.fort){
   dent(s,h.fort,eq[u.k].damage*1.5,log);P.use?.(s);h.blast=true;
   if(!(h.fort<0?s.obstacles:s.sites)?.some(b=>b.id===h.fort)){
    for(const v of s.u)if(v.mode==='breach'&&v.breach?.fort===h.fort){v.mode='hold';v.breach=null}
   }
   return
  }
  if(!h.wall||u.k!==1&&u.k!==3)return;
  const [x,y,z]=h.b,[nx,ny,nz]=h.normal;
  let d=patchFor(s,{x,y,z});
  if(!d){
   if(s.damage.some(d=>!d.hp&&near(d,{x,y,z})<d.r*d.r))return;
   if(s.damage.length>=MAX_PATCHES){log(s,'本局破坏点已达上限',u.t);return}
   d={id:s.damage.length+1,x,y,z,nx,ny,nz,hp:3,max:3,r:2.8};
   s.damage.push(d);
  }
  d.hp--;d.at=s.time;d.seen=seat(u.t);
  if(!d.hp){
   h.blast=true;log(s,'外墙已破开 · 后方实体继续遮挡',u.t);
   for(const v of s.u)if(v.mode==='breach'&&v.breach&&near(v.breach,d)<d.r*d.r){v.mode='hold';v.breach=null}
  }else log(s,'外墙受损 · 剩余强度 '+d.hp+' / '+d.max,u.t);
 }
 function breachTick(s,u,dt,rotate,diff){
  const a=u.breach;
  const angle=Math.atan2(a.x-u.x,a.z-u.z);
  u.v=0;u.engage=-1;u.gun=rotate(u.gun,angle,dt*2.2);
  if(u.safe||u.cd>0||Math.abs(diff(u.gun,angle))>.04)return;
  if(a.fort<0){
   const b=s.obstacles?.find(v=>v.id===a.fort);
   if(b?.damaged)a.y=b.y+b.h*.58
  }
  const p=breachPath(s,u,a);
  if(p){shoot(s,u,p,-1);return}
  u.mode='hold';u.breach=null;log(s,call(u)+' 破障结束',u.t);
 }
 return {sight,trace,visible,fire,breachPath,breachTick,strike,sightStats,seenBy};
}
