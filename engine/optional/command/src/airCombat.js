// R5 game balance. All values are fictional game points, shared by the AI,
// host, single-player simulation and map preview. No physical weapon model.
import {doctrineOf} from './tactics.js';
export const maxAmmo=[9,12,0];
export const gunRange=[115,105,0];
export const power=[22,14,0];
export const exerciseScale=r=>r.size===4?.53:r.size===8?.75:r.size===12?.90:1;
export const refit=[48,42,65];
export const aaRange=(u,s)=>u.k===3?(u.aa?194:156)*(s?doctrineOf(s,u.t).aaRange:1):u.k===2?83:0;
export const detects=(u,s)=>Math.max(aaRange(u,s),[172,118,98,176][u.k]);
const clear=(P,s,u,a)=>!P.hit(u.x,P.height(u.x,u.z)+1.6,u.z,a.x,a.y,a.z,s.damage);
const near=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<=r*r;
const live=u=>!u.dead&&!u.out;
export const airActive=a=>a.hp>0&&a.mode!=='ready'&&a.mode!=='down';
const label=a=>['直-20','UH-1H','F-16C'][a.k];
export function startAir(k){
 return {ammo:maxAmmo[k],hp:100,recover:0,nextShot:0,mark:-1,quiet:false,focus:-1,fired:-10,hurt:-10,seen:false,evac:false}
}
export function setDefense(s,t,ids,value,log){
 if(s.rules.field!=='campus'||typeof value!=='boolean')return 0;
 const list=s.u.filter(u=>u.t===t&&u.k===3&&live(u)&&ids.includes(u.i));
 for(const u of list){
  u.aa=value;
  if(value){u.engage=-1;u.lock=-1;u.breach=null;if(u.mode==='breach'||u.mode==='target')u.mode='hold'}
 }
 if(list.length){s.stats[t].orders++;log(s,list.length+' 辆支援车 · '+(value?'专职防空，暂停对地射击':'恢复对地与自动防空'),t)}
 return list.length
}
export function recoverAir(s,a,dt,log){
 if(a.mode==='down'){
  if(s.time<a.recover)return true;
  const resume=a.manual;
  Object.assign(a,startAir(a.k),{mode:'ready',x:a.home[0],z:a.home[1],goal:[...a.home],next:s.time+2,manual:resume,bank:0,v:a.k===2?64:0});
  log(s,label(a)+' · 整备完成，可再次派遣',a.t)
 }
 if(a.mode==='ready'){
  a.hp=Math.min(100,a.hp+dt*8);a.ammo=maxAmmo[a.k];a.focus=-1;
  if(a.hp>=100){a.evac=false}
 }
 return false
}
export function airContact(P,s,a,full,stats){
 if(!airActive(a)){a.seen=false;return}
 if(!full&&!a.seen)return;
 a.seen=s.u.some(u=>{
  if(u.t===a.t||!live(u)||!near(a,u,detects(u,s)))return false;
  stats.los++;stats.hits++;return clear(P,s,u,a)
 })
}
export function airIntel(s,t){
 const sky=[];
 for(const a of s.air||[])if(a.t!==t&&a.seen&&airActive(a)){
  const {i,k,x,y,z,yaw,bank,v,hp}=a;
  sky.push({i,k,t:a.t,x,y,z,yaw,bank,v,hp:Math.ceil(hp)})
 }
 // Visible shots require both endpoints to be observable for the other side.
 // Never deliver launch history from a shooter previously behind fog.
 const bursts=(s.airFx||[]).filter(f=>f.t===t||f.shared&&(f.aa?s.sight[t][f.unit]:s.air[f.plane].seen))
  .map(({shared,unit,plane,...f})=>f);
 return {sky,bursts}
}
function emit(s,u,a,aa,point=u){
 const t=aa?u.t:a.t;
 s.airFx.push({n:++s.serial,at:s.time,t,aa,plane:a.i,unit:u.i,shared:aa?!!s.sight[1-t][u.i]:a.seen,
   high:[a.x,a.y,a.z],low:[point.x,point.z]})
}
function retreat(s,a,log){
 if(a.mode==='rtb'||a.mode==='ready'||a.mode==='down')return;
 a.mode='rtb';a.evac=true;a.focus=-1;a.goal=[...a.home];a.next=s.time+3;
 log(s,label(a)+(a.hp<=24?' · 受损自动返航':' · 弹药耗尽，返航补给'),a.t)
}
export function airBattle(P,s,log,damage){
 if(!s.air?.length)return;
 s.airFx=(s.airFx||[]).filter(h=>s.time-h.at<.65);
 // Resolve each tick in two passes so the first seat never gets the first shot by array order.
 const outgoing=[],incoming=[];
 for(const u of s.u){
  if(!live(u)||u.safe||u.stance==='scout'||u.cd>0||!aaRange(u,s)||u.mode==='breach')continue;
  const target=s.air.filter(a=>a.t!==u.t&&airActive(a)&&near(u,a,aaRange(u,s))&&clear(P,s,u,a))
   .sort((a,b)=>(b.mode==='run')-(a.mode==='run')||a.hp-b.hp||a.k-b.k)[0];
  if(!target)continue;
  incoming.push([u,target]);
  u.cd=u.k===2?2.6:u.aa?(s.rules.size<=8?2.35:2.1):2.5;u.flak=s.time;u.flash=.13;
  s.stats[u.t].aaShots++;emit(s,u,target,true)
 }
 for(const a of s.air){
  if(!airActive(a)||a.k===2||a.mode==='rtb'||a.quiet||a.ammo<=0||a.nextShot>s.time)continue;
  let foe,point,best=Infinity;
  const range=gunRange[a.k];
  for(const u of s.u){
   if(!live(u)||u.t===a.t||!near(a,u,range+(u.spreadBound||0)))continue;
   for(const p of u.men||[u]){
    if(!p.hp)continue;
    const d=(a.x-p.x)**2+(a.z-p.z)**2;
    const score=u.i===a.focus?d-range*range-1:d;
    if(d>range*range||score>=best)continue;
    const h=u.men?p.pose===2?.33:p.pose===1?.9:1.24:1.6;
    if(P.hit(a.x,a.y,a.z,p.x,P.height(p.x,p.z)+h,p.z,s.damage))continue;
    best=score;foe=u;point=p
   }
  }
  if(!foe)continue;
  a.ammo--;a.mark=foe.i;a.fired=s.time;a.nextShot=s.time+(a.k===0?2.25:1.8);
  s.stats[a.t].airShots++;outgoing.push([foe,a,point]);emit(s,foe,a,false,point)
 }
 for(const [u,a] of incoming){
  if(a.hp<=0)continue;
  const first=s.time-a.hurt>6;a.hurt=s.time;
  a.hp=Math.max(0,a.hp-(u.k===2?5:u.aa&&s.rules.size>8?14:12));
  if(!a.hp){
   const wait=Math.round(refit[a.k]*doctrineOf(s,a.t).airRefit);
   a.mode='down';a.seen=false;a.recover=s.time+wait;a.v=0;a.focus=-1;
   a.contacts=0;a.found.length=0;a.evac=false;a.next=a.recover;
   s.stats[u.t].intercepts++;
   log(s,label(a)+' 被拦截 · '+wait+' 秒后重新整备',a.t);
   log(s,'防空分队拦截对方 '+label(a),u.t)
  }else if(first)log(s,label(a)+' 遭遇防空火力',a.t)
 }
 for(const [u,a,p] of outgoing)if(live(u)&&p.hp){
  if(damage(u,a.t,Math.round(power[a.k]*exerciseScale(s.rules)),p.j))s.stats[a.t].airKills++
 }
 for(const a of s.air)if(airActive(a)&&(a.hp<=24||a.k!==2&&!a.ammo))retreat(s,a,log)
}
