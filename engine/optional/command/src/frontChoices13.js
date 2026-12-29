import {$} from './dom.js';
import {connected,lineValue} from './fronts.js';
import {provinces,LETTERS} from './battlefield.js';
import {objective} from './initiative.js';

// Conquest uses three simultaneous scoring lines. Keep it separate from
// breakthrough's sequential, locked sectors even when both use one map.
export function frontChoices(deck,g,api){
 const el=document.createElement('div');
 el.id='linesPop13';el.className='pop13';el.hidden=true;
 el.innerHTML='<h3>全图占点 <small>点战线定位，点增援派遣所选部队</small></h3>'+
 provinces.map((p,i)=>'<div class="cmdLine13"><button id="seeRoute'+i+'">'+p+'<span>'+'<b></b>'.repeat(3)+'</span><small></small></button>'+
 '<button id="sendRoute'+i+'">增援</button></div>').join('')+
 '<h3 id="opName13">临时任务</h3><div class="cmdLine13" id="opLine13"><button id="seeTask13"></button><button id="sendTask13"></button></div>'+
 '<h3 id="supplyName13">保障</h3><div id="extraSupply13"><button id="supplyMen13">补员</button><button id="supplyAir13">航空整备</button></div>';
 deck.querySelector('.unit13').append(el);
 for(let i=0;i<3;i++){
  $('seeRoute'+i).onclick=()=>api.locateLine(i);
  $('sendRoute'+i).onclick=()=>api.order('front',{front:i});
 }
 $('seeTask13').onclick=()=>{
  const w=objective(g.s.rules,g.s.time);
  if(w)api.locateFlag(g.s.zones[w.zone])
 };
 $('sendTask13').onclick=()=>api.action('op');
 $('supplyMen13').onclick=()=>api.action('landRush');
 $('supplyAir13').onclick=()=>api.action('airRush');
 function label(node,s){if(node.textContent!==s)node.textContent=s}
 return function refresh(s,selected){
  const t=g.team,w=objective(s.rules,s.time),real=s.rules.exercise==='real';
  for(let i=0;i<3;i++){
   const view=$('seeRoute'+i),send=$('sendRoute'+i),v=lineValue(s,t,i);
   const chips=view.querySelectorAll('b');
   for(const [j,chip] of chips.entries()){
    const k=i*3+j,z=s.zones[k];label(chip,LETTERS[k]);
    const tone=z.contest?'alert':connected(s,0,k)?'blue':connected(s,1,k)?'red':'off';
    if(chip.dataset.tone!==tone)chip.dataset.tone=tone
   }
   label(view.querySelector('small'),v.lost!=null?'中断':v.busy!=null?LETTERS[v.busy]+' 争夺':
      !real&&v.bonus?'+'+v.bonus+' 分/秒':'我方 '+v.count+'/3');
   send.disabled=!selected.length;
   send.title='将所选分队分配到'+provinces[i]
  }
  $('opName13').hidden=$('opLine13').hidden=!w;
  if(w){
   const selectedFree=selected.filter(u=>!s.plans[u.i]);
   const recall=selectedFree.length&&selectedFree.every(u=>s.tasks[u.i]?.until);
   label($('opName13'),real?'临时任务 · 到时自动归建':'限时占点 · 控制后每秒额外 2 分');
   label($('seeTask13'),LETTERS[w.zone]+'　'+(real?'归建倒计时 '+Math.ceil(w.end-s.time):(w.live?'加分剩余 ':'加分倒计时 ')+w.left)+'s');
   label($('sendTask13'),recall?'归建 O':'增援 O');$('sendTask13').disabled=!selectedFree.length
  }
  const supply=s.logistics;
  $('supplyName13').hidden=$('extraSupply13').hidden=!supply||g.planning;
  if(supply&&!g.planning){
   const next=Math.ceil((supply.turn+1)*100-s.time);
   label($('supplyName13'),supply.spent?'保障已使用 · '+next+'s 后刷新':'本轮保障 · 任选一次');
   $('supplyMen13').disabled=supply.spent||!supply.waiting;
   $('supplyAir13').disabled=supply.spent||!(supply.air>=0);
   label($('supplyMen13'),'补员 '+(supply.waiting?'×'+supply.waiting:''))
  }
 }
}
