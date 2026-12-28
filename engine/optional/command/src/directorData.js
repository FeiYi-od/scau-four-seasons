// Only consume the current seat's public snapshot. The inspector never calls
// the simulator, requests an opponent's view or guesses a hidden contact.
import {expanded,post} from './organization.js';
import {duty,jobs} from './specialty.js';
import {footStamina} from './spacing.js';
import {LETTERS} from './battlefield.js';
import {frontIds} from './breakthrough.js';
import {missionText,triggerText,stanceName} from './operations.js';
import {PROJECTS,buildTime} from './fieldworks.js';

export const own=(u,t)=>!!u&&u.t===t&&!u.hidden;
export const wave=u=>u.out?'out':u.dead?'waiting':'field';
export const number=n=>String(n).padStart(2,'0');
export const sign=u=>(u.t?'红':'蓝')+number(u.slot+1);
export const wing=r=>r.pace==='realism'?'营':expanded(r)?'连':'营';
export const unitName=(u,r)=>expanded(r)?post(u,r).replaceAll(' · ',' '):
 (u.army+1)+'营 '+(u.group%r.brigades+1)+'连 '+['侦察车','装甲车','步兵班','支援车'][u.k];
export const health=u=>Math.max(0,Math.min(100,Math.ceil(100*u.hp/(u.maxHp||1))));

export const seconds=n=>Math.max(0,Math.ceil(n-1e-6))+' 秒';
export const metres=n=>n<1&&n>0?'<1 米':Math.round(n)+' 米';
const radius=(p,z)=>Math.hypot(p.x-z.x,p.z-z.z);

function activity(f,speed){
 const pose=f&1024?'卧':f&512?'蹲':'站';
 // A firing flash is authoritative even if the next movement task has
 // already been assigned. Short strings must fit the 3-column roster.
 if(f&1)return [pose+'姿射击',f&2048?'掩护队友推进':'已开火','hot'];
 if(f&16)return ['紧急避险','正向安全位置转移','hot'];
 if(f&4)return ['施工','执行工事任务','go'];
 if(f&8)return ['接入','执行信标渗透任务','go'];
 if(f&32)return ['救护','支援附近伤员','go'];
 if(f&65536)return ['归队','脱离队形，正返回本班','caution'];
 if(f&128)return ['调整位置','调整观察和射击位置','caution'];
 if(f&8192)return [speed>.1?'匍匐前进':'卧倒','降低姿态通过接敌区','caution'];
 if(f&16384)return ['探身观察','在掩体边缘观察','ready'];
 if(f&64)return [pose+'姿瞄准',f&2048?'瞄准并掩护队友':'已瞄准，等待射击时机','hot'];
 if(f&4096)return ['交替推进','利用队友掩护向前移动','go'];
 if(f&2048)return [pose+'姿掩护','留在原位掩护队友','ready'];
 if(f&256)return [pose+'姿隐蔽','已到掩体，保持观察','ready'];
 if(f&2)return ['寻找掩体','正向掩体转移','caution'];
 return speed>.3?['随队移动','沿班组路线移动','go']:[pose+'姿观察','保持观察','quiet']
}

