import {footprint} from './areaEffects.js';
import {blastSites} from './earthworks.js';
// PLA Combined-Arms Real-Exercise Wargame Engine (R7)
// Implements Brigade Artillery (155mm HE & Remote Smoke), Director Random Events,
// Battalion HQ C2 cohesion, Real-Exercise Adjudication, and AAR Critique.
import {count,headcount,chapterTick} from './organization.js';
import {SMOKE_RADIUS,applySuppression} from './tactics.js';
import {boundsFor,provinces,frontFor} from './battlefield.js';

export const ARTILLERY_HE_CD=45;
export const ARTILLERY_SMOKE_CD=35;
const HE_FLIGHT=3.2;
const SMOKE_FLIGHT=2.2;
const GRID_COLS='ABCDEFGHIJKLMNOP';

export function gridCoord(x,z,r){
 const full=r?.field==='campus';
 const [x0,z0,x1,z1]=boundsFor(r||{field:'campus'});
 const cols=full?16:12,rows=10;
 const fx=Math.max(0,Math.min(cols-0.001,(x-x0)/((x1-x0)/cols)));
 const fz=Math.max(0,Math.min(rows-0.001,(z-z0)/((z1-z0)/rows)));
 const c=Math.floor(fx),row=Math.floor(fz);
 const qx=fx-c<0.5?0:1,qz=fz-row<0.5?0:1;
 return `${GRID_COLS[c]}${row+1}-${qz*2+qx+1}`;
}

export function initWargame(r){
 return {
  stage:0,
  artilleryCd:[0,0],
  smokeArtCd:[0,0],
  barrages:[],
  jamUntil:[[0,0,0],[0,0,0]],
  exposed:[], // [{x,z,t,until,label}]
  directorAlert:null, // {id,at,until,title,text,kind}
  nextEvent:75,
  eventCount:0,
  holdClock:[0,0],
  stats:[{artillery:0,smokeArt:0,jammed:0},{artillery:0,smokeArt:0,jammed:0}]
 };
}

export function exercisePhase(s){
 if(s.win>=0)return '演习讲评';
 if(s.time<=0)return '定下决心 · 战前部署';
 if(s.time<120)return '第一阶段 · 侦察与火力准备';
 if(s.time<360)return '第二阶段 · 破障突击与前沿交战';
 return '第三阶段 · 穿插分割与纵深夺控';
}

export function hqIntact(s,t,army){
 const per=4*(s.rules?.brigades||1);
 const idx=t*(s.rules?.size||4)+army*per;
 const hq=s.u?.[idx];
 return !!hq&&!hq.dead&&!hq.out;
}

export function isJammed(s,t,army){
 const until=s.wg?.jamUntil?.[t]?.[army]||0;
 return s.time<until;
}

export function callArtillery(s,t,o,P,log,record){
 if(!s.wg||s.rules?.field!=='campus')return 0;
 const kind=o.kind==='smoke'?'smoke':'he';
 const x=o.x,z=o.z;
 const [x0,z0,x1,z1]=boundsFor(s.rules);
 if(!Number.isFinite(x)||!Number.isFinite(z)||x<x0||x>x1||z<z0||z>z1)return 0;
 const cdArr=kind==='smoke'?s.wg.smokeArtCd:s.wg.artilleryCd;
 if(s.time<(cdArr[t]||0))return 0;

 // Check if friendly recon / unit has sight near target for precision fire correction
 const observed=s.u.some(u=>u.t===t&&!u.dead&&!u.out&&Math.hypot(u.x-x,u.z-z)<=u.vision*1.05);
 const flight=kind==='smoke'?SMOKE_FLIGHT:HE_FLIGHT;
 cdArr[t]=s.time+(kind==='smoke'?ARTILLERY_SMOKE_CD:ARTILLERY_HE_CD);
 s.wg.stats[t][kind==='smoke'?'smokeArt':'artillery']++;

 const id=++s.serial;
 const gc=gridCoord(x,z,s.rules);
 s.wg.barrages.push({
  id,t,kind,x,y:P.height(x,z),z,gc,at:s.time,impactAt:s.time+flight,
  radius:kind==='smoke'?22:28,observed,done:false,shells:kind==='smoke'?1:6,fired:0,nextShell:s.time+flight,kills:0,hits:0
 });
 const label=kind==='smoke'?`配属炮兵 · 远程烟幕 → ${gc} 格`:`配属炮兵 · 155mm 急袭 → ${gc} 格（6发齐射）`;
 log?.(s,label+(observed?'（侦察校射 · 高精度）':'（概略射击）')+' · '+flight.toFixed(1)+' 秒后着弹',t);
 record?.(s,(t?'红方':'蓝方')+' 实施'+label,t);
 return 1;
}

