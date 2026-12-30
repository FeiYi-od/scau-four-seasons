import {prepareField,reviewProjects} from './fieldEngineering.js';
import {openSurface} from './openField.js';
import {ledger} from './forceLedger.js';
import {hasRole,specialists} from './specialty.js';
import {available,changeSector,claiming,delegated,distance,distribution,laneReport,resetDuty} from './sectorCommand.js';
import {postRoom} from './footTraffic.js';
import {initialSeats} from './sectorSpace.js';
// West-to-east breakthrough. Moving the gates never teleports the field units.
import {entryPoint,frontIds,laneFor,gateHeading,gates} from './breakthrough.js';
export {frontIds} from './breakthrough.js';
import {headcount} from './organization.js';
export const siege=r=>r?.operation==='siege';

export const siegeConfig=(team=0,pace='quick')=>({pace,field:'campus',operation:'siege',mode:'control',size:pace==='realism'?156:60,exercise:'real',roster:'battalion',difficulty:'normal',team,entry:'siege'});
const alphabet='ABCDEFGHI';
export function initSiege(s,terrain){
 if(!siege(s.rules))return;
 const r=s.rules,stock=headcount(r)*r.cycles;
 const realistic=r.pace==='realism',capacity=realistic?1440:420;
 // Hold half a company back from the two middle approaches for the
 // last sector. Unused admissions carry over. The total stays unchanged.
 const defence=realistic?[510,930,1350,1770,2205]:[179,358,448,626,1074];
 s.battle={tickets:capacity,capacity,defence,bonus:realistic?780:315,spent:0,phase:0,hold:0,deadline:r.sectorTime,arrived:[0,0],reserves:[stock,stock],intel:[0,0],ops:[null,null],review:[0,0]};
 // Count approaches on the unmodified terrain once per match. A temporary
 // work, a passing unit or a new room cannot reshuffle the whole formation.
 if(terrain?.segment)s.battle.openGround=s.zones.map(z=>openSurface(terrain,z));
 if(terrain?.segment)s.battle.approaches=s.zones.map(z=>postRoom(terrain,z.x,z.z));
 for(const z of s.zones){z.team=1;z.bar=-1}
 for(const u of s.u){
  const local=u.slot%(r.brigades*4),block=r.pace==='realism'?u.group%17:local>>2;
  let at=(block&&u.t?(r.pace==='realism'?6:4):0)+(r.pace==='realism'?[0,18,40,65,96,127,160,195,232,272,312,355,400,450,510,570,72]:[0,14,39,70,24])[block]+(block?u.army*2+(r.pace==='realism'&&local<48?local%3:local%4)*1.35:0);
  // Attacker has shorter reinforcement intervals. The defence releases
  // follow-on companies by line, with a timed fallback during a long siege.
  if(at&&!u.t)at*=r.pace==='realism'?.62:.82;
  // Preserve the first vehicle's call-up. Space later releases in the
  // same column so a whole company cannot arrive in one bend together.
  if(u.k!==2)at+=(local%4)*(realistic?12:6)+u.army*(realistic?2.8:1.6);
  if(u.t&&block<(r.pace==='realism'?16:4)){
   const line=r.pace==='realism'?block<5?0:block<8?1:block<11?2:block<14?3:4:block;
   if(line){u.wave=line;at=Math.max(at,line*(r.pace==='realism'?750:245)+(block%4)*9+u.army*3+local%3*2)}
  }
  if(!at){s.battle.arrived[u.t]+=u.people;continue}
  u.entry=at;u.dead=at;u.hp=0;u.people=0
 }
 s.timeline[0].text='向东突破 · 红方预先控制阵地 · 蓝方依次推进至 I'
}
export function siegeView(s,t){
 const b=s.battle;if(!b)return;
 const a=b.ops[t],now=s.time,alert=b.ops[1-t];
 const wait=s.u.filter(u=>u.t===t&&u.dead&&!u.out).sort((a,b)=>a.dead-b.dead);
 return {ledger:ledger(s,t),defence:b.defence,tickets:b.tickets,capacity:b.capacity,bonus:b.bonus,spent:b.spent,phase:b.phase,hold:Math.floor(b.hold*10)/10,deadline:b.deadline,overtimeAt:b.overtimeAt,carried:b.carried||0,arrived:b.arrived[t],reserves:b.reserves[t],
  queued:wait.filter(u=>u.heldBack).length,waiting:wait.length,next:Math.ceil(wait.find(u=>!u.heldBack)?.dead||0),cool:Math.max(0,Math.ceil(b.intel[t]-now)),
  op:a?{zone:a.zone,id:a.id,progress:Math.floor(a.progress*10)/10,state:a.state}:null,alarm:alert?.progress>3?alert.zone:-1}
}
export function replaceLoss(s,u){
 if(!s.battle)return;
 const b=s.battle;
 if(b.ops[u.t]?.id===u.i)b.ops[u.t]=null;
 delete u.jobSite;delete u.infil;delete u.shelter;
 if(u.out)return;
 const job=s.tasks[u.i];
 if(job?.sector!=null){resetDuty(job);delete job.handoff;job.next=0;job.reason='补员归建';delete job.transferAt}
 if((u.cycles||0)>=s.rules.cycles){u.out=true;u.dead=1;return}
 u.cycles=(u.cycles||0)+1;u.second=true;b.reserves[u.t]-=u.cap;
 const delay=s.rules.pace==='realism'?(u.t?165:105):(u.t?38:28);
 u.entry=(Math.floor((s.time+delay*.5)/delay)+1)*delay+u.slot%4*1.6+u.army*2;
 u.dead=u.entry-s.time
}
export function arrive(s,u,P,eq,hull){
 // If the original entry is occupied, try a different gate belonging to
 // the same sector. Keep waiting instead of stacking actors in one place.
 const options=[u.home,...s.u.filter(v=>v!==u&&v.t===u.t&&u.army===v.army).map(v=>v.home)];
 // A waiting column can occupy all original parking slots. Search the
 // immediate neighbourhood of its own entry, never a capture point.
 for(let j=0;j<36;j++){
  const angle=(u.slot*1.31+j*2.39996),d=8+Math.floor(j/9)*6;
  options.push([Math.round(u.home[0]+Math.cos(angle)*d),Math.round(u.home[1]+Math.sin(angle)*d)])
 }
 // Pick the open entrance on the same side as the assigned destination.
 // Cross-traffic through a narrow central passage used to start at the gate.
 if(u.k===2&&s.battle){
  const task=s.tasks[u.i],ids=frontIds(s.battle.phase);
  const target=s.zones[task?.zone??ids[laneFor(u,s.rules)%ids.length]];
  const rank=([x,z])=>Math.abs(z-target.z)*.92+Math.hypot(x-u.home[0],z-u.home[1])*.25;
  if(target){
   // A rear echelon may have a different lane from its parent column.
   // On a constrained front try the OTHER valid, friendly entry pads for
   // the current sector before sending a reinforcement over the occupied
   // bridge twice. Never move people who have already entered the world.
   if(s.battle.phase>0&&ids.some(i=>s.battle.approaches?.[i]<=3)){
    const best=Math.min(...options.map(rank));
    const pads=gates[s.battle.phase+u.t].filter(p=>rank(p)<best-105);
    if(pads.length)options.push(...pads)
   }
   options.sort((a,b)=>rank(a)-rank(b))
  }
 }
 for(const [x,z] of options){
  const m=eq[u.k];
  if(s.u.some(v=>!v.dead&&v!==u&&Math.hypot(v.x-x,v.z-z)<(u.k===2&&v.k===2?23:u.k!==2&&v.k!==2?16:9)))continue;
  if(u.k===2&&s.u.some(v=>!v.dead&&v!==u&&v.men?.some(p=>p.hp&&(p.x-x)**2+(p.z-z)**2<11**2)))continue;
  // The old unit can have died facing a different direction. Test the
  // actual heading assigned to the replacement before accepting this cell.
  if(!P.clear(x,z,m.r)||!hull(x,z,gateHeading(u.t),m,s.damage))continue;
  if(P.connected&&!P.connected(...u.home,x,z,m.r))continue;
  return [x,z]
 }
}
export function sectorOrders(s,t,o,dispatch,log){
 const b=s.battle;if(!b)return 0;
 const ids=frontIds(b.phase),auto=o.front===-1;
 if(!Number.isInteger(o.front)||o.front< -1||o.front>=ids.length)return 0;
 if(!auto&&s.zones[ids[o.front]].secured)return 0;
 const units=s.u.filter(v=>v.t===t&&!v.out&&!v.jobSite&&!v.infil&&o.ids.includes(v.i));
 const allocation=auto?distribution(s,t,units):null;
 let n=0;
 for(const zone of ids){
  if(s.zones[zone].secured)continue;
  const list=units.filter(v=>(auto?allocation.get(v):ids[o.front])===zone),incoming=[];
  for(const group of new Set(list.map(v=>v.group))){
   const members=list.filter(v=>v.group===group),prior=members.map(u=>s.tasks[u.i]);
   n+=dispatch({mode:'assign',kind:'zone',ids:members.map(v=>v.i),zone,formation:o.formation,stance:o.stance});
   // dispatch can legally accept only part of a group. Never mutate the
   // previous task of a unit whose new order was rejected.
   members.forEach((u,j)=>{
    const a=s.tasks[u.i];
    if(!a||a===prior[j]||a.zone!==zone)return;
    delete u.manualOrder;delete u.retryOrder;u.recoveries=0;
    a.sector=ids.indexOf(zone);a.autoSector=auto;
    if(u.k===2&&!u.dead)incoming.push(u);
    a.reason=auto?(u.dead?'梯队待命':ids.length>1?'两翼分流':'协同推进'):'指定目标'
   })
  }
  initialSeats(s,incoming,s.zones[zone])
 }
 if(n)log(s,'指挥部 · 第 '+(b.phase+1)+' 区已下令 '+n+' 队',t);
 return n
}
export function infiltrate(s,t,o,base,log){
 const b=s.battle;if(!b)return 0;
 const a=b.ops[t];
 if(o.action==='cancel'){
  if(!a)return 0;
  const u=s.u[a.id];delete u.infil;u.safe=false;
  if(!o.assigned)u.manualOrder=true;
  base(s,t,{mode:'hold',ids:[u.i]});b.ops[t]=null;return 1
 }
 const z=s.zones[o.zone];
 if(a||s.time<b.intel[t]||!Number.isInteger(o.zone)||!z||z.secured||!frontIds(b.phase).includes(z.i)||z.team===t||z.closed>s.time)return 0;
 const u=s.u.filter(v=>v.t===t&&v.k===2&&!v.dead&&!v.jobSite&&!s.plans[v.i]&&o.ids.includes(v.i))
  .sort((a,c)=>Math.hypot(a.x-z.x,a.z-z.z)-Math.hypot(c.x-z.x,c.z-z.z)+30*(hasRole(c,s.rules,1)-hasRole(a,s.rules,1)))[0];
 if(!u||!base(s,t,{mode:'move',x:z.x,z:z.z,ids:[u.i]}))return 0;
 u.safe=true;u.infil=true;u.stance='assault';s.tasks[u.i]=null;
 u.manualOrder=true;delete u.changeLine;
 b.ops[t]={id:u.i,zone:z.i,progress:0,state:'前往终端'};
 log(s,'渗透任务 · 信标 '+alphabet[z.i]+'，暴露时读条中断',t);return 1
}
export function tickRelay(s,dt,seen,log){
 const b=s.battle;if(!b)return;
 for(const t of [0,1]){
  const a=b.ops[t];if(!a)continue;
  const u=s.u[a.id],z=s.zones[a.zone];
  const clear=()=>{if(u.infil){delete u.infil;u.safe=false}b.ops[t]=null};
  if(!u.infil||u.dead||z.secured||!frontIds(b.phase).includes(z.i)||z.team===t||u.routeFailed){clear();continue}
  const here=specialists(u,s.rules,1,3).some(m=>Math.hypot(m.x-z.x,m.z-z.z)<8);
  const detected=seen(s,1-t,u.i);
  a.state=!here?'赶赴信标':detected?'暴露 · 中断':z.closed>s.time?'封锁中':'正在接入';
  a.progress=here&&!detected&&!(z.closed>s.time)?a.progress+dt:0;
  if(a.progress<8-1e-6)continue;
  z.bar=t?-1:1;z.team=t;s.stats[t].captures++;s.engineers[t].supply=Math.min(120,s.engineers[t].supply+20);
  b.intel[t]=s.time+70;log(s,alphabet[z.i]+' 信标接入完成 · 获得 20 物资',t);clear()
 }
}
export function battleResult(s,dt,finish,record){
 const b=s.battle,ids=frontIds(b.phase);
 // Count people, not squad eliminations. A new arrival adds to both sides
 // of this difference. Waiting and wounded survivors consume no tickets.
 if(b.tickets!=null){
  let alive=0;
  for(const u of s.u)if(!u.t&&!u.dead&&!u.out)alive+=u.people||0;
  const losses=Math.max(b.spent,b.arrived[0]-alive);
  b.tickets=Math.max(0,b.tickets-(losses-b.spent));b.spent=losses;
  if(!b.tickets)return finish(s,1,'进攻方兵力票耗尽')
 }
 for(const i of ids){
  const z=s.zones[i];if(z.secured)continue;
  const holding=z.team===0&&!z.contest&&!(z.closed>s.time)&&(z.present??s.u.some(u=>u.t===0&&!u.dead&&Math.hypot(u.x-z.x,u.z-z.z)<s.rules.radius));
  z.held=holding?(z.held||0)+dt:z.team===0?(z.held||0):0;
  if(z.held<s.rules.holdTime-1e-6)continue;
  z.held=s.rules.holdTime;z.secured=true;z.bar=1;
  record(s,alphabet[i]+' 已稳固 · 留守小组接管，其余按任务转移');
  const rest=ids.find(id=>!s.zones[id].secured);
  if(rest!=null){
   const moving=s.u.filter(u=>s.tasks[u.i]?.zone===i&&s.tasks[u.i].sector!=null);
   const strength=moving.filter(u=>!u.t&&u.k===2&&!u.dead&&delegated(s,u));
   const guards=strength.filter(u=>claiming(s,u,z))
    .sort((a,b)=>a.people-b.people||a.i-b.i)
    .slice(0,Math.min(2,Math.floor(strength.length/5)));
   const next=s.zones[rest],delayed=[0,0];
   moving.sort((a,b)=>distance(a,next)-distance(b,next)||a.i-b.i);
   for(const u of moving){
    const a=s.tasks[u.i],guard=guards.includes(u);
    const delay=u.dead||guard?0:Math.floor(delayed[u.t]++/4)*(s.rules.pace==='realism'?1.2:.45);
    changeSector(s,u,rest,guard?'留守已稳固点':'转援 '+alphabet[rest],delay,undefined,!guard);
    if(guard){a.held=i;a.duty='留守';a.since=s.time;a.next=Infinity}
   }
   b.rotate=[0,0]
  }
 }
 b.hold=Math.max(0,...ids.map(i=>s.zones[i].secured?0:s.zones[i].held||0));
 const captured=ids.filter(i=>s.zones[i].secured).length;
 if(!s.u.some(u=>!u.t&&!u.out))return finish(s,1,'进攻方所有梯队退场');
 // Require occupation of the command post even if all defenders are gone.
 if(!s.u.some(u=>!u.t&&u.dead&&!u.out)&&s.u.reduce((n,u)=>n+(!u.t&&!u.dead?u.people:0),0)<(s.rules.pace==='realism'?15:5)){
  b.exhausted=(b.exhausted||0)+dt;
  if(b.exhausted>=60&&captured!==ids.length&&!ids.some(i=>!s.zones[i].secured&&s.zones[i].team===0&&s.u.some(v=>!v.dead&&!v.t&&Math.hypot(v.x-s.zones[i].x,v.z-s.zones[i].z)<s.rules.radius)))return finish(s,1,'蓝方后备耗尽，不足一班持续 60 秒')
 }else b.exhausted=0;
 if(captured===ids.length){
  if(b.phase===4)return finish(s,0,'蓝方攻占 I 启林南操场');
  for(const i of ids){s.zones[i].contest=false;s.zones[i].bar=1}
  if(b.tickets!=null){
   const credit=Math.min(b.bonus,b.capacity-b.tickets);
   b.tickets+=credit;
   if(credit)record(s,'突破补充 +'+credit+' 兵力票 · 剩余 '+b.tickets)
  }
  b.phase++;b.hold=0;
  // Minutes earned by a fast breakthrough can cover part of a later crossing.
  // Recompute from elapsed game time, so no second is minted or spent twice.
  const bank=Math.max(0,b.phase*s.rules.sectorTime-s.time);
  // The first transfer is short. The longer crossings after it may use
  // at most one extra sector of time earned on earlier objectives.
  const cap=s.rules.pace==='realism'?240:b.phase===1?180:s.rules.sectorTime;
  b.carried=15*Math.floor(Math.min(bank,cap)/15);
  b.deadline=Math.min(s.rules.limit,s.time+s.rules.sectorTime+b.carried);
  // A captured sector brings up a finite number of fresh reserve squads,
  // only for positions already lost. These march from the new gate.
  let relief=s.rules.pace==='realism'?36:8;
  for(const u of s.u){
   u.home=entryPoint(s.rules,u.slot,u.t,b.phase);
   if(!u.t&&u.k===2&&u.out&&relief>0&&s.stock[0]>0&&b.reserves[0]>=u.cap){
    // A reassigned reserve occupies an existing replacement entitlement.
    s.stock[0]--;b.reserves[0]-=u.cap;u.cycles=(u.cycles||0)+1;
    u.out=false;u.dead=3+relief*(s.rules.pace==='realism'?2:1);u.entry=s.time+u.dead;u.second=true;relief--;
    const lane=laneFor(u,s.rules)%frontIds(b.phase).length;
    if(!u.manualOrder)s.tasks[u.i]={kind:'zone',formation:'auto',zone:frontIds(b.phase)[lane],sector:lane,
      autoSector:true,reason:'梯队待命',next:s.time}
   }
   if(u.wave===b.phase&&u.dead&&!u.out&&!u.cycles){
    u.dead=Math.min(u.dead,1+u.slot%12*(s.rules.pace==='realism'?5:1.2)+u.army*2);
    u.entry=s.time+u.dead;delete u.wave
   }
  }
  // Only explicit sector orders roll forward. A manual rally, hold or
  // drawn movement remains bound to the player's chosen destination.
  for(const t of [0,1]){
   const units=s.u.filter(u=>u.t===t&&s.tasks[u.i]?.sector!=null&&ids.includes(s.tasks[u.i].zone));
   const assignment=distribution(s,t,units),rank=[0,0];
   const dist=u=>distance(u,s.zones[assignment.get(u)]);
   units.sort((a,b)=>dist(a)-dist(b)||a.i-b.i);
   for(const u of units){
    const id=assignment.get(u),lane=frontIds(b.phase).indexOf(id);
    const wait=u.dead?0:Math.floor(rank[lane]++/4)*(s.rules.pace==='realism'?.9:.4);
    changeSector(s,u,id,'转入 '+alphabet[id],wait,undefined,true);
    delete s.tasks[u.i].transferAt
   }
  }
  b.rotate=[0,0];b.moveAt=[s.time+15,s.time+15];
  const msg='第 '+(b.phase+1)+' 区开放 · '+frontIds(b.phase).map(i=>alphabet[i]).join(' / ')+(b.carried?' · 结转 '+b.carried+' 秒':'');
  record(s,msg);s.events.unshift({at:s.time,text:msg,t:-1});
  for(const e of s.engineers)e.supply=Math.min(120,e.supply+30)
 }else if(b.overtimeAt!=null||s.time>=b.deadline-1e-6){
  // Only a live contest or capture of the final flag can trigger overtime.
  // The bar alone may be stale. Occupation comes from the normal sight test.
  const z=s.zones[ids[0]];
  const pushing=s.rules.pace==='quick'&&ids.length===1&&!(z.closed>s.time)&&
   (z.contest||z.present&&(z.team===0||z.bar> -1+1e-6))&&
   s.u.some(u=>!u.t&&!u.dead&&!u.out&&!u.infil&&u.claimZone===z.i&&u.occupying>0);
  if(b.overtimeAt==null&&pushing){
   b.overtimeAt=s.time;b.deadline=s.time+60;
   s.rules.limit=Math.max(s.rules.limit,b.deadline);
   record(s,'终点争夺加时 · 最多 60 秒，停止争夺 3 秒即结束');
   return
  }
  if(b.overtimeAt!=null){
   if(pushing)delete b.lostAt;else b.lostAt??=s.time;
   if(s.time<b.deadline-1e-6&&!(s.time-b.lostAt>=3-1e-6))return;
   return finish(s,1,'防守方守住终点 · 加时结束')
  }
  return finish(s,1,'防守方守住第 '+(b.phase+1)+' 区')
 }
}
// A failed automated relay run is a temporary detour. Manual infiltration
// always belongs to the player, including the decision to abandon it.
function reviewRelay(s,t,order){
 const b=s.battle,a=b.ops[t];
 if(!a?.automatic)return;
 const u=s.u[a.id],now=s.time,d=distance(u,s.zones[a.zone]);
 if(d<a.best-3||a.progress>0){a.best=d;a.advanced=now}
 if(!u.dead&&u.infil&&!a.progress&&(now-a.advanced>=30||now-a.started>=80)&&
  order(s,t,{mode:'infil',action:'cancel',assigned:true,ids:[u.i]})){
  b.runnerAt??=[0,0];b.runnerAt[t]=now+55
 }
}