// packFoot is a dense list of *surviving* members, not a slot-indexed list.
// Return original slots so losses never move a player's selection.
export function roster(u,r,t){
 if(!own(u,t)||u.dead||u.out||!u.foot?.length)return [];
 const a=u.foot,rows=Array(u.cap).fill(null);
 for(let k=0;k+6<a.length;k+=7){
  const j=a[k],flags=a[k+6],speed=a[k+4]/10;
  if(j<0||j>=u.cap||!Number.isInteger(j))continue;
  const [action,why,tone]=activity(flags,speed);
  rows[j]={j,x:a[k+1]/100,z:a[k+2]/100,yaw:a[k+3]/100,speed,hp:a[k+5],flags,
   leader:!!(flags&32768),stamina:footStamina(flags),job:jobs[duty(u,j,r)],action,why,tone}
 }
 return rows
}
export const manJob=(u,j,r)=>jobs[duty(u,j,r)];
export function livePoint(u,j,t){
 if(!own(u,t)||u.out||u.dead)return;
 if(j<0)return u;
 const a=u.foot;
 for(let i=0;i+6<a?.length;i+=7)if(a[i]===j){
  const x=a[i+1]/100,z=a[i+2]/100,flags=a[i+6],b=u.priorFoot;
  for(let k=0;k+6<b?.length;k+=7)if(b[k]===j){
   const q=1-(u.footTime??1),dx=b[k+1]/100-x,dz=b[k+2]/100-z;
   if(dx*dx+dz*dz<3.2**2)return {x:x+dx*q,z:z+dz*q,flags};
   break
  }
  return {x,z,flags}
 }
}

export function routeLength(u){
 let total=0,x=u.x,z=u.z;
 for(const [X,Z] of u.path||[]){total+=Math.hypot(X-x,Z-z);x=X;z=Z}
 return total
}

// Use observed *route progress* per simulation second. A turn, an interrupted
// route, a stalled column, a changed destination or a sample gap invalidates it.
export function makeETA(){
 let samples=[],last='';
 function reset(){samples=[];last=''}
 function sample(s,u,distance=routeLength(u)){
  if(u.dead||u.out||u.pending||u.wait>.35||u.paceHold||u.routeFailed||u.regroup||
   u.engage>=0||u.contact>=0||u.v<.3||!u.path?.length||!Number.isFinite(distance)||distance<3){
   reset();return
  }
  const key=u.i+'/'+u.mode+'/'+u.path.at(-1).join('/'),now=s.time;
  const prev=samples.at(-1);
  if(key!==last||prev&&(now<prev.at||now-prev.at>1.5||distance>prev.distance+.2))reset();
  last=key;
  if(!samples.length||now-samples.at(-1).at>=.3)samples.push({at:now,distance});
  while(samples.length>2&&now-samples[1].at>=4)samples.shift();
  const first=samples[0],end=samples.at(-1),dt=end.at-first.at;
  if(dt<2||samples.length<4)return;
  const speed=(first.distance-end.distance)/dt;
  if(speed<.4||Math.abs(speed-u.v)>.25*speed)return;
  for(let i=1;i<samples.length;i++){
   const a=samples[i-1],b=samples[i];
   if(Math.abs((a.distance-b.distance)/(b.at-a.at)-speed)>.35*speed)return
  }
  const result=distance/speed;
  if(result<=600)return Math.ceil(result)
 }
 return {sample,reset}
}

export function zoneState(s,z){
 if(!z)return;
 const key=LETTERS[z.i],hold=s.rules.holdTime||1,bar=z.bar||0;
 if(z.secured)return {key,label:'蓝方已稳固',tone:'ready',value:1};
 if(z.closed>s.time)return {key,label:'封锁 '+seconds(z.closed-s.time),tone:'caution',value:0};
 if(s.rules.mode==='eliminate'||s.rules.mode==='rotate'&&s.activeZone!==z.i||
  s.battle&&!frontIds(s.battle.phase).includes(z.i))return {key,label:'非当前目标',tone:'quiet',value:0};
 if(s.battle&&z.team===0){
  const held=Math.floor(z.held||0);
  return {key,label:(z.contest?'争夺中 · ':'')+'蓝方稳固 '+held+'/'+hold+' 秒',tone:z.contest?'hot':'go',value:held/hold}
 }
 const side=bar>0?'蓝':bar<0?'红':'';
 const owner=z.team===0?'蓝方控制':z.team===1?'红方控制':'中立';
 return {key,label:(z.contest?'争夺中':owner)+(side?' · '+side+' '+Math.floor(Math.abs(bar)*100)+'%':''),
  tone:z.contest?'hot':bar>0?'blue':bar<0?'red':'quiet',value:Math.abs(bar)}
}