function aiArtillery(s,t,P,log,record){
 const wg=s.wg;if(!wg||s.rules?.field!=='campus'||s.time<35)return;
 const foe=1-t;
 // 1. If HE ready, look for enemy cluster visible to AI
 if(s.time>=(wg.artilleryCd[t]||0)){
  const seen=s.u.filter(u=>u.t===foe&&!u.dead&&!u.out&&s.sight?.[t]?.[u.i]===1);
  if(seen.length>=2){
   let best=null,bestCount=1;
   for(const a of seen){
    const near=seen.filter(b=>Math.hypot(a.x-b.x,a.z-b.z)<=26);
    if(near.length>bestCount){bestCount=near.length;best=near}
   }
   if(best&&bestCount>=2){
    const cx=best.reduce((v,u)=>v+u.x,0)/best.length,cz=best.reduce((v,u)=>v+u.z,0)/best.length;
    callArtillery(s,t,{kind:'he',x:cx,z:cz},P,log,record);
   }
  }
 }
 // 2. If Smoke ready and friendly battalion under heavy fire, lay protective smoke screen
 if(s.time>=(wg.smokeArtCd[t]||0)){
  const hurt=s.u.filter(u=>u.t===t&&!u.dead&&!u.out&&(u.sup||0)>=45&&u.engage>=0);
  if(hurt.length>=2){
   const u=hurt[0],e=s.u[u.engage];
   if(e&&!e.dead&&s.sight?.[t]?.[e.i]===1){
    const mx=u.x+(e.x-u.x)*0.35,mz=u.z+(e.z-u.z)*0.35;
    callArtillery(s,t,{kind:'smoke',x:mx,z:mz},P,log,record);
   }
  }
 }
}

