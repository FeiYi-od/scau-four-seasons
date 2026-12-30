import {frontFor,LETTERS,provinces} from './battlefield.js';

// The three lines are scoring relationships between objectives, not paths.
// Movement is always issued through the normal clearance and routing queue.
export const hasLines=r=>r.field==='campus'&&r.mode==='control';
export const chain=(line,t)=>t?[3*line+2,3*line+1,3*line]:[3*line,3*line+1,3*line+2];
export const connected=(s,t,i)=>{
 const z=s.zones[i];return z?.team===t&&!z.contest&&!(z.closed>s.time)
};
export function lineValue(s,t,line){
 let count=0,depth=0;
 const order=chain(line,t);
 for(const i of order)if(connected(s,t,i))count++;
 while(depth<3&&connected(s,t,order[depth]))depth++;
 const busy=order.find(i=>s.zones[i].contest),lost=order.find(i=>s.zones[i].closed>s.time);
 return {count,depth,bonus:Math.max(0,depth-1)*.5,busy,lost,order}
}
export function accrueLines(s,dt,log){
 if(!hasLines(s.rules))return;
 s.links??=[[0,0,0],[0,0,0]];
 for(let t=0;t<2;t++){
  let bonus=0;
  for(let j=0;j<3;j++){
   let n=0;
   for(let k=0;k<3;k++){
    if(!connected(s,t,3*j+(t?2-k:k)))break;
    n++
   }
   const b=Math.max(0,n-1);
   if(b!==s.links[t][j]){
    if(b===2||s.links[t][j]===2)log(s,provinces[j]+(b===2?'已贯通 · 额外 +1 分/秒':'连线中断'),t);
    s.links[t][j]=b
   }
   bonus+=b*.5
  }
  if(bonus)s.score[t]=Math.min(s.rules.target,Math.round((s.score[t]+dt*bonus)*1e6)/1e6)
 }
}
export function resolveLine(s,t,unit,line){
 const [back,mid,far]=chain(line,t),ours=i=>s.zones[i].team===t;
 // The first brigade advances while the second maintains the link. A
 // detached single brigade switches to sequential capture by itself.
 const assigned=u=>u.t===t&&!u.out&&s.tasks[u.i]?.front===line;
 const rear=u=>s.rules.brigades>1&&u.group%s.rules.brigades>=Math.floor(s.rules.brigades/2);
 const otherWing=s.u.some(u=>assigned(u)&&rear(u)!==rear(unit));
 const canLeaveGuard=unit.k===2&&s.u.some(u=>u.k!==2&&assigned(u));
 if(otherWing&&rear(unit)){
  if(!ours(back)||s.zones[back].contest||canLeaveGuard)return back;
  return mid
 }
 if(!otherWing&&(!ours(back)||s.zones[back].contest||canLeaveGuard))return back;
 if(!ours(mid)||s.zones[mid].contest||canLeaveGuard)return mid;
 return ours(back)?far:mid
}
export function assignLine(s,t,o,units,task,order,log,note){
 if(!hasLines(s.rules)||!Number.isInteger(o.front)||o.front< -1||o.front>2)return 0;
 const groups=new Map(),done=[];
 for(const u of units){
  const line=o.front===-1?frontFor(s.rules,u.army):o.front;
  if(!groups.has(line))groups.set(line,[]);
  groups.get(line).push(u)
 }
 for(const [line,list] of groups){
  const batches=new Map();
  // Order the rear first so the leading brigade knows who covers its link.
  for(const u of [...list].sort((a,b)=>b.group%s.rules.brigades-a.group%s.rules.brigades)){
   const rear=s.rules.brigades>1&&u.group%s.rules.brigades>=Math.floor(s.rules.brigades/2);
   const covered=list.some(v=>s.rules.brigades>1&&v.group%s.rules.brigades>=Math.floor(s.rules.brigades/2));
   const lane=chain(line,t);
   const zone=!rear&&covered&&s.zones[lane[0]].team!==t?lane[1]:resolveLine(s,t,u,line);
   const key=zone+'-'+u.group+(u.k===0?'-scout':'');
   if(!batches.has(key))batches.set(key,{units:[],zone});
   batches.get(key).units.push(u)
  }
  for(const {units:members,zone} of batches.values()){
   const ok=task(s,t,members,{kind:'zone',zone,stance:'assault'},'auto',order);
   for(const u of ok){
    s.tasks[u.i].front=line;
    s.tasks[u.i].reconsider=s.time+3;
    s.plans[u.i]=null;done.push(u)
   }
  }
 }
 if(done.length)note(s,t,(o.front===-1?'各连分线推进':provinces[o.front]+' · 接管 '+chain(o.front,t).map(i=>LETTERS[i]).join(' → '))+' · '+done.length+' 队',log,done);
 return done.length
}
