import {claiming} from './sectorCommand.js';
import {reliefGroup} from './assessment.js';
import {lineOrder} from './drawLine.js';
import {objective} from './initiative.js';
import {assignLine,resolveLine} from './fronts.js';
import {sectorsFor,lakeSectors} from './battlefield.js';
import {mission,validForm,missionText,planFor,note,ready,subjects,stances,stanceName,stance} from './operations.js';
// Persistent orders belong to a side, not to its camera. A replacement
// inherits the same slot. Gone units never get re-created by an order.
export const sectors=lakeSectors;
export const taskName=missionText;
function place(s,t,o,P,hull,eq){
 if(s.time!==0||o.ids.length!==1)return 0;
 const u=s.u[o.ids[0]],x=o.x,z=o.z;
 const valid=sectorsFor(s.rules,t).some(([x0,z0,x1,z1])=>x>=x0&&x<=x1&&z>=z0&&z<=z1);
 if(!u||u.t!==t||u.dead||!Number.isFinite(x)||!Number.isFinite(z)||!valid)return 0;
 const m=eq[u.k];
 if(!P.clear(x,z,m.r)||!hull(x,z,u.yaw,m,s.damage)||!(P.connected?P.connected(...u.home,x,z,m.r):P.route(...u.home,x,z,m.r)))return 0;
 for(let a of s.u){
  if(a===u||a.dead)continue;
  const r=a.k===2&&u.k===2?3:(m.length+eq[a.k].length)*.48+.65;
  if(Math.hypot(a.x-x,a.z-z)<r||Math.hypot(a.home[0]-x,a.home[1]-z)<r)return 0;
 }
 Object.assign(u,{x,z,mode:'hold',lock:-1,engage:-1,breach:null,path:[],wait:0,v:0});
 s.tasks[u.i]=null;return 1
}