export function tickWargame(s,dt,P,log,record,applyDamage,bot){
 const wg=s.wg;if(!wg||s.win>=0)return;
 if(wg.directorAlert&&s.time>wg.directorAlert.until)wg.directorAlert=null;
 if(wg.exposed.length)wg.exposed=wg.exposed.filter(e=>e.until>s.time);

 // Smart AI artillery & smoke doctrine (check every ~2s)
 if(s.rules?.difficulty!=='easy'&&Math.floor(s.time/2)>Math.floor((s.time-dt)/2)){
  if(bot===true||bot===1||bot===2)aiArtillery(s,1,P,log,record);
  if(bot===3||bot===2)aiArtillery(s,0,P,log,record);
 }

 // 1. Resolve incoming rolling artillery barrages (6 staggered shells over ~1.6s)
 for(const b of wg.barrages){
  if(b.done||s.time<b.nextShell)continue;
  if(b.kind==='smoke'){
   b.done=true;
   s.smokes??=[];
   for(const off of [-14,0,14]){
    const sx=b.x+off,sz=b.z+(off?4:0);
    if(s.smokes.length>=20)s.smokes.shift();
    s.smokes.push({id:++s.serial,t:b.t,x:sx,y:P.height(sx,sz)+2.4,z:sz,r:SMOKE_RADIUS+1.5,at:s.time,until:s.time+16});
   }
   log?.(s,'远程烟幕弹幕已落地，形成连片遮蔽墙',b.t);
   continue;
  }
  // Fire one shell of the 6-round rolling salvo
  const idx=b.fired++;
  b.nextShell=s.time+0.28;
  const spread=b.observed?b.radius*0.42:b.radius*0.72;
  const ang=idx*2.39996+(b.id%7);
  const r=idx===0?1.5:spread*(0.35+0.65*((idx%3)/2));
  const ex=b.x+Math.cos(ang)*r,ez=b.z+Math.sin(ang)*r,ey=P.height(ex,ez);
  // A fixed battery was deciding small matches disproportionately.
  blastSites(s,ex,ez,15,62,log);
  const shellPower=(b.observed?17:12)*Math.min(1,.58+s.rules.size*.012);
  for(const u of s.u){
   if(u.dead||u.out||u.t===b.t)continue;
   const blast=footprint(P,s,u,ex,ey+1.2,ez,15);
   if(!blast)continue;
   const falloff=1-.6*(blast.distance/15);
   const dmg=Math.max(4,Math.round(shellPower*falloff*(u.k===1?0.75:1.15)));
   applySuppression(u,Math.round(28*falloff));
   b.hits++;
   if(applyDamage(u,b.t,dmg,null,blast))b.kills++;
  }
  s.fx.push({audience:3,n:++s.serial,t:s.time-0.04,duration:0.04,arc:0,a:[ex,ey+24,ez],b:[ex,ey,ez],from:-1,to:-1,blocked:false,done:true,blast:true,raid:idx===0||idx===3});
  if(b.fired>=b.shells){
   b.done=true;
   const tag=b.gc?`（${b.gc} 格）`:'';
   if(b.t>=0)log?.(s,'155mm 炮火急袭完毕'+tag+(b.kills?' · 摧毁 '+b.kills+' 支敌分队':b.hits?' · 有效压制敌集群':' · 覆盖预定地域'),b.t);
  }
 }
 wg.barrages=wg.barrages.filter(b=>!b.done||s.time-b.nextShell<2.5);

 // 2. Zhu Rihe Director Random Events (Campus real-exercise only)
 if(!s.battle&&s.rules?.field==='campus'&&s.rules.exercise==='real'&&s.time>=wg.nextEvent&&wg.eventCount<5){
  wg.eventCount++;
  wg.nextEvent=s.time+95;
  const roll=wg.eventCount%3;
  if(roll===1){
   // Electronic Warfare Jamming on center or west battalion
   const lane=Math.floor((wg.eventCount-1)/3)%Math.max(1,s.rules.armies);
   for(let t=0;t<2;t++){
    wg.jamUntil[t][lane]=s.time+20;
    wg.stats[t].jammed++;
    for(const u of s.u)if(u.t===t&&u.army===lane&&!u.dead)applySuppression(u,28);
   }
   const msg=provinces[frontFor(s.rules,lane)]+'遭遇强电磁压制 · 第 '+(lane+1)+' 加强连通信受扰 20 秒，士气下降';
   wg.directorAlert={id:++s.serial,at:s.time,until:s.time+14,title:'导演部临机导调 · 电磁对抗',text:msg,kind:'ew'};
   log?.(s,'【导演部】'+msg);record?.(s,'导演部导调 · '+msg);
  }else if(roll===2){
   // Enemy HQ radio triangulation exposed
   for(let t=0;t<2;t++){
    const foe=1-t,per=4*(s.rules.brigades||1);
    const foeHq=s.u.find(u=>u.t===foe&&!u.dead&&!u.out&&u.slot%per===0);
    if(foeHq){
     const gc=gridCoord(foeHq.x,foeHq.z,s.rules);
     wg.exposed.push({x:foeHq.x,z:foeHq.z,t,until:s.time+14,label:'敌营指挥信号 '+gc});
    }
   }
   const msg='本方可见的指挥信号已标注在要图上，14 秒后消失';
   wg.directorAlert={id:++s.serial,at:s.time,until:s.time+13,title:'导演部情报通报 · 敌指挥节点暴露',text:msg,kind:'intel'};
   log?.(s,'【情报】'+msg);record?.(s,'电子侦察截获敌指挥节点');
  }else{
   // Director counter-battery artillery on contested central objective
   const hot=s.zones.find(z=>z.contest)||s.zones[4]||s.zones[1];
   if(hot){
    const gc=gridCoord(hot.x,hot.z,s.rules);
    wg.barrages.push({id:++s.serial,t:-1,kind:'he',x:hot.x,y:P.height(hot.x,hot.z),z:hot.z,gc,at:s.time,impactAt:s.time+6,radius:32,observed:false,done:false,shells:6,fired:0,nextShell:s.time+6,kills:0,hits:0});
    const msg=`监测到远程火力瞄准「${hot.name}」（${gc} 格），6 秒后覆盖，周边部队注意机动规避`;
    wg.directorAlert={id:++s.serial,at:s.time,until:s.time+9,title:'导演部特情 · 炮火覆盖预警',text:msg,kind:'warn'};
    log?.(s,'【预警】'+msg);record?.(s,'炮火覆盖预警 · '+hot.name);
   }
  }
 }
}

