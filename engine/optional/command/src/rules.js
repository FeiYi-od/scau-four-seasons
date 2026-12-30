import {mayReplace} from './forceLedger.js';
import {hasRole} from './specialty.js';
import {frontIds} from './breakthrough.js';
import {siege,battleResult,replaceLoss} from './siege.js';
import {chapters,expanded,ratio} from './organization.js';
import {opportunity} from './initiative.js';
import {accrueLines} from './fronts.js';
import {initWargame,adjudicateRealExercise} from './wargame.js';
// Authoritative victory conditions shared by single-player, the host and the lobby.
// Only these three choices come from the client. Score and reserve limits never do.
export const sizes=[4,8,12,16,24,32,48];
// A company owns four persistent slots. Battalions own 1, 2 or 4 companies (4, 8 or 16 units).
export function rules(config){
 if(siege(config)&&config.field==='campus'){
  const long=config.pace==='realism',size=long?156:60;
  return {operation:'siege',pace:long?'realism':'quick',roster:'battalion',size,field:'campus',mode:'control',difficulty:['easy','hard'].includes(config.difficulty)?config.difficulty:'normal',exercise:'real',brigades:size/12,groupsPerWing:long?17:5,armies:3,rotation:90,radius:32,target:2000,limit:long?6000:2400,sectorTime:long?1200:480,holdTime:long?45:10,cycles:1,stock:size}
 }
 const size=sizes.includes(config?.size)?config.size:4;
 const field=config?.field==='campus'?'campus':'lake',campus=field==='campus';
 const line=campus&&expanded(config)&&[16,32,48].includes(size);
 const brigades=line||size>=32?4:size>=16?2:1,armies=size/(4*brigades);
 const mode=['control','rotate','eliminate'].includes(config?.mode)?config.mode:'control';
 const difficulty=['easy','normal','hard'].includes(config?.difficulty)?config.difficulty:'normal';
 const real=config?.exercise==='real';
 const id=config?.chapter;
 const chapter=line&&mode==='control'&&real&&Number.isInteger(id)&&chapters[id]?.size===size?id:null;
 return {...(line?{roster:'battalion'}:{}),...(chapter!=null?{chapter}:{}),size,mode,field,difficulty,exercise:real?'real':'standard',brigades,armies,rotation:campus?90:ROTATION,radius:campus?32:20,
  target:mode==='eliminate'?size:mode==='rotate'?(campus?300:90):(campus?({4:480,8:900,12:1250,16:1400,24:1500,32:1700,48:2000})[size]:150),
  limit:chapter!=null?chapters[chapter].limit:campus?900:240,stock:mode==='eliminate'||real?0:size};
}

export const ROTATION=45;
export const REINFORCE=17;
const team=t=>t?'红方':'蓝方';
const counters=()=>({supplies:0,airShots:0,aaShots:0,intercepts:0,airKills:0,bonus:0,drops:0,captures:0,losses:0,reinforced:0,orders:0,shots:0,reports:0,transitions:0});
const eps=1e-7;

export function startMatch(r,points){
 const activeZone=r.mode==='rotate'?0:-1;
 const zones=points.map(([x,z,name],i)=>({x,z,name,i,bar:0,team:-1,contest:false}));
 const match={rules:r,activeZone,plans:Array(r.size*2).fill(null),planId:0,raids:[],commandLog:[[],[]],wrecks:[],wreckId:0,smokes:[],history:[],mvp:[],doctrines:['balanced','balanced'],wg:initWargame(r),zones,time:0,win:-1,reason:'',score:[0,0],kills:[0,0],
   stock:[r.stock,r.stock],stats:[counters(),counters()],timeline:[]};
 const label=r.mode==='rotate'?'首个焦点 · '+zones[0].name:r.mode==='control'?(r.field==='campus'?'全校九点争夺':'三点争夺'):'全歼演习';
 record(match,label+' · 双方各 '+r.size+' 队');
 return match;
}

// Reports contain public milestones only, never private routes, sightings or orders.
export function record(s,text,t=-1){
 s.timeline.push({at:s.time,text,t});
 if(s.timeline.length>48)s.timeline.splice(1,1);
}

export function loseUnit(s,v,attacker,log,call){
 // Reserve the replacement at loss time. Pending replacements remain in play
 // even when the stock counter has reached zero.
 const t=v.t,replace=s.stock[t]>0&&mayReplace(s,v);
 s.stats[t].losses++;
 const credited=attacker===1-t;
 if(credited)s.kills[attacker]++;
 if(replace)s.stock[t]--;
 Object.assign(v,{out:!replace,dead:replace?REINFORCE:1,hp:0,v:0,path:[],mode:'hold',
   lock:-1,engage:-1,breach:null,flash:0});
 replaceLoss(s,v);
 log(s,call(v)+(replace?' 退出战斗 · 等待补员':' 永久退出'),t);
 if(!credited)return;
 if(s.rules.mode==='eliminate')s.score[attacker]=s.kills[attacker];
 const count=s.kills[attacker];
 if(count===1)record(s,team(attacker)+' 首次击退对方编队',attacker);
 else if(count%4===0)record(s,team(attacker)+' 累计击退 '+count+' 队',attacker);
 if(replace&&!s.stock[t])record(s,team(t)+' 最后一次补员已安排',t);
}

