import {frontIds,laneFor} from './breakthrough.js';

// Shared by "全军协同" and the computer seat. Never promote a fixed-point
// order into permission to switch objectives on the same line.
export const distance=(u,z)=>Math.hypot(u.x-z.x,u.z-z.z);
export const delegated=(s,u)=>!u.manualOrder&&!u.safe&&!u.aa&&!u.jobSite&&!u.infil&&
 !u.evading&&!s.plans?.[u.i]&&(!u.stance||u.stance==='assault');
export const available=(s,u)=>delegated(s,u)&&!u.dead&&!u.out&&!u.pending&&
 !(u.engage>=0||u.contact>=0||u.contactAt>s.time||u.brakeUntil>s.time);
export const claiming=(s,u,z)=>u.occupying!=null?u.occupying>0&&u.claimZone===z.i:
 distance(u,z)<s.rules.radius-2;
const weight=u=>u.k===2?(u.people??1)/Math.max(1,u.cap??1):.48;

// Position-dependent data belongs to a single objective and a single life.
export function resetDuty(a){
 delete a.duty;delete a.seat;delete a.life;delete a.forZone;delete a.held;
 delete a.rotateAt;delete a.progressAt;delete a.lastDistance;delete a.lastRoute;
 delete a.post;delete a.arrivedAt;delete a.since;delete a.alternate;
 delete a.relayPost;delete a.directPost;
 delete a.openPost;delete a.fieldKey;delete a.fieldSite;delete a.coverDue;
 a.retries=0
}
export function changeSector(s,u,zone,reason,delay=0,cancel,continueMarch=false){
 const a=s.tasks[u.i];resetDuty(a);
 a.sector=frontIds(s.battle.phase).indexOf(zone);a.zone=zone;
 a.next=s.time+delay;a.reason=reason;delete a.handoff;
 // Keep following a legal route until this group gets its slot. This flag
 // belongs to the current assignment, so a replacement order cancels it.
 if(continueMarch&&!u.dead&&!u.out&&!u.manualOrder&&!u.jobSite&&!u.infil&&
    u.mode==='push'&&u.path.length&&!u.changeLine){
  a.handoff=a.next;
  return
 }
 if(!u.dead){
  if(cancel)cancel(s,u);else u.changeLine=true;
  u.path=[];u.v=0;u.wait=0;u.mode='hold'
 }
}

// Public control bars and our own live strength. The enemy side of the
// calculation stops at the observer's bit in the simulation sight table.
export function laneReport(s,t,exclude){
 return frontIds(s.battle.phase).filter(i=>!s.zones[i].secured).map(i=>{
  const z=s.zones[i],closed=z.closed>s.time;
  let load=0,near=0,seen=0,foot=0;
  for(const v of s.u){
   if(v.t!==t){
    if(s.sight?.[t]?.[v.i]===1&&!v.dead&&!v.out&&distance(v,z)<95)seen+=weight(v);
    continue
   }
   if(v.dead||v.out||v.infil||v.jobSite||exclude?.has(v))continue;
   const a=s.tasks[v.i],assigned=a?.sector!=null&&a.zone===i&&a.held==null;
   const d=distance(v,z),w=weight(v);
   if(assigned){
    if(v.k===2)foot++;
    load+=w*(v.routeFailed?.25:d<120?1:d<280?.8:.55)
   }
   if(d<92)near+=w*(claiming(s,v,z)?1:.6)
  }
  const pressure=(z.team===t?0:1.2)+(z.contest?1.25:0)+Math.min(3,seen*.62);
  return {z,load,foot,near,seen,closed,need:pressure+(near<1?1.25:0)-(closed?2:0)}
 })
}
function groupsOf(units){
 const groups=new Map();
 for(const u of units){
  if(!groups.has(u.group))groups.set(u.group,[]);
  groups.get(u.group).push(u)
 }
 return [...groups.values()]
}
// Keep a platoon together. Give units near one end priority over centrally
// placed formations that could cover either end. Waiting waves have no
// physical position yet and keep their original balanced entry assignments.
export function distribution(s,t,units){
 const lanes=laneReport(s,t,new Set(units)),result=new Map();
 if(!lanes.length)return result;
 const groups=groupsOf(units).map(group=>{
  const live=group.filter(u=>!u.dead),home=laneFor(group[0],s.rules)%lanes.length;
  const mean=z=>live.reduce((n,u)=>n+distance(u,z),0)/Math.max(1,live.length);
  const distances=lanes.map(l=>mean(l.z));
  return {group,live,home,distances,priority:Math.abs(distances[0]-(distances[1]??0))}
 });
 groups.sort((a,b)=>b.priority-a.priority||a.group[0].i-b.group[0].i);
 // Choose the least costly group for each empty approach before assigning
 // the remainder. An entire wave can arrive from a single old objective.
 const field=groups.filter(g=>g.live.length),anchors=new Map();
 if(lanes.length===2&&field.length>1){
  for(let i=0;i<2;i++){
   if(lanes[i].closed||lanes[i].load>=.5)continue;
   const cost=g=>g.distances[i]-.55*g.distances[1-i]+(g.home===i?0:28);
   const group=field.filter(g=>!anchors.has(g.group)).sort((a,b)=>cost(a)-cost(b))[0];
   if(group)anchors.set(group.group,i)
  }
 }
 for(const {group,live,home,distances} of groups){
  let idx=anchors.get(group)??home;
  if(live.length&&lanes.length===2&&!anchors.has(group)){
   const cost=k=>distances[k]+Math.min(255,lanes[k].load*38)-lanes[k].need*23+(home===k?0:28);
   idx=+(cost(1)<cost(0))
  }
  for(const u of group)result.set(u,lanes[idx].z.i);
  lanes[idx].load+=live.reduce((n,u)=>n+weight(u),0)
 }
 return result
}

