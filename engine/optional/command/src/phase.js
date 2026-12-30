import {$} from './dom.js';
import {clock,stanceName,triggerText,missionText,subjects} from './operations.js';
import './phase.css';
export function describe(m){
 if(!m)return '待命';
 if(m.kind==='reserve')return m.guard?'就地固守':'预备待命';
 const target=m.kind==='focus'?'焦点':'ABCDEFGHI'[m.zone]+' 区';
 return target+' · '+stanceName[m.stance]
}
const option=(v,label)=>'<option value="'+v+'">'+label+'</option>';
const selected=g=>g.selected.map(i=>g.s.u[i]).filter(u=>u&&!u.out&&u.t===g.team);
export function planner(g,{order}){
 const panel=document.createElement('div');
 panel.id='planSheet';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','planHead');
 $('hud').append(panel);
 let focus,before,openedFor;
 const set=(id,v)=>$(id).value=v;
 function close(){
  if(panel.hidden)return;
  panel.hidden=true;panel.replaceChildren();g.editing=false;
  if(focus?.isConnected)focus.focus({preventScroll:true})
 }
 function open(){
  const s=g.s,units=selected(g),r=s.rules;
  if(!units.length)return;
  focus=$('makePlan');g.editing=true;g.mode='';g.drag=null;openedFor=units.map(u=>u.i);
  const rally=r.mode==='eliminate';
  const army=units[0].army||0,front=r.armies===2&&army===1?2:army;
  const primary=r.field==='campus'?front*3+2*g.team:0;
  const nextGoal=r.field==='campus'?front*3+1:1;
  const mark=s.zones.map((z,i)=>option(i,'ABCDEFGHI'[i]+'　'+z.name)).join('');
  const goals=mark+(r.mode==='rotate'?option('focus','随焦点转移'):'')+option('reserve','留作预备');
  function phase(i){
   return '<div class="stage"><div><b>0'+i+'</b><strong>第'+(i===1?'一':'二')+'阶段</strong></div><label>任务位置<select id="place'+i+'">'+goals+'</select></label><label>行动姿态<select id="style'+i+'">'+Object.entries(stanceName).map(([k,v])=>option(k,v)).join('')+'</select></label><p id="detail'+i+'"></p></div>'
  }
  const name=subjects(s,units);
  panel.innerHTML='<section><header><small>作战计划　/　'+(g.team?'红方':'蓝方')+'　·　'+name+'</small><button id="closePlan" aria-label="取消">×</button></header>'+
   '<h2 id="planHead">分阶段下令</h2><div class="planMeta"><span>'+units.length+' 支分队　·　'+({auto:'自动队形',column:'纵列队形',line:'横列队形'})[g.formation]+'</span><span id="planTime"></span></div>'+
   phase(1)+'<div class="trigger"><span>转入条件</span><select aria-label="转入条件" id="whenPlan">'+option('time','到达指定时间')+(rally?'':option('capture','我方占领据点'))+option('manual','等待手动下令')+'</select>'+
   '<label id="timeBox">T + <input type="number" id="atPlan" step="1" max="'+(r.limit-1)+'" aria-label="从开演起的秒数"> 秒</label><select aria-label="触发据点" id="capturePlan">'+mark+'</select><span id="manualBox">开演后点「执行二阶段」</span></div>'+
   phase(2)+'<div id="planRead" role="status"></div><footer><button id="discardPlan">取消</button><button class="primary" id="signPlan">签发计划　→</button></footer></section>';
  const place=(i,m)=>{set('place'+i,m.kind==='reserve'||m.kind==='focus'?m.kind:m.zone);set('style'+i,m.stance)};
  const first=s.plans[units[0].i];
  before=first&&units.every(u=>s.plans[u.i]?.id===first.id&&s.plans[u.i].phase===1)?first:null;
  place(1,before?.first||{kind:'zone',zone:primary,stance:'scout'});
  place(2,before?.second||{kind:r.mode==='rotate'?'focus':'zone',zone:nextGoal,stance:'assault'});
  set('whenPlan',before?.trigger.kind||(s.time>=r.limit-1?'manual':'time'));
  set('atPlan',before?.trigger.at??Math.min(Math.floor(s.time)+60,r.limit-1));
  set('capturePlan',before?.trigger.zone??primary);
  const goal=i=>{
   const v=$('place'+i).value;
   return {kind:['focus','reserve'].includes(v)?v:rally?'rally':'zone',zone:+v>=0?+v:-1,stance:$('style'+i).value}
  };
  const read=()=>({first:goal(1),second:goal(2),trigger:{kind:$('whenPlan').value,at:+$('atPlan').value,zone:+$('capturePlan').value}});
  function update(){
   const {first:a,second:b,trigger:t}=read();
   $('capturePlan').hidden=t.kind!=='capture';$('timeBox').hidden=t.kind!=='time';$('manualBox').hidden=t.kind!=='manual';
   $('atPlan').min=Math.floor(g.s.time)+1;
   const expired=t.kind==='time'&&(!Number.isInteger(t.at)||t.at<=g.s.time||t.at>=r.limit);
   const ready=g.room&&(!g.room.ready||(g.planning&&g.room.prepared[g.team]));
   const live=openedFor.some(i=>!g.s.u[i]?.out);
   for(const [i,m] of [[1,a],[2,b]]){
    const hint=m.kind==='reserve'?'部队原地待命，按 P 统一选取预备队。':m.stance==='scout'?'遇敌停止、上报并尽量拉开距离，不主动开火。':m.stance==='guard'?'抵达后寻找附近掩护，守住位置。':rally?'向标记集结，遇到可见敌方时交战。':'向目标推进，遇敌交战，补员后继续任务。';
    $('detail'+i).textContent=hint
   }
   const time='T+'+clock(g.s.time)+(g.room?' · 联机计时':g.planning?' · 部署中':' · 已暂停');
   if($('planTime').textContent!==time)$('planTime').textContent=time;
   const locked=ready||!live||expired;
   const summary=ready?'请先取消准备或等待对手上线。':!live?'所选分队已退出。':expired?'时间应晚于当前时刻，最晚为 T+'+clock(r.limit-1)+'。':describe(a)+'　→　'+triggerText(t)+'　→　'+describe(b);
   const line=$('planRead');if(line.textContent!==summary)line.textContent=summary;
   line.classList.toggle('bad',!!locked);$('signPlan').disabled=!!locked
  }
  panel.oninput=panel.onchange=update;
  panel.onclick=e=>{if(e.target===panel)close()};
  $('closePlan').onclick=$('discardPlan').onclick=close;
  $('signPlan').onclick=()=>{
   update();if($('signPlan').disabled)return;
   const payload=read();close();order('plan',payload)
  };
  panel.hidden=false;update();$('place1').focus({preventScroll:true})
 }
 panel.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
  if(e.key==='Tab'){
   const all=[...panel.querySelectorAll('button,select,input')].filter(n=>!n.disabled&&n.getClientRects().length);
   if(e.shiftKey&&e.target===all[0]||!e.shiftKey&&e.target===all.at(-1)){e.preventDefault();(e.shiftKey?all.at(-1):all[0]).focus()}
  }
 };
 return {open,close,refresh(){if(!panel.hidden){if(g.s.win>=0)close();else panel.onchange()}}}
}
