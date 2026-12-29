import {LETTERS} from './battlefield.js';
import {hasLines,connected} from './fronts.js';
// Both sides see the same schedule. These points sit on the existing lines.
// Time windows are absolute, so reconnects need no additional timers.
export const cycle=100,openFor=30,rate=2;
export function objective(r,time){
 if(r.operation==='siege'||!hasLines(r))return null;
 const n=Math.floor(time/cycle);
 const list=r.armies===1?[1,1,1]:r.armies===2?[1,7]:[1,7,4];
 const zone=list[n%list.length],end=(n+1)*cycle,start=end-openFor;
 if(end>r.limit)return null;
 return {zone,start,end,live:time>=start,left:Math.ceil((time<start?start:end)-time)}
}
export function opportunity(s,dt,log,record){
 const w=objective(s.rules,Math.max(0,s.time-dt));
 if(!w)return;
 const z=s.zones[w.zone],label=LETTERS[w.zone]+' '+z.name;
 if(s.time-dt<w.start&&s.time>=w.start){
  log(s,'限时争夺开始 · '+label+' · 控制每秒另加 '+rate+' 分');
  record(s,'限时争夺 · '+label)
 }
 const duration=Math.min(w.end,s.time)-Math.max(w.start,s.time-dt);
 if(duration>0&&z.team>=0&&connected(s,z.team,z.i)){
  const t=z.team,gain=Math.min(s.rules.target-s.score[t],duration*rate);
  s.score[t]=Math.round((s.score[t]+gain)*1e6)/1e6;
  s.stats[t].bonus=Math.round((s.stats[t].bonus+gain)*1e6)/1e6
 }
 if(s.time>=w.end)log(s,'限时争夺结束 · '+label+' 恢复常规计分')
}
