import {startAir,recoverAir,airActive,airContact,maxAmmo} from './airCombat.js';
import {requestDrop,autoSupport,mapPoint,flightCenter} from './airSupport.js';
import {boundsFor,pointsFor,isCampus} from './battlefield.js';
import {layout} from './campusLayout.js';

// Aircraft take part in combat but never capture or count towards ground elimination.
export const airNames=['直-20','UH-1H','F-16C'];
export const airMeshes=['Z-20','UH-1H','F-16C'];
export const airStatus={ready:'基地待命',transit:'飞往巡区',orbit:'环绕巡查',rtb:'返航中',run:'飞往落点',down:'整备中'};
const limits=[26,21,64],circle=[46,38,108],lift=[79,102,132];
const between=(v,a,b)=>Math.min(b,Math.max(a,v));
const turn=q=>Math.atan2(Math.sin(q),Math.cos(q));
const nice=(v,r=100)=>Math.round(v*r)/r;
export function initAir(r,P) {
 if(!isCampus(r))return [];
 return Array.from({length:6},(_,i)=>{
  const t=Math.floor(i/3),k=i%3,[hx,hz]=layout.spawns[t][k*16];
  const x=hx+(k===2?-110:0),z=hz+(t?34:-34),yaw=t?-2.64:.50;
  return {...startAir(k),i,k,t,x,z,y:lift[k]+12*t+(P?.airRise?.(x,z)||0),yaw,bank:0,v:k===2?limits[k]:0,mode:'ready',
   home:[x,z],goal:[x,z],scan:[148,135,180][k],contacts:0,found:[],manual:false,next:0,last:-15}
 })
}
export function airView(s,team){
 return (s.air||[]).filter(a=>a.t===team).map(a=>({
  i:a.i,k:a.k,t:a.t,mode:a.mode,x:nice(a.x),y:nice(a.y),z:nice(a.z),
  yaw:nice(a.yaw,10000),bank:nice(a.bank,1000),v:nice(a.v),goal:[...a.goal],available:a.available||0,zone:a.mode==='run'?a.zone:-1,scan:a.scan,contacts:a.contacts,hp:Math.ceil(a.hp),ammo:a.ammo,capacity:maxAmmo[a.k],quiet:a.quiet,
  mark:a.mode!=='down'&&s.time-a.fired<2.45&&a.found[a.mark]&&s.sight[team][a.mark]&&!s.u[a.mark]?.dead?a.mark:-1,
  recover:a.recover,evac:a.evac,fired:a.fired,hurt:a.hurt,focus:a.focus>=0&&s.sight[team][a.focus]?a.focus:-1
 }))
}
function send(a,x,z,back){
 a.goal=back?[...a.home]:[nice(x),nice(z)];
 a.mode=back?'rtb':'transit';
}
export function airOrder(s,t,o,log){
 if(!Number.isInteger(o.air)||o.air<0||o.air>2||!['patrol','return','drop','hunt','quiet'].includes(o.action))return 0;
 const a=s.air?.[3*t+o.air];
 if(!a||a.t!==t||a.mode==='down'||a.evac)return 0;
 if(o.action==='drop')return requestDrop(s,a,o.zone,log,o.x,o.z);
 const back=o.action==='return',hunt=o.action==='hunt';
 if(o.action==='quiet'){
  if(a.k===2)return 0;
  a.quiet=!a.quiet;a.focus=-1;
  log(s,airNames[a.k]+(a.quiet?' · 只侦察，不射击':' · 恢复对地支援'),t)
 }else{
  let {x,z}=o,focus=-1;
  if(hunt){
   if(a.k===2)return 0;
   if(o.enemy!==undefined&&o.enemy!==-1){
    const target=Number.isInteger(o.enemy)&&s.u[o.enemy];
    if(!target||target.t===t||target.dead||target.out||!s.sight[t][target.i])return 0;
    ({x,z}=target);focus=target.i
   }
  }
  if(!back&&!mapPoint(s.rules,x,z))return 0;
  a.focus=focus;if(hunt)a.quiet=false;
  send(a,x,z,back);
  log(s,airNames[a.k]+(back?' · 返航整备':hunt?' · 前往指定区域对地支援':' · 巡查区已更新'),t)
 }
 a.manual=true;s.stats[t].orders++;return 1
}
export function fly(s,dt,bot,log=()=>{},P){
 if(!s.air?.length)return;
 const [l,b,r,f]=boundsFor(s.rules);
 for(const a of s.air){
  const {k,t}=a,jet=k===2;
  if(recoverAir(s,a,dt,log))continue;
  if(a.focus>=0){
   const v=s.u[a.focus];
   if(!v||v.out||v.dead||!s.sight[t][a.focus])a.focus=-1;
   else a.goal=[nice(v.x),nice(v.z)]
  }
  if(!a.evac)autoSupport(s,a,bot,log);
  if(a.mode!=='run'&&!a.evac&&a.mode!=='rtb'&&!a.manual&&(bot===2||(!t&&bot===3)||(t&&(bot===true||bot===1)))&&s.time>=a.next){
   const focus=s.aiStrategy?.[t]?.support?.[k];
   const i=s.battle?Math.min(6,s.battle.phase*2+k%2):s.rules.mode==='rotate'&&k===1?s.activeZone:focus??(3*k+1);
   const p=pointsFor(s.rules)[i];send(a,p[0],p[1],false);a.next=s.time+(focus==null?90:38)
  }
  const holding=a.mode==='ready'||a.mode==='rtb',ring=holding&&!jet?0:circle[k];
  // Keep the turn inside the map when the player clicks its edge. The
  // original clicked point remains visible and inside the observation area.
  const pad=jet?158:holding?0:ring+24;
  const [tx,tz]=flightCenter(s.rules,...a.goal,pad),dx=tx-a.x,dz=tz-a.z;
  const d=Math.hypot(dx,dz),radial=Math.atan2(dx,dz);
  if(a.mode==='transit'&&d<=ring+20)a.mode='orbit';
  if(a.mode==='rtb'&&d<=(jet?ring+20:1.25))a.mode='ready';
  const aim=a.mode==='run'?radial:ring?radial+(t?-1:1)*(Math.PI/2-Math.atan((d-ring)/(.48*ring))):radial;
  const change=turn(aim-a.yaw),max=jet?.99:1.12;
  const omega=!ring&&d<1?0:between(change*2.35,-max,max);
  a.yaw=turn(a.yaw+omega*dt);
  const speed=jet?limits[k]:Math.min(limits[k],ring?limits[k]:d*.84)*Math.max(0,Math.cos(change));
  a.v+=between(speed-a.v,-13*dt,8*dt);
  a.bank+=(omega*(jet?.79:.28)-a.bank)*(1-Math.exp(-3*dt));
  a.x=between(a.x+Math.sin(a.yaw)*a.v*dt,l,r);a.z=between(a.z+Math.cos(a.yaw)*a.v*dt,b,f);
  a.y=lift[k]+12*t+(P?.airRise?.(a.x,a.z)||0)+(jet?2.2:.32)*Math.sin(s.time*(jet?.48:1.6)+k)
 }
}
// Contacts belong exclusively to the operator's seat. Recheck old contacts
// every step, discover new ones at the same cadence as ground observation.
export function airSight(P,s,full,log,stats){
 for(const a of s.air||[]){
  const before=a.contacts;
  a.contacts=0;
  airContact(P,s,a,full,stats);
  if(!airActive(a)){a.found.length=0;continue}
  for(const u of s.u){
   if(u.t===a.t||(!full&&!a.found[u.i]))continue;
   a.found[u.i]=false;
   if(u.dead||u.out||(a.x-u.x)**2+(a.z-u.z)**2>a.scan**2)continue;
   stats.hits++;stats.los++;
   if(P.hit(a.x,a.y+1.5,a.z,u.x,P.height(u.x,u.z)+1.22,u.z,s.damage))continue;
   a.found[u.i]=true;a.contacts++;s.sight[a.t][u.i]=1
  }
  if(!before&&a.contacts&&s.time-a.last>12){
   log?.(s,airNames[a.k]+' 目视发现 '+a.contacts+' 支对方分队',a.t);a.last=s.time
  }
 }
}