export function objectiveInfo(s,u,t){
 if(!own(u,t))return;
 const task=s.tasks?.[u.i],op=s.battle?.op;
 const id=u.infil&&op?.id===u.i?op.zone:task?.kind==='focus'?s.activeZone:task?.zone;
 const z=s.zones[id]||s.zones[u.claimZone];
 if(!z)return;
 const zone={...zoneState(s,z),z};
 if(u.dead||u.out)return zone;
 const r=s.rules.radius,foot=s.battle&&u.foot?.length;
 let inside=0,nearest=Infinity;
 if(foot){
  for(let i=0;i+6<u.foot.length;i+=7){
   const d=Math.hypot(u.foot[i+1]/100-z.x,u.foot[i+2]/100-z.z);
   if(d<r)inside++;
   nearest=Math.min(nearest,d)
  }
 }else{nearest=radius(u,z);inside=Number(nearest<r)}
 const count=u.claimZone===z.i?u.occupying||0:0;
 let where=inside?(foot?'圈内 '+inside+' 人':'已入圈'):'距圈 '+metres(nearest-r);
 if(s.battle&&inside){
  if(u.infil)where+=' · 渗透中';
  else if(z.secured)where+=' · 已稳固';
  else if(z.closed>s.time)where+=' · 封锁中';
  else if(s.rules.mode!=='rotate'||s.activeZone===z.i)
   where+=count?(foot?' · 计入 '+count+' 人':' · 计入占领'):' · 未计入占领'
 }
 return {...zone,inside,count,where}
}

export function assignment(s,u,t){
 if(!own(u,t))return '';
 const task=s.tasks?.[u.i];
 if(u.jobSite)return '施工';
 if(u.infil)return '渗透';
 if(task){
  const letter=LETTERS[task.zone];
  if(task.duty)return (letter?letter+' ':'')+task.duty;
  return missionText(task)
 }
 return u.aa?'专职防空':u.stance==='scout'?'侦察':u.stance==='guard'?'转防':
  ({move:'机动',push:'推进',return:'归建',breach:'破障',target:'锁定'})[u.mode]||'待命'
}

