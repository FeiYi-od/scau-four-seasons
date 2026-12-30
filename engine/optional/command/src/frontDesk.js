import {airNames} from './aviation.js';
import {objective,rate as bonus} from './initiative.js';
import {hasLines,lineValue,chain,connected} from './fronts.js';
import {LETTERS,provinces} from './battlefield.js';
import {$} from './dom.js';
import './frontDesk.css';

export function frontDesk(g,api){
 const panel=document.createElement('aside');panel.id='frontDesk';panel.className='panel';
 panel.hidden=true;
 panel.innerHTML='<div><b>三线战况</b><small id="earn"></small><button id="lineAll" title="各军接管自己战线，会替换全军原命令 · U">全军推进 <kbd>U</kbd></button></div>'+
  '<div id="opBox"><button id="opView" title="定位本轮目标 · 每 100 秒的最后 30 秒，控制此点可额外得 2 分/秒"></button><button id="sendOp" title="派所选部队临时增援，结束后自动恢复原任务，跳过已签发计划的部队">增援 O</button></div>'+
  '<div id="resupply"><b id="allowance" title="每 100 秒任选一次，不累计">保障 1</b><button id="landRush" title="最多 4 支已等待补员的队伍，本次各提前最多 10 秒">补员</button><button id="airRush" title="让等待时间最长的机体或战机补给缩短最多 20 秒">航空</button></div>'+
  provinces.map((name,i)=>'<div><button id="viewLine'+i+'" class="lineView" title="定位'+name+'"><b>'+name+'</b><span><i></i><i></i><i></i></span><em></em></button><button id="backLine'+i+'" title="派选中的部队接管这条线，覆盖其原任务">增援</button></div>').join('');
 $('hud').append(panel);
 for(const id of ['landRush','airRush'])$(id).onclick=()=>api.action(id);
 $('sendOp').onclick=()=>api.action('op');
 $('opView').onclick=()=>{
  const w=objective(g.s.rules,g.s.time);if(!w)return;
  const z=g.s.zones[w.zone];g.mx=z.x;g.mz0=z.z;g.big=true;g.mode='';g.mz=3.6
 };
 $('lineAll').onclick=()=>api.action('front');
 for(let i=0;i<3;i++){
  $('backLine'+i).onclick=()=>api.order('front',{front:i});
  $('viewLine'+i).onclick=()=>{
   const z=g.s.zones.slice(3*i,3*i+3);
   const x=z.map(v=>v.x),y=z.map(v=>v.z);
   g.mx=(Math.min(...x)+Math.max(...x))*.5;g.mz0=(Math.min(...y)+Math.max(...y))*.5;
   g.big=true;g.mode='';g.mz=i===1?1.48:2.7
  }
 }
 let refresh=-1;
 return function(){
  const {s,team:t}=g;
  panel.hidden=!!s.battle||!hasLines(s.rules)||g.air>=0||g.lab||g.cinema||g.tutorial&&!g.lineLesson||g.showcase||g.editing||!(g.big||g.commandView);
  if(panel.hidden||performance.now()<refresh)return;
  refresh=performance.now()+150;
  const disabled=!!(g.room&&(!g.room.ready||g.planning&&g.room.prepared[t]));
  $('lineAll').disabled=disabled;
  const committed=s.tasks.filter(a=>a?.front!=null).length;
  $('lineAll').classList.toggle('linked',committed>0);
  $('lineAll').title='按军接管战线，替换全军任务（含预备队） · 当前 '+committed+' 队执行中';
  const supply=s.logistics;
  $('resupply').hidden=!supply||g.planning;
  if(supply){
   const next=Math.ceil((supply.turn+1)*100-s.time);
   $('allowance').textContent=supply.spent?'下轮 '+next+'s':'保障 1';
   $('landRush').disabled=disabled||!supply.waiting;
   $('landRush').textContent=supply.waiting?'补员 ×'+supply.waiting:'补员';
   $('airRush').disabled=disabled||!(supply.air>=0);
   $('airRush').textContent=supply.air>=0?airNames[supply.air]:'航空';
   $('resupply').classList.toggle('available',!supply.spent&&(supply.waiting>0||supply.air>=0))
  }
  const real=s.rules.exercise==='real';
  const pace=[0,0],w=objective(s.rules,s.time);
  $('opBox').hidden=!w;
  if(w){
   const z=s.zones[w.zone],list=g.selected.filter(i=>!s.u[i].out&&!s.plans[i]);
   if(w.live&&z.team>=0&&connected(s,z.team,z.i))pace[z.team]+=bonus;
   $('opView').textContent=real?'本轮调度 '+LETTERS[w.zone]+' · '+Math.ceil(w.end-s.time)+'s':'★ '+LETTERS[w.zone]+(w.live?'  +2/秒 · 余':'  加分倒计时 ')+w.left+'s';
   $('opView').title=real?'临时增援本轮指定据点，结束后归建':'每轮最后 30 秒，控制此点每秒额外得 2 分';
   $('opBox').classList.toggle('live',w.live&&!real);
   $('sendOp').disabled=disabled||!list.length;
   $('sendOp').textContent=list.length&&list.every(i=>s.tasks[i]?.until)?'归建 O':'增援 O'
  }
  for(let j=0;j<3;j++){
   const value=lineValue(s,t,j),op=lineValue(s,1-t,j);
   pace[t]+=value.count+value.bonus;pace[1-t]+=op.count+op.bonus;
   const el=$('viewLine'+j),push=$('backLine'+j);
   const caption=value.lost!=null?'中断 '+Math.ceil(s.zones[value.lost].closed-s.time)+'s':
    value.busy!=null?LETTERS[value.busy]+' 争夺':!real&&value.bonus?'连线 +'+value.bonus:value.count+' / 3';
   const label=el.querySelector('em');
   if(label.textContent!==caption)label.textContent=caption;
   el.classList.toggle('urgent',value.busy!=null||value.lost!=null);
   const order=s.tasks.filter(a=>a?.front===j).length;
   el.title=provinces[j]+' · '+order+' 队执行分线推进 · 点击定位';
   push.disabled=disabled||!g.selected.length;
   push.title='派所选 '+g.selected.length+' 队接管'+provinces[j]+'，替换所选任务';
   const pips=el.querySelectorAll('i');
   for(let k=0;k<3;k++){
    const id=value.order[k],z=s.zones[id],pip=pips[k],style=z.closed>s.time?'off':z.contest?'hot':z.team<0?'neutral':z.team?'r':'b';
    if(pip.className!==style)pip.className=style;
    if(pip.textContent!==LETTERS[id])pip.textContent=LETTERS[id];
    pip.title=z.name
   }
  }
  const rate=real?'稳控 '+s.zones.filter(z=>connected(s,t,z.i)).length+'/7':'+'+pace[t]+' / 秒';if($('earn').textContent!==rate)$('earn').textContent=rate;
  $('earn').title=real?'连续 20 秒稳控七点，争夺与封锁时不计入':'我方每秒 '+pace[t]+' 分，对方 '+pace[1-t]+' 分。从己方起点每多连接一处，额外 +0.5 分/秒'
 }
}
export function drawChains(c,pt,s,small=false){
 if(s.battle||!hasLines(s.rules))return;
 const ink=['#57d2ff','#ff8569'];
 c.save();c.lineCap='round';
 for(let j=0;j<3;j++){
  const a=chain(j,0),blue=lineValue(s,0,j),red=lineValue(s,1,j);
  for(let k=0;k<2;k++){
   const q=s.zones[a[k]],r=s.zones[a[k+1]],l=pt(q.x,q.z),v=pt(r.x,r.z);
   if(!l||!v)continue;
   const owned=blue.depth>=k+2?0:red.depth>=3-k?1:-1;
   c.beginPath();c.moveTo(...l);c.lineTo(...v);
   c.lineWidth=small?2:owned<0?3:6;c.strokeStyle='#222f248a';c.stroke();
   if(owned<0)c.setLineDash(small?[2,3]:[6,6]);
   c.lineWidth=small?1:owned<0?1.5:3;c.strokeStyle=ink[owned]||'#f5e6b290';c.stroke();c.setLineDash([])
  }
 }
 c.restore()
}
