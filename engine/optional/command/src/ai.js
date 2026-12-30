// Bot commands share the player's legal order path. Decisions use only the
// public objective state, living friendlies and currently visible contacts.
import {assessment} from './assessment.js';
import {objective} from './initiative.js';
import {frontFor} from './battlefield.js';
import {ROTATION} from './rules.js';
import {seenBy} from './logic.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clearance=[1.15,1.65,.4,1.4];
const cadence={easy:4.8,normal:2.6,hard:1.55};
const GOLDEN=2.399963229728653;
const indexed=(a,key)=>a.reduce((p,v)=>key(p)<=key(v)?p:v);

// Distinct endpoints around the shared destination. A blocked route rotates
// through fallback endpoints instead of retrying the same spot indefinitely.
function endpoint(P,u,z,taken,offset,avoidCenter,depth){
 const start=Math.atan2(u.z-z.z,u.x-z.x)+offset*GOLDEN;
 let best,score=Infinity;
 for(let j=0;j<16;j++){
  const a=start+(j%2?1:-1)*Math.ceil(j/2)*.48;
  const r=(j%3===1?15:8)+(avoidCenter?1:0)+depth;
  const p={x:Math.round(z.x+Math.cos(a)*r),z:Math.round(z.z+Math.sin(a)*r)};
  if(!P.clear(p.x,p.z,clearance[u.k]))continue;
  const cost=distance(u,p)+taken.reduce((c,q)=>c+Math.max(0,8-distance(q,p))*8,0);
  if(cost<score){best=p;score=cost}
  if(j===0&&cost<distance(u,z))break;
 }
 return best||{x:z.x,z:z.z};
}

function controlPoint(u,zones,load,memo,level,t,time){
 const near=indexed(zones,z=>distance(u,z));
 // Beginners send the group to its nearest available objective, then move
 // on in sequence. The other levels distribute their orders over the map.
 if(level==='easy'){
  if(near.team!==t||near.contest||u.k===1)return near;
  const free=zones.filter(z=>z.team!==t||z.contest);
  return free.length?indexed(free,z=>distance(u,z)):near;
 }
 const hard=level==='hard';
 return indexed(zones,z=>{
  const d=distance(u,z),held=z.team===t,assigned=load[z.i];
  const stick=memo?.goal===z.i&&time<memo.until;
  const defending=held&&!z.contest&&d<20&&assigned===0;
  const pressure=z.contest?-(hard?36:17):held?(defending?-20:34):z.team===1-t?-(hard?28:14):0;
  const occupied=assigned*(hard?32:18)+(assigned>0&&held&&!z.contest?32:0);
  return d*.65+pressure+occupied-(stick?32:0);
 });
}

export function commandAI(s,t,order,P,dt){
 if(s.brain[t]>s.time||s.win!==-1)return;
 const {mode,difficulty:level}=s.rules;
 const hard=level==='hard',easy=level==='easy';
 const gap=cadence[level]||cadence.normal;
 s.brain[t]=s.time+gap;
 const team=s.u.filter(u=>{
  const plan=s.plans?.[u.i];
  return u.t===t&&!u.jobSite&&!u.infil&&!u.dead&&!u.out&&!u.pending&&!u.safe&&!s.tasks?.[u.i]&&
   !(Array.isArray(plan)?plan.length:plan)&&(!u.stance||u.stance==='assault');
 });
 if(!team.length)return;
 if(s.rules.field==='campus')return campaign(s,t,order,P,team);
 const contacts=mode!=='eliminate'||easy?[]:s.u.filter(v=>seenBy(s,t,v.i))
   .map(({x,z,i,hp})=>({x,z,i,hp}));
 const knownDamage=s.damage?.filter(p=>p.seen&(2**t));
 const plans=(s.aiPlans??=[[],[]])[t],load=s.zones.map(()=>0);
 // Include occupied posts in the workload without touching commander orders.
 if(mode==='control')for(const u of s.u){
  if(u.t!==t||u.dead)continue;
  const task=s.tasks?.[u.i];
  if(task?.kind==='zone')load[task.zone]++;
 }
 const taken=[];
 for(const u of team){
  const memo=plans[u.i];
  let goal,id;
  if(mode==='eliminate'){
   // Follow a visible contact. Without contact, visit the three public
   // landmarks in turn, with different starting points for each group.
   const elapsed=Math.floor(s.time/(easy?34:24));
   const patrol=s.zones[(u.group+elapsed)%s.zones.length];
   if(contacts.length){
    goal=indexed(contacts,c=>distance(c,u)-(hard&&c.hp<60?22:0));
    id=10+goal.i;
   }else{goal=patrol;id=goal.i}
  }else if(mode==='rotate'){
   const next=!easy&&u.k===0&&s.time%ROTATION>ROTATION-(hard?10:6);
   goal=s.zones[(s.activeZone+(next?1:0))%s.zones.length];id=goal.i;
  }else{
   goal=controlPoint(u,s.zones,load,memo,level,t,s.time);
   id=goal.i;load[id]++;
  }
  // In a large rotating exercise leave room in the capture ring for the
  // first arrivals. Supporting vehicles and alternate tank platoons stop
  // farther out until the active formation is small enough to fit.
  const crowded=mode==='rotate'&&team.length>=15;
  const depth=!crowded?0:u.k===3?24:u.k===1&&u.group%2?13:0;
  const d=distance(u,goal),old=u.path.at(-1);
  const same=memo?.goal===id;
  // Hold the route for three reviews in control mode. A short final move
  // can secure a point without forgoing contact along the entire approach.
  const claim=mode!=='eliminate'&&!easy&&(u.k===0||u.k===2)&&d<40&&goal.team!==t;
  const action=claim&&d>17?'move':'push';
  const post=old?{x:old[0],z:old[1]}:u;
  const arrived=mode==='eliminate'?d<=14:d<=17+depth&&
    !P.hit(u.x,P.height(u.x,u.z)+1.7,u.z,goal.x,P.height(goal.x,goal.z)+1.7,goal.z,knownDamage);
  if(arrived){
   if(old&&(distance(post,goal)>20+depth||u.mode==='move'))order(s,t,{mode:'hold',ids:[u.i]});
   taken.push(u);plans[u.i]={goal:id,until:s.time+gap*2,retry:0};continue;
  }
  // Let the current order finish. Only active objectives or fresh contacts
  // justify abandoning a recently accepted path.
  if(u.engage>=0&&!claim||old&&(
    distance(post,goal)<19+depth&&u.mode===action||
    mode==='control'&&same||
    mode==='control'&&memo&&s.time<memo.until&&!u.wait)){
    taken.push(post);continue;
  }
  const retry=same?(memo.retry+1)%6:0;
  const p=endpoint(P,u,goal,taken,retry,mode==='eliminate',depth);
  const ok=order(s,t,{ids:[u.i],mode:action,x:p.x,z:p.z});
  plans[u.i]={goal:id,until:s.time+(ok?gap*3:0),retry};
  if(ok)taken.push(p);
 }
}