export function battleAI(s,t,order,P){
 const b=s.battle,now=s.time;
 if(!b||now<b.review[t])return;
 b.review[t]=now+(s.rules.difficulty==='easy'?10:5);
 reviewRelay(s,t,order);
 reviewProjects(s,t,order);
 const us=s.u.filter(u=>u.t===t&&!u.out&&delegated(s,u));
 const idle=us.filter(u=>!s.tasks[u.i]&&!u.pending&&!u.retryOrder&&!u.path.length&&u.engage<0&&
   u.mode!=='target'&&u.mode!=='breach'&&u.mode!=='return');
 if(idle.length)order(s,t,{mode:'front',front:-1,ids:idle.map(u=>u.i)});
 const spare=us.filter(u=>{
  const a=s.tasks[u.i];
  return a?.autoSector&&a.held==null&&a.duty!=='入点'&&u.k===2&&available(s,u)&&
    !u.routeFailed&&u.people>=Math.min(5,u.cap)&&!(a.rotateAt>now)
 });
 const lanes=laneReport(s,t).filter(a=>!a.closed);
 // Free construction must never take the only occupying squad, interrupt
 // a manual task or plant a roadblock in the middle of a narrow passage.
 if(now>=(b.buildAt?.[t]||0)&&s.engineers?.[t]?.supply>=20){
  b.buildAt??=[0,0];b.buildAt[t]=now+16;
  const assigned=prepareField(P,s,t,spare,lanes,order);
  if(assigned)b.buildAt[t]=now+(s.rules.pace==='realism'?52:32);
 }
 for(const site of s.sites||[])if(site.team===t&&!site.built&&site.automaticZone!=null&&site.state==='需接替'){
  const u=spare.filter(v=>!v.jobSite&&distance(v,site)<55)
   .sort((a,b)=>distance(a,site)-distance(b,site)||a.i-b.i)[0];
  if(u)order(s,t,{mode:'build',assigned:true,kind:'resume',zone:site.id,ids:[u.i]});break
 }
 if(s.rules.difficulty==='easy'||b.ops[t]||now<b.intel[t]||now<=(b.runnerAt?.[t]??35))return;
 for(const {z,seen,foot} of lanes){
  if(seen||z.team===t||foot<3)continue;
  const v=spare.filter(u=>!u.jobSite&&s.tasks[u.i]?.zone===z.i&&distance(u,z)<70&&!claiming(s,u,z))
    .sort((a,b)=>distance(a,z)-distance(b,z)+22*(hasRole(b,s.rules,1)-hasRole(a,s.rules,1))||a.i-b.i)[0];
  if(v&&order(s,t,{mode:'infil',zone:z.i,ids:[v.i]})){
   if(b.ops[t])Object.assign(b.ops[t],{automatic:true,started:now,advanced:now,best:distance(v,z)});
   delete v.manualOrder;break
  }
 }
}
