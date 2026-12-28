import {LETTERS,isCampus} from './battlefield.js';
import {stages,stepName} from './breakthrough.js';
import {chapters,expanded,headcount,measure} from './organization.js';
import {equipment,call} from './sim.js';
import {DOCTRINES,validDoctrine} from './tactics.js';
import './lobbyReview.css';

const teams=['蓝方','红方'];
const safe=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');
const real=r=>isCampus(r)&&r.mode==='control'&&r.exercise==='real';
const held=(s,t)=>s.zones.filter(z=>z.team===t&&!z.contest&&!(z.closed>s.time)).length;
const doctrine=(s,t)=>DOCTRINES[validDoctrine(s.doctrines?.[t])].name;
const stat=(label,value)=>`<div><span>${label}</span><strong>${value}</strong></div>`;
const mode=r=>r.chapter!=null?chapters[r.chapter]?.name:r.operation==='siege'?'分区攻防':r.mode==='rotate'?'轮换焦点':r.mode==='eliminate'?'全歼演习':isCampus(r)?'全图占点':'宁荫湖争夺';

function stateLine(s,t){
 const r=s.rules,b=s.battle,men=measure(s.u.filter(u=>u.t===t));
 if(b)return stat('推进至',stepName[b.phase])+stat('蓝方稳固',s.zones.filter(z=>z.secured).length+' / '+s.zones.length)+stat('剩余兵力票',b.tickets??'—');
 const us=expanded(r)?stat('我方在场',men.men+' 人'):stat('我方在场',men.groups+' 队');
 if(r.mode==='eliminate')return stat('我方击退',s.kills[t])+stat('敌方击退',s.kills[1-t])+us;
 if(real(r))return stat('我方稳控',held(s,t)+' / '+s.zones.length)+stat('对方稳控',held(s,1-t)+' / '+s.zones.length)+us;
 return stat('我方积分',Math.round(s.score[t]))+stat('对方积分',Math.round(s.score[1-t]))+us
}

function sectorStrip(s){
 if(!s.battle)return '';
 return '<div class="reviewSectors" aria-label="分区进度">'+stages.map((ids,i)=>{
  const cleared=ids.every(j=>s.zones[j]?.secured);
  const state=cleared?'clear':i===s.battle.phase?'last':'locked';
  const status=cleared?'已突破':state==='last'?'终局位置':'未开放';
  return `<div class="${state}" title="${stepName[i]} · ${status}"><span>${stepName[i]}</span>${ids.map(j=>`<b class="${s.zones[j]?.secured?'secured':''}">${LETTERS[j]}</b>`).join('')}</div>`
 }).join('')+'</div>'
}

function comparison(s,t){
 const foe=1-t,a=s.stats[t],b=s.stats[foe];
 const row=(label,x,y,strong=false)=>{
  const sum=x+y,ratio=sum?Math.round(100*x/sum):50;
  return `<div class="pair${strong?' result':''}" style="--balance:${ratio}%"><strong>${x}</strong><span>${label}</span><strong>${y}</strong></div>`
 };
 const pair=(name,key)=>row(name,a[key]??0,b[key]??0);
 return `<div class="compare"><div class="versus"><b>${teams[t]} · ${doctrine(s,t)}</b><span>战果对比</span><b>${teams[foe]} · ${doctrine(s,foe)}</b></div>
  ${row(real(s.rules)?'参考积分':'积分',Math.round(s.score[t]),Math.round(s.score[foe]),true)}
  ${row('击退分队',s.kills[t],s.kills[foe])}${pair('夺控次数','captures')}${pair('侦察上报','reports')}${pair('地面射击','shots')}
  ${isCampus(s.rules)?pair('航空投放','drops')+pair('击落直升机','airKills')+pair('防空拦截','intercepts'):''}
 </div>`
}

