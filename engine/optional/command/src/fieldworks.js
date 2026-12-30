import {expanded,recoverCap} from './organization.js';
export const PROJECTS={
 sand:{name:'沙袋墙',cost:20,seconds:7,hp:90,desc:'低矮掩体，遮挡低位直射',size:[2.5,.5,1.26]},
 stop:{name:'反坦克障碍',cost:38,seconds:14,hp:270,desc:'阻挡车辆，耐久较高',size:[3,1,1.67]},
 nest:{name:'机枪阵地',cost:60,seconds:21,hp:145,desc:'附近有步兵值守时自动交战',size:[1.5,1,1.48]},
 tower:{name:'瞭望塔',cost:52,seconds:25,hp:100,desc:'步兵值守时扩大观察范围',size:[1.5,1.5,6.1]},
 cover:{name:'掩体',cost:45,seconds:12,hp:180,desc:'高墙，阻挡通行和直射'},
 aid:{name:'救护站',cost:55,seconds:16,hp:120,desc:'恢复附近伤员状态，不补员'}
};
export const buildTime=(kind,r)=>PROJECTS[kind].seconds*(r?.pace==='realism'?6:1);
export const maxWorks=r=>r?.pace==='realism'?12:8;
export const workEnabled=r=>expanded(r)&&r.mode==='control';
export const safePoint=(p,t,now)=>!!p&&p.team===t&&!p.contest&&!(p.closed>now);
const inRing=(s,u,z)=>(u.x-z.x)**2+(u.z-z.z)**2<s.rules.radius**2;
export function workCrew(s,t,z){
 return s.u.some(u=>u.t===t&&u.k===2&&!u.dead&&!u.out&&inRing(s,u,z))
}
function change(s,note,t,text){if(note)note(s,text,t)}
export function construct(s,t,o,log){
 if(!workEnabled(s.rules)||!Number.isInteger(o.zone)||s.win>=0)return 0;
 const z=s.zones[o.zone],set=s.engineers?.[t];if(!set||!z)return 0;
 const job=z.work;
 if(o.kind==='remove'){
  if(!job||job.team!==t)return 0;
  const d=job.built?0:Math.floor(PROJECTS[job.kind].cost*.5);
  set.supply=Math.min(120,set.supply+d);delete z.work;
  change(s,log,t,z.name+' · '+(d?'撤销施工，返还 '+d+' 物资':'工事已拆除'));return 1
 }
 if(s.sites?.filter(b=>b.team===t).length>=maxWorks(s.rules))return 0;
 if(job||!['aid','cover','sand','stop','nest','tower'].includes(o.kind)||!safePoint(z,t,s.time)||!workCrew(s,t,z))return 0;
 const a=PROJECTS[o.kind];
 if(set.supply<a.cost||s.zones.filter(p=>p.work?.team===t).length>=3)return 0;
 set.supply-=a.cost;
 z.work={kind:o.kind,team:t,progress:0,built:false,paused:false,hp:a.hp};
 change(s,log,t,z.name+' · 开始修建'+a.name);return 1
}
// These are abstract objective upgrades. They never change the campus mesh
// or grant visibility to a hidden ground unit.
export function protect(s,v,dmg,log){
 if(!s.engineers)return dmg;
 for(const p of s.zones){
  const f=p.work;if(!f?.built||f.team!==v.t||p.closed>s.time||!inRing(s,v,p))continue;
  if(f.siteId)continue;
  const absorbed=f.kind==='cover'?Math.min(f.hp,Math.round(dmg*.28)):0;
  f.hp-=Math.max(1,absorbed||Math.round(dmg*.14));
  if(f.hp<=0){delete p.work;change(s,log,v.t,p.name+' · 工事损毁')}
  return Math.max(1,dmg-absorbed)
 }
 return dmg
}
export function tickWorks(s,dt,bot,log){
 if(!s.engineers)return;
 for(const t of [0,1]){
  const e=s.engineers[t];
  if(s.time>=e.next){e.supply=Math.min(e.supply+20,120);e.next=s.time+60}
  if(s.battle||!(bot===2||(!t&&bot===3)||(t&&(bot===true||bot===1)))||s.time<e.review)continue;
  e.review=s.time+(s.rules.difficulty==='easy'?21:9);
  const list=s.zones.filter(p=>!p.work&&safePoint(p,t,s.time)&&workCrew(s,t,p));
  if(!list.length)continue;
  const z=list.find(p=>p.i%3===1)||list[0];
  const need=s.u.some(u=>u.t===t&&!u.dead&&u.k===2&&u.sup>20&&inRing(s,u,z));
  construct(s,t,{zone:z.i,kind:need&&e.supply>=55?'aid':s.battle&&e.supply>=60&&z.i%2?'nest':s.battle&&e.supply>=52?'tower':'cover'},log)
 }
 for(const z of s.zones){
  const w=z.work;if(!w)continue;
  if(z.team!==w.team){change(s,log,w.team,z.name+' · 工事失去控制');delete z.work;continue}
  if(!w.built){
   const p={seconds:buildTime(w.kind,s.rules)};
   w.paused=!safePoint(z,w.team,s.time)||!workCrew(s,w.team,z);
   if(!w.paused)w.progress=Math.min(p.seconds,Math.round((w.progress+dt)*1000)/1000);
   if(w.progress>=p.seconds){w.built=true;change(s,log,w.team,z.name+' · '+p.name+'完工')}
  }else if(w.kind==='aid'&&safePoint(z,w.team,s.time)){
   for(const u of s.u)if(!u.dead&&u.k===2&&u.t===w.team&&inRing(s,u,z)){
    u.sup=Math.max(0,(u.sup||0)-dt*12);
    if(u.engage<0)u.hp=Math.min(recoverCap(u),u.hp+dt*2)
   }
  }
 }
}
export function commandView(s,t){
 if(!s.engineers)return;
 const {supply,next}=s.engineers[t];
 return {supply,next,active:s.sites?s.sites.filter(b=>b.team===t).length:s.zones.filter(z=>z.work?.team===t).length}
}
