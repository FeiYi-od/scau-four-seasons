import {hasRole} from './specialty.js';
// R6 tactical combat modifiers: directional armor, combined-arms matchups,
// infantry cover mitigation, suppression and line-of-sight blocking smoke.
import {frontFor} from './battlefield.js';
export const SMOKE_RADIUS=11;
export const SMOKE_DURATION=14;
export const SMOKE_COOLDOWN=35;
const MAX_SMOKES=16;

export const DOCTRINES={
 balanced:{name:'合成标准',desc:'各兵种均衡配置，全能适应全校三线作战。',tankHp:1,tankDmg:1,infHp:1,infCover:0.65,speed:1,reconSpeed:1,vision:1,aaRange:1,airRefit:1},
 armor:{name:'重装突击',desc:'主战坦克战斗力 +15%、火力 +10%；侦察车移速 -8%。',tankHp:1.15,tankDmg:1.1,infHp:1,infCover:0.65,speed:1,reconSpeed:0.92,vision:1,aaRange:1,airRefit:1},
 aircav:{name:'空骑快反',desc:'全军移速 +10%、视野 +12%、航空整备缩短 18%。',tankHp:0.95,tankDmg:1,infHp:1,infCover:0.65,speed:1.1,reconSpeed:1.1,vision:1.12,aaRange:1,airRefit:0.82},
 infantry:{name:'机步防空',desc:'步兵战斗力 +22%、掩体减伤 45%、支援车防空射程 +12%。',tankHp:1,tankDmg:1,infHp:1.22,infCover:0.55,speed:1,reconSpeed:1,vision:1,aaRange:1.12,airRefit:1}
};
export const validDoctrine=d=>Object.prototype.hasOwnProperty.call(DOCTRINES,d)?d:'balanced';
export const doctrineOf=(s,t)=>DOCTRINES[validDoctrine(s?.doctrines?.[t])];
export const unitMaxHp=(k,eq,doc)=>Math.round(eq[k].hp*(k===1?doc.tankHp:k===2?doc.infHp:1));
export const unitSpeed=(k,eq,doc,s)=>eq[k].v*(k===0?doc.reconSpeed:doc.speed)*(s?.rules?.pace==='realism'?(k===2?.46:.64):s?.rules?.field==='campus'?0.76:1);
export const unitVision=(k,eq,doc,vet=0)=>Math.round(eq[k].vision*doc.vision*(vet>=2?1.1:vet>=1?1.05:1));
export const vetReloadScale=(vet,s)=>(vet>=2?0.88:vet>=1?0.93:1)*(s?.rules?.field==='campus'?1.35:1);

export function awardKill(s,attacker,victim,eq,log,call){
 if(!attacker||typeof attacker!=='object'||attacker.dead||attacker.out)return;
 attacker.kills=(attacker.kills||0)+1;
 const doc=doctrineOf(s,attacker.t);
 const nextVet=attacker.kills>=3?2:attacker.kills>=1?1:0;
 if(nextVet>(attacker.vet||0)){
  attacker.vet=nextVet;
  attacker.vision=unitVision(attacker.k,eq,doc,nextVet)*(hasRole(attacker,s.rules,1)?1.2:1);
  log?.(s,call(attacker)+(nextVet===2?' 晋升精锐 ★★（装填时间 -12% · 视野 +10%）':' 晋升老兵 ★（装填时间 -7% · 视野 +5%）'),attacker.t);
 }
 s.mvp??=[];
 let rec=s.mvp.find(r=>r.i===attacker.i);
 if(!rec){rec={i:attacker.i,t:attacker.t,k:attacker.k,slot:attacker.slot,kills:0,vet:0};s.mvp.push(rec)}
 rec.kills++;rec.vet=Math.max(rec.vet,attacker.vet||0);
}

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

// Test whether segment A->B intersects or starts inside any active smoke cloud.
export function smokeBlocks(s,ax,ay,az,bx,by,bz){
 const smokes=s?.smokes;
 if(!smokes?.length)return false;
 const dx=bx-ax,dy=by-ay,dz=bz-az,len2=dx*dx+dy*dy+dz*dz;
 if(len2<1e-6)return false;
 for(const m of smokes){
  if(m.until<=s.time)continue;
  const r=m.r||SMOKE_RADIUS,r2=r*r;
  const fx=m.x-ax,fy=m.y-ay,fz=m.z-az;
  const t=clamp((fx*dx+fy*dy+fz*dz)/len2,0,1);
  const px=ax+dx*t-m.x,py=ay+dy*t-m.y,pz=az+dz*t-m.z;
  if(px*px+py*py+pz*pz<=r2)return true;
 }
 return false;
}

export function tickSmokes(s){
 if(!s.smokes?.length)return;
 s.smokes=s.smokes.filter(m=>m.until>s.time);
}

