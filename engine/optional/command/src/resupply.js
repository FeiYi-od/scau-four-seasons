import {hasLines} from './fronts.js';
import {cycle} from './initiative.js';
// A single non-stacking choice per window. Only shorten an existing wait.
// The caller cannot nominate recipients, create stock or change damage.
function candidates(s,t){
 const people=s.u.filter(u=>u.t===t&&!u.out&&u.dead>1&&!u.entry&&!u.rushed)
  .sort((a,b)=>b.dead-a.dead||a.i-b.i).slice(0,4);
 const available=(s.air||[]).filter(a=>a.t===t).map(a=>{
  const slot=a.mode==='down'?'recover':'available',end=a[slot]||0;
  return {a,slot,end}
 }).filter(j=>j.end>s.time+1&&j.a.rushed!==j.end).sort((a,b)=>b.end-a.end||a.a.i-b.a.i);
 return {people,plane:available[0]}
}
export function allowance(s,t){
 if(!hasLines(s.rules))return;
 const turn=Math.floor(s.time/cycle);
 const spent=s.stats[t].rushRound===turn;
 if(spent)return {turn,spent};
 const {people,plane}=candidates(s,t);
 return {turn,spent,waiting:people.length,air:plane?.a.k??-1,wait:plane?Math.ceil(plane.end-s.time):0}
}
export function expedite(s,t,o,log){
 if(!hasLines(s.rules)||s.time<=0||s.win>=0)return 0;
 const stats=s.stats[t],turn=Math.floor(s.time/cycle);
 if(o.round!==turn||stats.rushRound===turn)return 0;
 const {people,plane}=candidates(s,t);
 let text;
 if(o.action==='land'&&people.length){
  for(const u of people){u.dead=Math.max(.5,u.dead-10);u.rushed=true}
  text='地面保障 · '+people.length+' 队缩短补员等待'
 }else if(o.action==='air'&&plane&&plane.a.k===o.air){
  const {a,slot,end}=plane;
  a.rushed=a[slot]=Math.max(s.time+.5,end-20);
  a.next=Math.min(a.next,a.rushed);
  text='航空保障 · '+['直-20','UH-1H','F-16C'][a.k]+' 提前整备'
 }else return 0;
 stats.rushRound=turn;stats.orders++;stats.supplies++;
 log(s,text,t);return 1
}
export function staff(s,t,log,preference){
 if(!hasLines(s.rules)||s.time<1||s.time%2>1e-6)return;
 const r=allowance(s,t);
 if(r.spent)return;
 const late=s.time%cycle>=78;
 const air=r.air>=0&&(!preference||preference==='air'||late);
 const land=r.waiting>0&&(!preference||preference==='land'||late);
 const action=land&&r.waiting>=2?'land':air&&r.wait>14?'air':late?(land?'land':air?'air':null):null;
 if(action)expedite(s,t,{round:r.turn,air:r.air,action},log)
}