// The long map needs persistent destinations. Reviews never replace an active
// route just because a different post has become slightly more attractive.
const cruise=[7,5,2.7,4.5];
function campaign(s,t,order,P,team){
 const {rules:r,zones,time}=s,mode=r.mode,hard=r.difficulty==='hard',easy=r.difficulty==='easy';
 const bonus=easy||r.exercise==='real'?null:objective(r,time);
 const plans=(s.aiPlans??=[[],[]])[t],taken=[],load=zones.map(()=>0);
 const known=s.damage?.filter(p=>p.seen&(2**t));
 const contacts=mode==='eliminate'&&!easy?s.u.filter(v=>v.t!==t&&seenBy(s,t,v.i))
    .map(({i,x,z})=>({i,x,z})):[];
 const adaptive=mode==='control'&&!easy;
 const intel=adaptive?assessment(s,t,s.u.filter(v=>seenBy(s,t,v.i))):null;
 const redirected=new Set();
 (s.aiStrategy??=[null,null])[t]=intel?{support:intel.support}:null;
 const valid=new Set(team);
 for(const u of s.u){
  if(u.t!==t||u.dead)continue;
  const plan=plans[u.i],end=u.path.at(-1);
  if(!valid.has(u)&&!u.pending)plans[u.i]=null;
  const id=s.tasks?.[u.i]?.zone??plans[u.i]?.goal;
  if(zones[id]&&(u.pending||end||distance(u,zones[id])<r.radius))load[id]++;
  if(end)taken.push({x:end[0],z:end[1]});else taken.push(u);
 }
 for(const u of team){
  if(u.engage>=0)continue;
  const front=frontFor(r,u.army),memo=plans[u.i];
  const prev=zones[memo?.goal],end=u.path.at(-1);
  const contact=contacts.length?indexed(contacts,c=>distance(c,u)):null;
  // Do not chase invisible units. A last seen destination is a static point.
  const intercept=contact&&distance(contact,u)<(hard?550:300);
  const expired=mode==='rotate'&&memo&&time>=memo.expires;
  // Only redirect a committed route on fresh evidence, with a per-front
  // budget and a minimum commitment window. Never replace a manual route.
  let change=null;
  if(intel&&prev&&end&&!redirected.has(front)&&time>=(memo.review??Infinity)){
   const current=intel.fronts[prev.i];
   if(!current.danger&&(current.held||current.closed||intel.crisis||load[prev.i]>3)){
    const alt=intel.ranked.find(f=>f.z!==prev&&(f.danger||intel.crisis&&f.enemy)&&
      (f.lane===front||intel.crisis)&&load[f.z.i]<Math.max(3,f.seen+2)&&
      distance(u,f.z)<(hard?920:680));
    if(alt)change=alt.z;
   }
  }
  if(end&&!expired&&!change&&!(intercept&&memo?.goal<9))continue;
  if(!expired&&memo&&time<memo.next)continue;
  const near=prev&&distance(u,prev)<r.radius-1;
  if(prev&&(end||distance(u,prev)<r.radius))load[prev.i]--;
  const onPost=z=>distance(u,z)<r.radius-1&&
   !P.hit(u.x,P.height(u.x,u.z)+1.7,u.z,z.x,P.height(z.x,z.z)+1.7,z.z,known);
  const failed=memo&&u.routeFailed&&memo.retry>=2;
  let goal,expires=Infinity,visit=memo?.visit||0;
  if(mode==='eliminate'){
   // Walk the public posts in order of arrival, independently by army.
   if(intercept)goal={...contact,i:9+contact.i};
   else{
    if(near||failed)visit++;
    const sector=(front+Math.floor(visit/3))%3;
    goal=zones[sector*3+[1,t?0:2,t?2:0][visit%3]];
   }
  }else if(mode==='rotate'){
   // Reserve a future point if travel would consume the scoring window.
   // Match settlement runs after AI. Use the new window on its first tick.
   const current=Math.floor(time/r.rotation)%zones.length;
   const remain=r.rotation-time%r.rotation;
   const rank=z=>{
    const n=(z.i-current+zones.length)%zones.length;
    const eta=distance(u,z)/cruise[u.k];
    const late=Math.max(0,eta+8-remain-r.rotation*n);
    return n*(easy?115:70)+eta*.19+late*(easy?0.55:1.45)+
      (Math.floor(z.i/3)===front?0:18)+load[z.i]*(hard?18:11)+
      (failed&&prev===z?180:0);
   };
   goal=prev&&!expired&&!failed?prev:indexed(zones,rank);
   expires=time+remain+((goal.i-current+zones.length)%zones.length)*r.rotation;
  }else if(intel){
   const size=r.size/r.armies;
   const anchor=intel.garrison.has(u.i);
   const companion=plans[u.i-u.i%4]?.goal;
   goal=change||indexed(zones,z=>{
    const f=intel.fronts[z.i],local=f.lane===front,d=distance(u,z);
    if(anchor&&f.held&&d<r.radius&&onPost(z))return -5000;
    // Claim an unguarded point before travelling beyond it. A hard bot
    // reacts faster, with identical information and combat parameters.
    const cap=f.held&&!f.threat?1:f.home&&!f.threat?Math.max(2,Math.round(size*.32)):
       Math.max(4,Math.ceil(size*.56),f.seen+1);
    const n=Math.max(0,load[z.i]),excess=Math.max(0,n-cap+1);
    const elsewhere=local?0:intel.crisis?130:r.armies===3?520:310;
    const rally=f.danger||f.middle||f.home?0:!intel.fronts[f.lane*3+1].held?220:0;
    const guard=f.held&&!f.threat?1200:0;
    return d+elsewhere+guard+rally+excess*210+n*65+(failed&&prev===z?1600:0)
     -(hard?1.25:1)*f.priority-(companion===z.i&&n<cap?95:0)-(f.middle?135:0)
     -(prev===z&&!failed?85:0)
   });
   if(!memo&&time<8&&size<=8){
    // Spread the first wave between nearby objectives and open up space on
    // small maps. Later reviews use the live balance of forces.
    const initial=objective(r,0)?.zone;
    goal=indexed(zones,z=>distance(u,z)+(Math.floor(z.i/3)===front?0:r.armies===3?680:240)
     +load[z.i]*(hard?320:230)-(z.i===initial&&load[z.i]<(hard?5:3)?290:0));
   }
   if(prev&&near&&!intel.fronts[prev.i].closed&&prev.team!==t&&onPost(prev))goal=prev;
  }else{
   // Keep one defender on a secured line. Other groups can cross to a
   // neighbouring line, especially in matches with fewer than three armies.
   goal=indexed(zones,z=>{
    const local=Math.floor(z.i/3)===front,owned=z.team===t&&!z.contest;
    const defend=owned&&local&&load[z.i]===0&&u.k===2&&distance(u,z)<r.radius;
    const urgency=z.contest?(hard?340:180):z.team===1-t?(hard?220:100):0;
    const cross=local?0:r.armies===3?680:240;
    const priority=bonus?.zone===z.i&&load[z.i]<(hard?5:3)?(bonus.live?430:290):0;
    return distance(u,z)+cross+(owned?(defend?0:1550):0)-urgency-priority+
      load[z.i]*(owned?300:easy?140:hard?320:230)+(failed&&z===prev?1100:0);
   });
   if(prev&&near&&prev.team!==t&&onPost(prev))goal=prev;
  }
  const id=goal.i;
  if(zones[id])load[id]++;
  if(mode!=='eliminate'&&onPost(goal)){
   if(end)order(s,t,{mode:'hold',ids:[u.i]});
   plans[u.i]={goal:id,expires,next:time+3,retry:0};continue;
  }
  const retry=memo?.goal===id?(memo.retry+1)%6:0;
  const p=endpoint(P,u,goal,taken,retry,mode==='eliminate',retry%2?0:6);
  const ok=order(s,t,{ids:[u.i],mode:'push',x:p.x,z:p.z});
  plans[u.i]={goal:id,visit,expires,retry,next:time+(ok?6:10)+retry*1.5,review:time+(hard?16:24)};
  if(ok&&change)redirected.add(front);
  if(ok)taken.push(p);
 }
}