export function deploySmoke(s,t,ids,P,log,call){
 s.smokes??=[];
 let count=0;
 for(const i of ids){
  const u=s.u[i];
  if(!u||u.t!==t||u.dead||u.out)continue;
  if((u.smokeCd||0)>0)continue;
  const dist=u.k===2?2.5:4.5;
  const x=u.x+Math.sin(u.yaw)*dist,z=u.z+Math.cos(u.yaw)*dist;
  const y=P.height(x,z)+2.4;
  if(s.smokes.length>=MAX_SMOKES)s.smokes.shift();
  s.smokes.push({id:++s.serial,t,x,y,z,r:SMOKE_RADIUS,at:s.time,until:s.time+SMOKE_DURATION});
  u.smokeCd=SMOKE_COOLDOWN;
  count++;
 }
 if(count){
  log?.(s,(count===1?call(s.u[ids.find(i=>s.u[i]?.t===t&&!s.u[i].dead)]):count+' 队')+' 施放烟幕 · 遮断直瞄 14 秒',t);
 }
 return count;
}

// Compute effective damage and tactical feedback tag.
// Frontal armor remains 1.0x so baseline lab & regression assertions (320 -> 272) stay exact.
export function combatDamage(attacker,defender,baseDamage,P,s){
 let mult=1,tag='';
 const attDoc=doctrineOf(s,attacker.t),defDoc=doctrineOf(s,defender.t);
 if(attacker.k===1)mult*=attDoc.tankDmg;
 const dx=attacker.x-defender.x,dz=attacker.z-defender.z,d=Math.hypot(dx,dz);
 // 1. Directional armor for vehicles (k !== 2)
 if(defender.k!==2&&d>1e-3){
  const incoming=Math.atan2(dx,dz);
  const angle=Math.abs(diff(incoming,defender.yaw));
  if(angle>2*Math.PI/3){mult*=1.6;tag='rear'}
  else if(angle>Math.PI/3){mult*=1.25;tag='flank'}
 }
 // 2. Combined-arms matchups (same-class and frontal tank duels stay 1.0x)
 if(attacker.k===2&&defender.k!==2&&d<=24){
  mult*=1.35;if(!tag)tag='ambush';
 }else if(attacker.k===3&&defender.k===2){
  mult*=1.35;
 }else if(attacker.k===0&&defender.k===2){
  mult*=1.2;
 }
 // 3. Infantry cover mitigation (uses footCover / guard cover state)
 if(defender.k===2){
  const inCover=!!defender.shelter||!!defender.covered||defender.stance==='guard'||
   (P?.footCover&&(()=>{const c=P.footCover(defender.x,defender.z,3.2,{from:[defender.x,defender.z]});return c&&Math.hypot(c[0]-defender.x,c[1]-defender.z)<=2.4})());
  if(inCover){
   mult*=defDoc.infCover;
   if(!tag)tag='cover';
  }
 }
 // 4. HOI4-style Encirclement / Cut-off supply penalty on campus fronts
 if(s?.rules?.field==='campus'&&s.rules.mode==='control'&&s.zones?.length===9){
  const lane=frontFor(s.rules,defender.army||0);
  const ownIdx=defender.t===0?lane*3:lane*3+2;
  const ownHomeZone=s.zones[ownIdx];
  if(ownHomeZone&&ownHomeZone.team===1-defender.t&&!ownHomeZone.contest&&!(ownHomeZone.closed>s.time)){
   mult*=1.12;
   if(!tag)tag='encircle';
  }
 }
 // 5. Deliberate wargame pacing on full-campus scale (2.4x longer firefights, lake tests untouched)
 if(s?.rules?.field==='campus')mult*=0.58;
 return {amount:Math.max(1,Math.round(baseDamage*mult)),tag,mult};
}

// Suppression gain on hit or nearby blast.
export function suppressAmount(attackerKind,defenderKind,amount){
 const base=attackerKind===3?26:attackerKind===1?22:attackerKind===0?14:12;
 const vuln=defenderKind===2?1.25:defenderKind===1?0.75:1;
 return Math.round((base+amount*0.2)*vuln);
}

export function applySuppression(u,delta){
 if(!u||u.dead||u.out||!(delta>0))return false;
 const before=u.sup||0;
 u.sup=clamp(before+delta,0,100);
 return before<50&&u.sup>=50;
}

export function decaySuppression(u,dt){
 if(u.smokeCd>0)u.smokeCd=Math.max(0,u.smokeCd-dt);
 if(!(u.sup>0))return;
 const rate=u.v<0.2&&(u.covered||u.stance==='guard')?22:15;
 u.sup=Math.max(0,u.sup-rate*dt);
}

export const isSuppressed=u=>(u?.sup||0)>=50;
export const speedScale=u=>isSuppressed(u)?0.7:1;
export const reloadScale=u=>isSuppressed(u)?1.4:1;
