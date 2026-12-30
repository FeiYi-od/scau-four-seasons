import {$} from './dom.js';
import {clock,triggerText,missionText,stanceName} from './operations.js';
import {describe} from './phase.js';
import './journal.css';
// Read only the friendly perspective. References in a dispatch are own slots,
// never live opponent coordinates or a target that has left sight.
export function journal(g,{choose,wide}){
 const btn=document.createElement('button');btn.id='reports';btn.title='指挥战报 · N';btn.setAttribute('aria-label','指挥战报');
 btn.innerHTML='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 2h14v16H3zM6 6h8M6 10h8M6 14h4"/></svg><span>战报</span><b hidden></b>';
 $('cinema').before(btn);
 const wrap=document.createElement('aside');wrap.id='journal';wrap.hidden=true;wrap.setAttribute('aria-label','战报');
 wrap.innerHTML='<header><strong>指挥战报</strong><span></span><button id="closeReports" title="关闭 · N" aria-label="关闭战报">×</button></header><small>旅级任务　/　点击定位</small><div id="postings"></div><small>侦察与命令</small><div id="dispatchLog"></div>';
 $('hud').append(wrap);
 const badge=btn.querySelector('b'),at=wrap.querySelector('header span'),rows=$('postings'),list=$('dispatchLog');
 let read='',next=0,key='',count=0,last='';
 const close=()=>{wrap.hidden=true;btn.classList.remove('active')};
 function toggle(){
  if(g.lab||g.cinema||g.editing)return;
  if(!wrap.hidden)return close();
  wrap.hidden=false;btn.classList.add('active');next=0;
  $('details').hidden=true;$('min').textContent='+';
  draw()
 }
 $('closeReports').onclick=close;btn.onclick=toggle;
 const jump=ids=>{
  const units=ids.map(i=>g.s.u[i]).filter(u=>u?.t===g.team&&!u.out);
  if(!units.length)return;
  choose(units.map(u=>u.i));
  const active=units.filter(u=>!u.dead);
  if(active.length){
   const center=k=>active.reduce((v,u)=>v+u[k],0)/active.length;
   const x=center('x'),z=center('z');
   if(g.big){g.mx=x;g.mz0=z;g.mz=Math.max(1,g.mz)}
   else wide(x,z,Math.min(196,Math.max(86,...active.map(u=>Math.hypot(u.x-x,u.z-z)*2.1))))
  }
  close()
 };
 wrap.onclick=e=>{
  const b=e.target.closest('button[data-units]');
  if(b)jump(b.dataset.units.split(',').map(Number))
 };
 function reset(){close();read=last=key='';count=0;next=0;badge.hidden=true}
 function draw(){
  btn.hidden=g.lab;
  if(g.lab||g.cinema||g.editing||g.s.win>=0){close();return}
  if(performance.now()<next)return;next=performance.now()+250;
  const {s,team}=g,log=s.commandLog||[],recent=log[0],stamp=recent?[recent.at,recent.text,recent.ids].join('/'):'';
  if(!stamp){read=last='';count=0}
  if(wrap.hidden){
   if(stamp!==last&&stamp!==read&&recent){
    const from=log.findIndex(a=>[a.at,a.text,a.ids].join('/')===last);
    count+=log.slice(0,from<0?log.length:from).filter(a=>a.text.includes('侦察上报')||a.text.includes('第二阶段')).length;
   }
   last=stamp;badge.hidden=!count;badge.textContent=count>9?'9+':String(count);return
  }
  badge.hidden=true;count=0;last=read=stamp;
  at.textContent=(team?'红方':'蓝方')+'　T+'+clock(s.time);
  const unique=tags=>{const v=[...new Set(tags)];return v.length===1?v[0]:'分头行动'};
  const form=[];
  for(let k=0;k<s.rules.size/4;k++){
    const troops=s.u.filter(u=>u.t===team&&u.group===k&&!u.out),alive=troops.filter(u=>!u.dead);
    const title=(Math.floor(k/s.rules.brigades)+1)+'连 '+(k%s.rules.brigades+1)+'组';
    const task=unique(troops.map(u=>s.tasks[u.i]?missionText(s.tasks[u.i]):u.mode==='hold'?'待命':u.mode==='return'?'回撤':'机动'));
    const st=unique(troops.map(u=>stanceName[u.stance]||'警戒'));
    const p=troops.map(u=>s.plans[u.i]).filter(Boolean),a=p[0];
    const alert=alive.some(u=>u.routeFailed&&!u.replanning)?alive.filter(u=>u.routeFailed&&!u.replanning).length+'队受阻':alive.some(u=>u.contact>=0)?'侦察接触':alive.some(u=>u.engage>=0)?'交战中':alive.some(u=>u.pending)?'规划中':'';
    const phase=!a?'':p.some(t=>t.phase!==a.phase||t.id!==a.id)||p.length<troops.length?'部分分队独立执行':a.phase===1?triggerText(a.trigger)+' → '+describe(a.second):'已进入第二阶段';
    const b=troops.length?'<button data-units="'+troops.map(u=>u.i).join(',')+'">':'<button disabled>';
    form.push(b+'<strong>'+title+'</strong><span>'+(troops.length?[task,st===task?'':st].filter(Boolean).join(' · '):'已退出')+'</span><b>'+alive.length+'/4</b>'+
     (phase||alert?'<em>'+[alert,phase].filter(Boolean).join('　')+'</em>':'')+'</button>')
  }
  const html=form.join(''),id=html+stamp;
  if(id!==key){
   if(rows.innerHTML!==html)rows.innerHTML=html;
   list.replaceChildren();
   for(const a of log){
    const b=document.createElement('button'),time=document.createElement('time'),msg=document.createElement('span');
    time.textContent=clock(a.at);msg.textContent=a.text;b.append(time,msg);
    if(a.ids?.length&&a.ids.some(i=>s.u[i]?.t===team&&!s.u[i].out))b.dataset.units=a.ids.join(',');
    else b.disabled=true;
    if(a.text.includes('侦察上报'))b.className='recon';
    list.append(b)
   }
   if(!log.length)list.textContent='暂无战报。下达任务后，命令和侦察上报会记录在这里。';
   key=id
  }
 }
 return {draw,toggle,close,reset,get opened(){return !wrap.hidden}}
}