function trendChart(s){
 const history=s.history;if(!history||history.length<2)return '';
 // Siege waves can last longer than the retained rolling history.
 const first=history[0].t,last=history.at(-1).t,span=Math.max(1,last-first);
 const active=!!s.battle&&history.every(p=>Number.isFinite(p.u0)&&Number.isFinite(p.u1)),base=active?'u':'s';
 const peak=Math.max(1,...history.map(p=>Math.max(p[base+0],p[base+1])));
 const line=t=>history.map(p=>(4+(p.t-first)/span*352).toFixed(1)+','+(76-70*p[base+t]/peak).toFixed(1)).join(' ');
 const label=active?'在场分队变化':'积分趋势';
 return `<figure class="chartBox"><figcaption>${label}<span><b class="blue">蓝方</b> <b class="red">红方</b></span></figcaption>
  <div><span>${peak}</span><svg viewBox="0 0 360 82" preserveAspectRatio="none" role="img" aria-label="${label}，从 ${fmt(first)} 至 ${fmt(last)}">
  <path d="M4 6H356 M4 41H356 M4 76H356" stroke="#d0dcc43b" stroke-dasharray="4 4"/>
  ${[0,1].map(t=>`<polyline points="${line(t)}" class="${t?'red':'blue'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join('')}
  </svg></div><footer>${fmt(first)}<time>${fmt(last)}</time></footer></figure>`
}

function observations(s,t){
 const count=measure(s.u.filter(u=>u.t===t)),notes=[],r=s.rules;
 const add=(kind,text)=>notes.push(`<p><b>${kind}</b>${text}</p>`);
 if(s.battle){
  const left=stages[s.battle.phase].filter(i=>!s.zones[i].secured);
  const text=left.length?left.map(i=>LETTERS[i]).join('、')+' 尚未稳固。':'已突破全部五区。';
  add('进度',stepName[s.battle.phase]+' · '+text+' 蓝方累计消耗 '+(s.battle.spent??0)+' 票。')
 }else if(real(r)){
  const intact=Math.round(count.men*100/Math.max(1,headcount(r)));
  const clock=s.wg?.holdClock?.[t]??0;
  const last=r.chapter!=null?'':clock?'终局已持续稳控 '+Math.floor(clock)+' 秒。':'争夺和封锁都会中断稳控。';
  add('裁决','我方剩余兵力 '+intact+'%。'+last)
 }else if(s.rules.mode==='rotate'){
  add('焦点','最后计分区为 '+LETTERS[s.activeZone]+'。轮换间隔为 '+r.rotation+' 秒。')
 }
 const n=s.stats[t].reports??0;
 add('侦察','我方上报 '+n+' 次。'+(n<3?'可先派侦察车探路，再让主力跟进。':'收到上报后，可在战报中定位前线分队。'));
 // Match perspectives carry a single team's artillery counters.
 const wg=s.wg?.stats,own=Array.isArray(wg)?wg[t]:wg;
 if(isCampus(r)&&own){
  add('支援','炮火急袭 '+own.artillery+' 次，远程烟幕 '+own.smokeArt+' 次。'+(!own.smokeArt?'烟幕可掩护步兵转移。':''))
 }
 return `<div class="aarBox"><h3>导演部讲评</h3>${notes.join('')}</div>`
}

function leaders(s){
 const units=[...(s.mvp||[])].sort((a,b)=>b.kills-a.kills||b.vet-a.vet).slice(0,4);
 if(!units.length)return '';
 return `<div class="mvpBox"><h3>荣誉分队</h3><div class="mvpList">${units.map(u=>{
  const grade=u.vet>=2?' ★★':u.vet>=1?' ★':'';
  return `<span class="${u.t?'red':'blue'}">${call(u)}　${equipment[u.k].name}${grade}<b>击退 ${u.kills}</b></span>`
 }).join('')}</div></div>`
}

function timeline(s,t){
 const commands=Array.isArray(s.commandLog?.[0])?s.commandLog[t]:s.commandLog;
 const lines=[...s.timeline,...(commands||[]).map(e=>({...e,mine:true}))].sort((a,b)=>a.at-b.at);
 if(!lines.length)return '';
 return `<details class="logFold"><summary>演习记录 <span>${lines.length} 条</span></summary>
 <div class="milestones" tabindex="0">${lines.map(e=>`<p><time>${fmt(e.at)}</time><span>${e.mine?'我方 · ':''}${safe(e.text)}</span></p>`).join('')}</div></details>`
}

export function report(s,t){
 const result=s.win===2?'演习战平':s.win===t?'演习获胜':'演习失利';
 const role=s.battle?t?'防守':'进攻':'指挥员';
 return `<div class="review" data-team="${t}">
  <header><div><small>${safe(mode(s.rules))}　/　${teams[t]+role}　·　${fmt(s.time)}</small>
   <h2>${result}</h2><p>${safe(s.reason)}</p></div>
   <div class="reviewSummary">${stateLine(s,t)}</div>
  </header>
  ${sectorStrip(s)}
  <div class="reviewBody">${comparison(s,t)}<div class="insights">${trendChart(s)}${observations(s,t)}${leaders(s)}</div></div>
  ${timeline(s,t)}
 </div>`
}