// Keep command intent separate from the local movement queue. A replacement
// inherits its orders, never an abandoned path or someone else's target.
function task(s,t,units,goal,formation,order){
 const {kind}=goal;
 const zone=kind==='focus'?s.activeZone:goal.zone,z=s.zones[zone];
 const ids=units.map(u=>u.i),ok=[];
 order(s,t,z?{mode:'push',ids,formation,x:z.x,z:z.z}:{mode:'hold',ids},ok);
 const done=[];
 for(const u of units){
  if(!u.dead&&!ok.includes(u.i))continue;
  const i=u.i;
  delete u.changeLine;
  if(goal.stance)stance(u,goal.stance);
  s.tasks[i]={kind,zone,formation,next:s.time+3};
  u.safe=false;u.evading=false;u.covered=false;
  done.push(u)
 }
 return done
}
function advance(s,t,list,order,log){
 const batches=new Map();
 for(const u of list){
  const p=s.plans[u.i];if(!p||p.phase!==1||u.out)continue;
  if(!batches.has(p.id))batches.set(p.id,[]);
  batches.get(p.id).push(u)
 }
 let n=0;
 for(const batch of batches.values()){
  const p=s.plans[batch[0].i];
  const done=task(s,t,batch,p.second,p.formation,order);
  if(!done.length)continue;
  const next={...p,phase:2,phaseAt:s.time};
  for(const u of done)s.plans[u.i]=next;
  s.stats[t].transitions++;
  n+=done.length;
  note(s,t,subjects(s,done)+' · 进入第二阶段 · '+missionText(p.second),log,done)
 }
 return n
}
// An operation is a temporary override of a standing order. A new manual
// order replaces it outright. Signed phase plans are never overwritten.
function restore(s,t,list,order,log){
 let n=0;
 for(const u of list){
  const job=s.tasks[u.i];if(!job?.until)continue;
  const prior=job.prior;
  if(prior){
   if(prior.front!=null)prior.zone=resolveLine(s,t,u,prior.front);
   task(s,t,[u],prior,prior.formation,order);
   s.tasks[u.i]={...prior,next:s.time,reconsider:s.time}
  }else{
   order(s,t,{mode:'hold',ids:[u.i]});s.tasks[u.i]=null
  }
  stance(u,job.style);u.safe=job.safe;n++
 }
 if(n)note(s,t,'限时增援归建 · '+n+' 队',log,list);
 return n
}
export function dispatch(s,t,o,order,P,hull,eq,cancel,log){
 if(o.mode==='deploy'){
  const count=place(s,t,o,P,hull,eq);
  if(count){
   const u=s.u[o.ids[0]];cancel(s,u);s.plans[u.i]=null;stance(u,'assault')
  }
  return count
 }
 const units=s.u.filter(u=>u.t===t&&!u.out&&o.ids.includes(u.i));
 const ids=units.map(u=>u.i);if(!ids.length)return 0;
 if(o.mode==='line'){
  // lineOrder submits one endpoint at a time. A blocked endpoint leaves
  // both the previous task and its delegation untouched.
  const draw=(state,team,cmd)=>{
   const n=order(state,team,cmd);
   if(n&&state.battle){
    const u=state.u[cmd.ids[0]];u.manualOrder=true;delete u.changeLine
   }
   return n
  };
  return lineOrder(s,t,o,units,P,draw,note,log)
 }
 if(o.mode==='op'){
  if(s.rules.field!=='campus'||s.rules.mode!=='control')return 0;
  if(o.action==='recall')return restore(s,t,units.filter(u=>s.tasks[u.i]?.until),order,log);
  const aid=o.action==='relief';
  const w=aid?{zone:o.zone,end:Math.min(s.rules.limit,s.time+90)}:objective(s.rules,s.time);
  if(!w)return 0;
  if(aid){
   if(!Number.isInteger(o.zone))return 0;
   const candidates=reliefGroup(s,t,o.zone);
   // Validate again on the host. Never send a substitute company in a
   // network race, or let a client choose its own expiry.
   if(!ids.every(i=>candidates.includes(i)))return 0
  }else if(o.action!=='send'||o.zone!==w.zone||o.until!==w.end)return 0;
  const ready=units.filter(u=>!s.plans[u.i]&&!s.tasks[u.i]?.until);
  if(!ready.length)return 0;
  const prior=new Map(ready.map(u=>[u.i,{prior:s.tasks[u.i],style:u.stance,safe:u.safe}]));
  const done=task(s,t,ready,{kind:'zone',zone:w.zone,stance:'assault'},validForm(o.formation),order);
  for(const u of done)Object.assign(s.tasks[u.i],prior.get(u.i),{until:w.end});
  if(done.length)note(s,t,subjects(s,done)+' · 限时增援 '+'ABCDEFGHI'[w.zone]+'，结束后归建',log,done);
  return done.length
 }
 if(o.mode==='front')return assignLine(s,t,o,units,task,order,log,note);
 if(o.mode==='stance'){
  if(!stances.includes(o.stance))return 0;
  for(const u of units){
   stance(u,o.stance);
   if(o.stance==='guard')s.tasks[u.i]={kind:'reserve',zone:-1,formation:'auto',next:0};
   else if(s.tasks[u.i]?.guard)s.tasks[u.i]=null;
   if(o.stance==='guard')s.tasks[u.i].guard=true
  }
  if(o.stance==='guard')order(s,t,{mode:'hold',ids});
  note(s,t,subjects(s,units)+' · '+stanceName[o.stance],log,units);
  return ids.length
 }
 if(o.mode==='plan'){
  const p=planFor(s,o);if(!p)return 0;
  const done=task(s,t,units,p.first,p.formation,order);
  if(done.length){
   s.planId=p.id;
   for(const u of done)s.plans[u.i]=p;
   note(s,t,subjects(s,done)+' · 已签发两阶段计划',log,done)
  }
  return done.length
 }
 if(o.mode==='advance'){
  if(s.time<=0)return 0;
  return advance(s,t,units.filter(u=>s.plans[u.i]?.trigger.kind==='manual'),order,log)
 }
 if(o.mode==='unplan'){
  const done=units.filter(u=>s.plans[u.i]);
  for(const u of done)s.plans[u.i]=null;
  if(done.length)note(s,t,subjects(s,done)+' · 已解除计划',log,done);
  return done.length
 }
 if(o.mode==='cancel'){
  for(const u of units){
   s.plans[u.i]=s.tasks[u.i]=null;stance(u,'assault');
   if(s.battle){u.manualOrder=true;delete u.changeLine}
  }
  order(s,t,{mode:'hold',ids});note(s,t,subjects(s,units)+' · 撤销任务',log,units);return ids.length
 }
 if(o.mode==='assign'){
  const goal=mission(s.rules,o);if(!goal)return 0;
  if(o.stance==null)delete goal.stance;
  const done=task(s,t,units,goal,validForm(o.formation),order);
  for(const u of done){
   s.plans[u.i]=null;
   if(s.battle&&goal.kind!=='zone')u.manualOrder=true
  }
  if(done.length)note(s,t,subjects(s,done)+' · '+missionText(goal),log,done);
  return done.length
 }
 const ok=[];
 let count=order(s,t,{...o,ids,formation:validForm(o.formation)},ok);
 // A hold also cancels the future standing order of a selected waiting
 // squad. It never deploys that squad before its normal gate is open.
 if(s.battle&&o.mode==='hold')for(const u of units)if(u.dead){
  ok.push(u.i);count++
 }
 if(o.mode!=='safe')for(const i of ok){
  const u=s.u[i];u.evading=false;u.covered=false;
  s.plans[i]=s.tasks[i]=null;
  if(s.battle){u.manualOrder=true;delete u.changeLine}
  if(o.mode==='target'||o.mode==='breach')stance(u,'assault')
 }
 return count
}