function finish(s,win,reason){
 s.win=win;s.reason=reason;
 record(s,(win===2?'平局':team(win)+'获胜')+' · '+reason,win===2?-1:win);
}

function adjudicate(s){
 const left=[0,0],active=[0,0];
 for(const u of s.u)if(!u.out){left[u.t]++;if(!u.dead)active[u.t]++}
 if(!left[0]||!left[1]){
  if(!left[0]&&!left[1])finish(s,2,'双方编队全部退出');
  else finish(s,left[0]?0:1,'对方编队全部退出');
  return;
 }
 const reached=Math.max(...s.score)>=s.rules.target-eps;
 if(!reached&&s.time<s.rules.limit-eps)return;
 for(const [values,criterion] of [[s.score,'积分'],[s.kills,'击退数'],[active,'在场编队数']]){
  if(Math.abs(values[0]-values[1])<=eps)continue;
  const why=reached&&criterion==='积分'?'达到目标积分':(reached?'同时达标':'时间到')+' · '+criterion+'领先';
  finish(s,values[0]>values[1]?0:1,why);
  return;
 }
 finish(s,2,'积分、击退数和在场编队数相同');
}

function updateZone(s,z,dt,P,log){
 if(z.closed>s.time){z.contest=false;if(s.battle)z.present=false;return}
 const w=[0,0],ground=P.height(z.x,z.z)+1.7;
 const radius2=s.rules.radius**2;
 const inside=p=>(p.x-z.x)**2+(p.z-z.z)**2<radius2&&!P.hit(p.x,P.height(p.x,p.z)+1.7,p.z,z.x,ground,z.z,s.damage);
 for(const u of s.u)if(!u.dead&&!u.infil){
  if(s.battle&&u.men){
   let n=0;
   for(const p of u.men)if(p.hp&&inside(p))n++;
   if(n){u.occupying=n;u.claimZone=z.i;w[u.t]+=(hasRole(u,s.rules,0)?1.92:1.6)*n/u.cap}
  }else if(inside(u)){
   if(s.battle){u.occupying=1;u.claimZone=z.i}
   w[u.t]+=u.k===2?(hasRole(u,s.rules,0)?1.92:1.6)*ratio(u):1
  }
 }
 if(s.battle)z.present=w[0]>0&&w[0]>=w[1];
 z.contest=!!(w[0]&&w[1])&&(!s.battle||Math.max(...w)<Math.min(...w)*1.25);
 if(z.contest)return;
 const before=z.team;
 const capRate=s.rules.pace==='realism'?.026:s.rules.field==='campus'?.14:.22;
 z.bar=Math.max(-1,Math.min(1,z.bar+(w[0]-w[1])*dt*capRate));
 if(z.bar>=1)z.team=0;
 else if(z.bar<=-1)z.team=1;
 else if(z.team===0&&z.bar<=0||z.team===1&&z.bar>=0)z.team=-1;
 if(z.team===-1)return;
 if(z.team!==before){
  const text=team(z.team)+' 控制'+z.name;
  s.stats[z.team].captures++;
  record(s,text,z.team);log(s,text);
 }
 s.score[z.team]=Math.min(s.rules.target,Math.round((s.score[z.team]+dt)*1e6)/1e6);
}

export function sampleHistory(s,force=false){
 s.history??=[];
 const last=s.history.at(-1);
 if(!force&&last&&s.time-last.t<10)return;
 let u0=0,u1=0;
 for(const u of s.u||[])if(!u.dead&&!u.out){if(u.t===0)u0++;else u1++}
 const pt={t:Math.round(s.time),s0:Math.round(s.score[0]),s1:Math.round(s.score[1]),u0,u1};
 if(last&&last.t===pt.t)s.history[s.history.length-1]=pt;
 else s.history.push(pt);
 if(s.history.length>120)s.history.shift();
}
export function settleMatch(s,dt,P,log){
 if(s.battle){
  for(const u of s.u){u.occupying=0;u.claimZone=-1}
  for(const z of s.zones)if(!z.secured&&frontIds(s.battle.phase).includes(z.i))updateZone(s,z,dt,P,log);
  battleResult(s,dt,finish,record);sampleHistory(s,s.win>=0);return
 }
 if(s.rules.mode==='control'){
  for(const z of s.zones)updateZone(s,z,dt,P,log);
  accrueLines(s,dt,log);opportunity(s,dt,log,record);
 }else if(s.rules.mode==='rotate'){
  // Settle the elapsed interval first. At 45.00 the displayed, fresh objective
  // advances immediately; an unopposed zone never banks points while inactive.
  updateZone(s,s.zones[s.activeZone],dt,P,log);
  const next=Math.floor((s.time+eps)/s.rules.rotation)%s.zones.length;
  if(next!==s.activeZone&&s.time<s.rules.limit-eps&&Math.max(...s.score)<s.rules.target-eps){
   for(const z of s.zones)Object.assign(z,{team:-1,contest:false,bar:0});
   s.activeZone=next;
   const text='焦点轮换 · '+s.zones[next].name;
   record(s,text);log(s,text);
  }
 }
 // A points race and the real-exercise clock are mutually exclusive.
 if(s.rules.field==='campus'&&s.rules.mode==='control'&&s.rules.exercise==='real')adjudicateRealExercise(s,dt,finish);
 else adjudicate(s);
 sampleHistory(s,s.win!==-1);
}