export function decision(s,u,t,planning=false){
 if(!own(u,t))return;
 const task=s.tasks?.[u.i],zone=s.zones[task?.zone];
 const moving=u.v>.1&&u.path?.length;
 let state,why,tone;
 if(u.out)return {state:'已退场',why:'该分队已退出本局',tone:'quiet'};
 if(u.dead){
  if(u.heldBack)return {state:'梯队待命',why:'等待空出的进场名额',tone:'caution'};
  return {state:u.entry?'等待进场':'等待补员',why:'约 '+seconds(u.dead)+'后尝试进场',tone:'quiet'}
 }
 if(u.routeFailed){
  state=u.replanning?'重选路线':'前路受阻';
  why=u.replanning?'原路不通，正在改道':'暂时没有通路，可改派其他位置';tone='hot'
 }else if(u.pending){
  state='规划路线';why='正在寻找可通行的路线';tone='caution'
 }else if(planning){
  state=task||u.path?.length?'已部署':'等待命令';why='开战后执行当前部署';tone='quiet'
 }else if(u.paceHold==='queue'&&!moving){
  state='等待前队';why='前方通道拥挤，等待让行';tone='caution'
 }else if(u.paceHold==='contact'&&!moving){
  state='接敌停步';why='接触后暂缓推进，队员就地掩护';tone='hot'
 }else if(u.wait>.35&&u.path?.length){
  state=moving?'缓行':'等待通路';why='前路受阻，正在调整位置';tone='caution'
 }else if(u.stance==='scout'&&u.contact>=0){
  state=moving?'拉开距离':'侦察上报';why='保持观察，侦察时不主动开火';tone='ready'
 }else if(u.engage>=0){
  state=moving?'接敌推进':'正在交火';why=moving?'保持接触，继续靠近目标':'发现目标，暂停行军并交战';tone='hot'
 }else if(u.infil&&s.battle?.op?.id===u.i){
  state=s.battle.op.state;why='侦察员持续接入 8 秒后完成';tone='go'
 }else if(u.jobSite){
  const site=s.sites?.find(b=>b.team===t&&b.id===u.jobSite);
  state=site?.state||'工程任务';why=site?.paused?'施工暂停，等待人员就位':'派工班负责建造工事';tone='go'
 }else if(u.paceHold==='bypass'&&u.path?.length){
  state='绕行';why='调整路线，避开前方拥堵';tone='caution'
 }else if(u.regroup){
  state='集结中';why='等待本队集结';tone='caution'
 }else if(u.mode==='breach'){
  state='破障中';why='正在瞄准指定障碍';tone='go'
 }else if(u.mode==='target'){
  state='锁定目标';why='等待进入有效射界';tone='caution'
 }else if(u.path?.length){
  state=!moving?'准备机动':u.mode==='return'?'归建':u.mode==='push'?'推进':'机动';
  why=u.mode==='return'?'返回出发位置':u.mode==='move'?'沿指定路线机动':task?.duty?'按分工前往指定位置':'沿路线推进，遇敌交战';tone='go'
 }else if(u.aa){
  state='专职防空';why='专注防空，不攻击地面目标';tone='ready'
 }else if(task?.duty==='留守'){
  state='就地留守';why='稳固点由留守小组接管';tone='ready'
 }else if(u.stance==='guard'||task?.guard){
  state='就地固守';why='保持防守姿态，利用附近掩体';tone='ready'
 }else if(u.claimZone!=null&&u.occupying){
  state='占领中';why='已进入有效范围，计入据点控制';tone='ready'
 }else if(task?.kind==='reserve'){
  state='预备待命';why='保留机动能力，等待后续命令';tone='quiet'
 }else if(task?.duty){
  state=task.duty==='入点'?'目标警戒':task.duty+'待命';
  why=({支援:'在外围提供支援',侧翼:'掩护进点部队侧翼',接替:'等待前队需要接替'})[task.duty]||'按当前分工保持位置';tone='ready'
 }else if(zone&&radius(u,zone)<s.rules.radius){
  state='目标警戒';why='保持位置，等待控制权变化';tone='ready'
 }else if(u.stance==='scout'){
  state='保持观察';why='侦察时不主动开火';tone='ready'
 }else{
  state='原地待命';why=task?'等待后续机动':'没有机动任务';tone='quiet'
 }
 return {state,why,tone}
}

export function jobInfo(s,u,t){
 if(!own(u,t))return;
 const a=s.tasks?.[u.i],plan=s.plans?.[u.i];
 if(u.infil&&s.battle?.op?.id===u.i){
  const op=s.battle.op;
  return {name:LETTERS[op.zone]+' 信标 · '+op.state,value:op.progress/8,label:'接入 '+Math.floor(op.progress)+'/8 秒'}
 }
 const b=u.jobSite&&s.sites?.find(v=>v.team===t&&v.id===u.jobSite);
 if(b&&PROJECTS[b.kind]){
  const total=buildTime(b.kind,s.rules);
  return {name:PROJECTS[b.kind].name+' · '+b.state,value:b.progress/total,label:'施工 '+Math.floor(b.progress)+'/'+total+' 秒'}
 }
 if(a?.until)return {name:'限时增援 · '+seconds(a.until-s.time)+'后归建'};
 if(plan)return {name:plan.phase===1?'第一阶段 · '+triggerText(plan.trigger)+'后转为'+missionText(plan.second):'第二阶段 · '+missionText(plan.second)};
 return {name:a?.reason||'',stance:stanceName[u.stance]||''}
}