export function directives(s,t,order,log){
 const returning=s.u.filter(u=>u.t===t&&!u.out&&s.tasks[u.i]?.until<=s.time);
 if(returning.length)restore(s,t,returning,order,log);
 const batches=new Map(),transition=[];
 for(const u of s.u){
  if(u.t!==t||u.out||u.jobSite||u.infil)continue;
  const p=s.plans[u.i];
  if(p?.phase===1&&ready(s,t,p)){transition.push(u);continue}
  const a=s.tasks[u.i];
  if(!a||a.kind==='reserve'||a.held!=null||u.dead)continue;
  let zone=a.kind==='focus'?s.activeZone:a.zone;
  if(a.front!=null&&s.time>=a.reconsider){
   a.reconsider=s.time+3;
   zone=resolveLine(s,t,u,a.front);
   if(zone!==a.zone&&!s.u.some(v=>v.t===t&&v.group===u.group&&s.tasks[v.i]?.zone===zone)){
    note(s,t,(u.army+1)+'连'+(u.group%s.rules.brigades+1)+'排 · 调整至 '+'ABCDEFGHI'[zone],log,
     s.u.filter(v=>v.t===t&&v.group===u.group&&s.tasks[v.i]?.front===a.front))
   }
  }
  const z=s.zones[zone];if(!z)continue;
  // A staggered advance can still have an active route to the previous
  // flag. Re-plan it from the actual position, without waiting to arrive.
  if(a.handoff!=null&&s.time<a.handoff&&u.path.length)continue;
  if(a.handoff!=null&&!u.path.length)a.handoff=s.time;
  const moved=a.zone!==zone||a.handoff!=null;
  const approach=a.duty==='入点'&&!a.post&&!a.retries&&u.stance==='assault'&&!u.safe&&!u.aa;
  if(!moved&&(a.next>s.time||u.pending||u.path.length||u.engage>=0&&!approach||u.contact>=0))continue;
  // A support squad can remain at depth and a screening group may wait
  // outside the objective. Avoid a periodic pile-up at its exact centre.
  const arrived=s.rules.radius+(u.stance==='guard'?2:u.k===3?12:-2);
  if(!moved&&(!a.duty&&Math.hypot(u.x-z.x,u.z-z.z)<=arrived||
     a.duty==='入点'&&claiming(s,u,z))){delete a.arrivedAt;continue}
  if(!moved&&a.post?.zone===zone){
   const post=a.post;
   // Units at assigned outer positions stay put while the ring is staffed.
   // If it empties, the nearer formations can move into the objective again.
   const close=Math.hypot(u.x-post.x,u.z-post.z);
   if(close<=6&&!u.routeFailed){
    if(a.duty){
     // A squad marker can be inside the circle while its members are
     // screened by a wall. Allow the formation to settle, then try a
     // different legal post if nobody actually contributes to the point.
     a.next=s.time+3;
     if(a.duty!=='入点'||z.closed>s.time)continue;
     a.arrivedAt??=s.time;
     if(s.time-a.arrivedAt<6)continue;
     delete a.arrivedAt;delete a.post;
     a.alternate=((a.alternate||0)+1)%11;a.reason='调整占点位置'
    }else{
     const enough=s.battle?s.u.filter(v=>v.t===t&&!v.dead&&(v.x-z.x)**2+(v.z-z.z)**2<(s.rules.radius-2)**2).length>=6:s.u.some(v=>v.t===t&&!v.dead&&Math.hypot(v.x-z.x,v.z-z.z)<s.rules.radius-2);
     if(u.stance==='guard'||u.k===3||enough){
      a.next=s.time+3;continue
     }
     delete a.post
    }
   }
   if(u.routeFailed)delete a.post
  }
  if(moved)delete a.post;
  a.zone=zone;a.next=s.time+4;u.covered=false;u.evading=false;
  const key=[zone,a.formation,u.group,a.front!=null&&u.k===0].join('-');
  if(!batches.has(key))batches.set(key,{mode:'push',x:z.x,z:z.z,formation:a.formation,ids:[]});
  batches.get(key).ids.push(u.i)
 }
 if(transition.length)advance(s,t,transition,order,log);
 for(const o of batches.values())order(s,t,o)
}