// Real-exercise adjudication (only when exercise === 'real' && field === 'campus')
export function adjudicateRealExercise(s,dt,finish){
 if(s.rules?.field!=='campus'||s.rules.exercise!=='real'||s.rules.mode!=='control')return false;
 const wg=s.wg;if(!wg)return false;
 const total=headcount(s.rules);
 const alive=[0,0],zones=[0,0];
 for(const u of s.u)if(!u.dead&&!u.out)alive[u.t]+=count(u);
 for(const z of s.zones)if((z.team===0||z.team===1)&&!z.contest&&!(z.closed>s.time))zones[z.team]++;

 // 1. Combat-ineffective threshold (< 35% intact strength)
 const minKeep=Math.ceil(total*35/100);
 if(s.time>15||!alive[0]||!alive[1]){
  if(alive[0]<minKeep&&alive[1]<minKeep&&s.rules.chapter==null){finish(s,2,'双方均突破实兵战损红线，导演部终止演习');return true}
  if(alive[1]<minKeep&&s.rules.chapter==null){finish(s,0,'红方地面兵力跌破 35% 战损红线，导演部判蓝方胜');return true}
  if(alive[0]<minKeep){finish(s,1,'蓝方地面兵力跌破 35% 战损红线，导演部判红方胜');return true}
 }
 if(chapterTick(s,dt,finish,alive,zones))return true;
 // 2. Operational dominance (>= 7 of 9 key objectives held for 20s)
 for(let t=0;t<2;t++){
  if(zones[t]>=7){
   wg.holdClock[t]+=dt;
   if(wg.holdClock[t]>=20-1e-7){
    finish(s,t,(t?'红方':'蓝方')+'控制全域 7 处以上要地并稳固 20 秒，导演部判胜');
    return true;
   }
  }else wg.holdClock[t]=0;
 }
 // 3. Time limit: combined effectiveness score (Zones*100 + Intact%*2)
 if(s.time>=s.rules.limit-1e-6){
  const eff0=zones[0]*100+Math.round(100*alive[0]/total)*2;
  const eff1=zones[1]*100+Math.round(100*alive[1]/total)*2;
  if(eff0!==eff1)finish(s,eff0>eff1?0:1,'演习时限到达 · 导演部综合控点与齐装率裁决');
  else finish(s,2,'演习时限到达 · 双方综合效能持平');
  return true;
 }
 return false;
}

export function wargameView(s,t){
 const wg=s.wg;if(!wg)return null;
 return {
  phase:exercisePhase(s),holdClock:wg.holdClock.map(x=>Math.floor((x+1e-7)*10)/10),
  heCd:Math.max(0,Math.ceil((wg.artilleryCd[t]||0)-s.time)),
  smokeCd:Math.max(0,Math.ceil((wg.smokeArtCd[t]||0)-s.time)),
  jam:[0,1,2].map(a=>Math.max(0,Math.ceil((wg.jamUntil[t]?.[a]||0)-s.time))),
  hq:[0,1,2].map(a=>hqIntact(s,t,a)),
  alert:wg.directorAlert&&s.time<=wg.directorAlert.until?wg.directorAlert:null,
  exposed:wg.exposed.filter(e=>e.t===t&&e.until>s.time),
  barrages:wg.barrages.filter(b=>b.t===t||b.t===-1||(b.done&&s.time-b.nextShell<2.2)||(!b.done&&b.kind==='he'&&s.time>=b.at)).map(({id,t:bt,kind,x,z,at,impactAt,radius,done})=>({id,t:bt,kind,x,z,at,impactAt,radius,done})),
  stats:wg.stats[t]
 };
}

export function directorAAR(s,t){
 const us=s.u.filter(u=>u.t===t),alive=us.reduce((n,u)=>n+count(u),0);
 const intact=Math.round(100*alive/Math.max(1,headcount(s.rules)));
 const st=s.stats[t],wSt=s.wg?.stats?.[t]||{artillery:0,smokeArt:0};
 const notes=[];
 if(wSt.artillery===0&&s.rules?.field==='campus')notes.push('【短板】全程未调用配属 155mm 远程炮兵实施火力准备，仅靠装甲集群硬冲易造成前沿高战损。');
 else if(wSt.artillery>=2)notes.push('【亮点】累计实施 '+wSt.artillery+' 次远程炮火急袭，有效压制敌方前沿防御体系。');
 if((st.reports||0)<3&&s.time>90)notes.push('【短板】侦察先导覆盖偏弱，建议前出侦察车与直升机查明敌情后再引导主力突击。');
 else notes.push('【亮点】战场侦察与情报上报积极（'+st.reports+' 次），为火力校射创造了有利条件。');
 if(intact>=65)notes.push('【评估】地面兵力保有率保持在 '+intact+'%，兵力保存良好，具备持续纵深作战能力。');
 else if(intact<45)notes.push('【警示】地面兵力保有率跌至 '+intact+'%，正面消耗过重，需加强烟幕遮蔽与侧翼穿插。');
 if(wSt.smokeArt>0)notes.push('【亮点】灵活运用远程烟幕弹幕掩护部队机动，降低了直瞄反坦克火力威胁。');
 return notes;
}