// One reserve group per review window. The old point must retain a screen,
// and an occupied slot cannot be stripped to balance a head-count chart.
export function rebalance(s,t,cancel,P){
 const b=s.battle,now=s.time;
 if(frontIds(b.phase).length!==2||now<(b.moveAt?.[t]||0))return;
 const lanes=laneReport(s,t);
 if(lanes.length===1){
  const lane=lanes[0];
  if(lane.closed||lane.foot>=4&&lane.load>=2.5)return;
  const guard=s.u.filter(u=>{
   const a=s.tasks[u.i];
   return u.t===t&&a?.held!=null&&a.zone===lane.z.i&&now-(a.since??0)>=30&&available(s,u)
  }).sort((a,b)=>b.people-a.people||distance(a,lane.z)-distance(b,lane.z))[0];
  if(guard){
   changeSector(s,guard,lane.z.i,'留守队补位',0,cancel);
   b.moveAt??=[0,0];b.moveAt[t]=now+15
  }
  return
 }
 if(lanes.length!==2)return;
 const eligible=s.u.filter(u=>{
  const a=s.tasks[u.i];
  return u.t===t&&u.k===2&&a?.autoSector&&a.held==null&&available(s,u)&&
   !(a.rotateAt>now||a.transferAt>now)&&u.people>=Math.min(4,u.cap)&&
   !claiming(s,u,s.zones[a.zone])
 });
 let best=null;
 for(const src of lanes){
  const dst=lanes.find(l=>l!==src);
  if(dst.closed||src.foot<3)continue;
  const shortage=dst.need-src.need+(src.load-dst.load);
  if(shortage<2.4&&dst.foot>=2)continue;
  const reserve=eligible.filter(u=>s.tasks[u.i].zone===src.z.i&&
   (s.tasks[u.i].duty!=='入点'||u.routeFailed||distance(u,src.z)>210));
  for(const group of groupsOf(reserve)){
   if(src.foot-group.length<2)continue;
   const candidates=group.filter(u=>{
    const old=distance(u,src.z),d=distance(u,dst.z);
    if(old<76&&!src.closed)return false;
    if(d>old+Math.min(315,70+35*shortage)&&dst.foot>=2&&!u.routeFailed)return false;
    return !P?.connected||P.connected(u.x,u.z,dst.z.x,dst.z.z,.4)
   });
   if(!candidates.length)continue;
   const strength=candidates.reduce((sum,u)=>sum+weight(u),0);
   // Moving a full group across a tiny imbalance would simply create a
   // reciprocal request at the next review.
   if(dst.foot>=2&&shortage<strength*1.25+.5)continue;
   const score=candidates.reduce((n,u)=>n+distance(u,dst.z)-distance(u,src.z)*.48
    -(s.tasks[u.i].duty==='接替'?45:0)-weight(u)*30,0)/candidates.length;
   if(!best||score<best.score)best={group:candidates,zone:dst.z.i,score}
  }
 }
 if(!best)return;
 for(const u of best.group){
  changeSector(s,u,best.zone,'转援空缺',0,cancel);
  s.tasks[u.i].transferAt=now+95
 }
 b.moveAt??=[0,0];b.moveAt[t]=now+15
}
