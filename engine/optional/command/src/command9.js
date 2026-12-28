import {spec,specialties,benefits,jobs,duty,unitRole} from './specialty.js';
import {movable} from './floating.js';
import {$} from './dom.js';
import {expanded,measure,headcount,role,post,complement} from './organization.js';
import {safePoint,workCrew,PROJECTS,buildTime,maxWorks} from './fieldworks.js';
import {frontIds} from './breakthrough.js';
import {LETTERS} from './battlefield.js';
import './worksDesk13.css';

const names={staff:'地面编制',build:'工程与工事',infil:'信标渗透'};
const keys={staff:'r9staff',build:'r9build',infil:'infil10'};
const alive=u=>u&&!u.out&&!u.dead;
const ready=(s,u)=>alive(u)&&u.k===2&&!u.jobSite&&!u.infil&&!s.plans?.[u.i];
const sitesOf=(s,t)=>(s.sites||[]).filter(b=>b.team===t);
const beacons=(s,t)=>s.zones.filter(z=>z.team===t);
const held=(s,t)=>s.zones.filter(z=>z.work?.team===t).length;
const ink=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const pressed=on=>'aria-pressed="'+!!on+'"';
const off=(why)=>why?'disabled title="'+why+'"':'';
const meter=(value,max,name)=>`<progress aria-label="${name}" max="${max}" value="${Math.max(0,Math.min(value,max))}"></progress>`;
const line=(name,right='')=>`<div class="deskLine"><b>${name}</b><span>${right}</span></div>`;
const hint=(text,warning=false)=>`<p class="deskHint${warning?' warning':''}">${text}</p>`;
const row=html=>'<div class="deskRow">'+html+'</div>';
const clock=t=>t<60?Math.ceil(t)+' 秒':Math.floor(t/60)+' 分'+(t%60?' '+Math.ceil(t%60)+' 秒':'');
const icons={
 sand:'M3 4h8v5H3zM13 4h8v5h-8zM7 10h10v5H7zM1 10h4v5H1zM19 10h4v5h-4zM3 16h8v5H3zM13 16h8v5h-8z',
 stop:'M5 3l14 18M19 3 5 21M2 16l20-8M3 21h4m10 0h4',
 nest:'M3 19h18M5 19v-6l4-5h6l3 5v6M9 13h7l6-3M8 16h4',
 tower:'M4 8 12 3l8 5H4zm2 0v5h12V8M5 13h14M8 13l-2 9m10-9 2 9M9 14l8 7m-2-7-8 7',
 cover:'M3 20V9l9-5 9 5v11H3ZM7 20v-7h10v7M6 10h12',
 aid:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
 staff:'M8 3h8v6H8zM12 9v5M5 17v-3h14v3M2 17h6v4H2zM16 17h6v4h-6z',
 build:'M4 21V4m0 2h7l2-2h7v10h-7l-2 2H4M8 21H2',
 infil:'M12 20v-7M8 21h8M10 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 6a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8M5 3a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14'
};
const icon=k=>`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const projects=['sand','stop','nest','tower','cover','aid'];
const needs=(s,t,z)=>{
 if(!safePoint(z,t,s.time))return z.closed>s.time?'信标被封锁':'信标争夺中';
 if(!workCrew(s,t,z))return '需要步兵进入据点';
 return ''
};
function blocker(s,t,z){
 if(sitesOf(s,t).length>=maxWorks(s.rules))return '工事已达上限';
 if(z)return z.work?'信标已有工事':needs(s,t,z)||(held(s,t)>=3?'信标工事已满 3 处':'');
 if(!s.u.some(u=>u.t===t&&ready(s,u)))return '暂无可用步兵';
 return ''
}
function catalog(s,t,z){
 const reason=blocker(s,t,z);
 return '<div class="sites11">'+projects.map(k=>{
  const a=PROJECTS[k],lack=a.cost-s.engineers.supply;
  const why=reason||(lack>0?'还差 '+lack+' 物资':'');
  const data=z?`data-job="${k}" data-zone="${z.i}"`:`data-free="${k}"`;
  return `<button ${data} ${off(why)}>
    <b>${icon(k)}${a.name}</b>
    <span>${a.desc}</span>
    <small><strong>${a.cost} 物资</strong>${lack>0?'还差 '+lack:clock(buildTime(k,s.rules))}</small>
   </button>`
 }).join('')+'</div>'
}
function buildPage(s,t,g){
 const selected=g.selected.filter(i=>s.u[i]?.t===t&&ready(s,s.u[i])).length;
 const reason=blocker(s,t);
 const source=reason||(selected?'优先派已选步兵 · '+selected+' 班可用':'自动就近选派步兵');
 const clear=s.obstacles?.length||s.sites?.some(b=>b.team!==t&&b.built);
 return line('选择类型，再点空地',`<em ${reason?'class="warn"':''}>${source}</em>`)+catalog(s,t)+
  (clear?`<div class="deskClear"><span>坦克或支援车可破障</span><button data-clear="1">清除障碍 <kbd>G</kbd></button></div>`:'')
}
function siteInfo(b,r){
 const a=PROJECTS[b.kind],duration=buildTime(b.kind,r);
 const state=b.built?(['nest','tower'].includes(b.kind)?b.staffed?'值守中':'缺少值守步兵':'已完工'):b.state||'准备施工';
 const warn=b.built?state==='缺少值守步兵':b.paused;
 const numbers=b.built?'耐久 '+Math.ceil(b.hp)+' / '+a.hp:'进度 '+Math.floor(b.progress*100/duration)+'%';
 return `<div class="deskProgress"><span class="${warn?'warn':'good'}">${state}</span><span>${numbers}</span></div>`+
   meter(b.built?b.hp:b.progress,b.built?a.hp:duration,b.built?'耐久':'进度')
}
function siteLabel(b){
 return b.anchor!=null?'信标 '+LETTERS[b.anchor]:b.automaticZone!=null?'自动 · '+LETTERS[b.automaticZone]:'编号 '+b.id
}
function sitePage(s,t){
 const sites=sitesOf(s,t);
 if(!sites.length)return hint('本方尚无工事。选择类型，再到地图或实景中放置。')+
  '<button class="deskAction" data-page="free">选择工事</button>';
 const needsCrew=sites.some(b=>!b.built&&b.state==='需接替')&&blockerForRelief(s,t);
 return (needsCrew?hint('暂无可用步兵。等候新梯队，或解除步兵的工程与计划。',true):'')+[false,true].map(done=>{
  const list=sites.filter(b=>!!b.built===done);if(!list.length)return '';
  return line(done?'已建成':'施工中',list.length+' 处')+list.map(b=>`<div class="r10site">
   <div class="workHead">${icon(b.kind)}<b>${PROJECTS[b.kind].name}</b><span>${siteLabel(b)}</span></div>
   ${siteInfo(b,s.rules)}
   <div class="deskRow">
    <button data-find="${b.id}">定位</button>
    ${b.state==='需接替'?`<button class="deskAction" data-works="resume" data-id="${b.id}" ${off(blockerForRelief(s,t))}>派班接替</button>`:''}
    <button class="deskDanger" data-works="remove" data-id="${b.id}">${done?'拆除':'取消施工'}</button>
   </div></div>`).join('')
 }).join('')
}
const blockerForRelief=(s,t)=>s.u.some(u=>u.t===t&&ready(s,u))?'':'暂无可用步兵';

function beaconPage(s,t,selected){
 const owned=beacons(s,t);
 const z=owned.find(p=>p.i===selected)||owned.find(p=>!p.work&&!needs(s,t,p))||owned[0];
 if(!z)return line('等待控制信标')+hint('先派步兵进入据点并取得控制权。施工期间保留一支步兵班，争夺或封锁会暂停施工。');
 const points=owned.map(p=>`<button data-point="${p.i}" ${pressed(p===z)} title="${p.name}">${LETTERS[p.i]}<small>${p.work?'已用':needs(s,t,p)?'等待':'就绪'}</small></button>`).join('');
 let html=line('选择己方信标','信标工事 '+held(s,t)+' / 3')+'<div class="deskPoints">'+points+'</div>'+
  `<div class="workHead"><b>${LETTERS[z.i]}　${z.name}</b><button data-locate="${z.i}">定位</button></div>`;
 const w=z.work;
 if(w){
  const a=PROJECTS[w.kind],b=s.sites?.find(v=>v.team===t&&v.id===w.siteId);
  return html+line(a.name)+siteInfo(b||{...w,state:w.paused?'暂停':'施工'},s.rules)+
    hint(w.paused?needs(s,t,z)||'等待净空':a.desc,w.paused)+
    `<button class="deskDanger" data-job="remove" data-zone="${z.i}">${w.built?'拆除工事':'取消施工'}</button>`
 }
 const why=blocker(s,t,z);
 return html+hint(why||'点下方类型直接开工。需要步兵留在据点内，失守后工事撤除。',!!why)+catalog(s,t,z)
}

function pick(units,label,selected,detail=''){
 const ids=units.filter(alive).map(u=>u.i),active=ids.length>0&&ids.every(i=>selected.has(i));
 return `<button ${ids.length?'data-pick="'+ids.join(',')+'"':'disabled'} ${pressed(active)}>${label}${detail?'<small>'+detail+'</small>':''}</button>`
}
function squadStatus(u,r){
 if(u.out)return '退场';
 if(u.heldBack)return '梯队待命';
 if(u.dead)return (u.entry?'进场 ':'补员 ')+Math.ceil(u.dead)+'s';
 return (u.people??0)+' / '+(u.cap??complement(u.slot,r))
}
function staffPage(s,us,g,company,sub,page){
 const r=s.rules,long=r.pace==='realism',part=us.filter(u=>u.army===company),unit=long?'营':'连';
 const selected=new Set(g.selected),men=units=>measure(units).men;
 const troop=long?part.slice(sub*12,sub*12+12):part;
 const armyTabs=Array.from({length:r.armies},(_,i)=>{
  const n=men(us.filter(u=>u.army===i));
  return `<button data-company="${i}" ${pressed(i===company)}>${i+1} ${unit}<small>${n} 人</small></button>`
 });
 let html=row(armyTabs.join(''));
 if(page==='role'){
  return html+line('按兵种选中本'+unit+'在场步兵')+'<div class="rolePick">'+specialties.map((name,i)=>{
   const group=part.filter(u=>u.k===2&&spec(u.slot,r)===i);
   return pick(group,`<b>${name}班　${group.filter(alive).length} 班</b>`,selected,benefits[i])
  }).join('')+'</div>'
 }
 if(long)html+=row(Array.from({length:4},(_,i)=>`<button data-sub="${i}" ${pressed(i===sub)}>${i+1} 连<small>${men(part.slice(i*12,i*12+12))} / 180</small></button>`).join(''));
 html+=row(pick(part,'选中在场全'+unit,selected)+(long?pick(troop,'选中在场全连',selected):''));
 const per=long?3:4,platoons=long?4:r.brigades-1;
 for(let n=0;n<=platoons;n++){
  const support=n===platoons,group=support?part.slice(-4):troop.slice(n*per,n*per+per);
  const cap=group.reduce((count,u)=>count+complement(u.slot,r),0);
  const title=`<b>${support?'配属车组':n+1+' 排'}</b><span>${men(group)} / ${cap} 人</span>`;
  html+='<div class="r9unit">'+pick(group,title,selected)+row(group.map(u=>pick([u],role(u.slot,r).replace('一班及排部','一班+排部'),selected,squadStatus(u,r))).join(''))+'</div>'
 }
 return html+hint(long?'步兵班 15 人，每排 3 班，每连 4 排。':'每排 3 个步兵班和 1 个火力班，排部 5 人随一班行动。')
}
function actionLabel(v){
 const f=v[6],pose=f&1024?'卧':f&512?'蹲':'站';
 return f&1?pose+'射'+(f&2048?' · 掩护':''):f&8192?v[4]>1?'匍匐前进':'卧倒':f&16384?'掩体边观察':f&4096?'交替推进':f&2048?pose+'姿掩护':f&256?pose+' · 掩体':f&2?'寻掩体':f&16?'避险':f&4?'施工':f&8?'接入':f&32?'救护':f&128?'让位':f&64?pose+'姿瞄准':v[4]>3?'移动':pose+'姿观察'
}
function membersPage(s,u){
 const members=new Map(),a=u.foot;
 for(let j=0;j<a.length;j+=7)members.set(a[j],a.slice(j,j+7));
 const state=[...members.values()].some(v=>v[6]&193)?'局部接敌':u.paceHold==='queue'?'等待前队':u.paceHold==='bypass'?'正在绕行':'';
 const task=s.tasks?.[u.i]?.duty||'';
 return line(post(u,s.rules),u.people+' / '+u.cap+' 人')+
  ((task||state)?hint([task,state].filter(Boolean).join(' · ')):'')+
  '<div class="team11">'+Array.from({length:u.cap},(_,i)=>{
   const v=members.get(i);
   return `<span class="${v?'':'off'}"><small>${String(i+1).padStart(2,'0')}　${jobs[duty(u,i,s.rules)]}</small><b>${v?v[5]+'%':'退场'}</b>${v?actionLabel(v):'—'}</span>`
  }).join('')+'</div>'
}
const eligible=(s,t,z)=>z&&!z.secured&&frontIds(s.battle.phase).includes(z.i)&&z.team!==t&&!(z.closed>s.time);
function infilPage(s,t,g,available){
 const b=s.battle,op=b.op;
 if(op){
  const z=s.zones[op.zone],u=s.u[op.id];
  return line(LETTERS[z.i]+'　'+z.name,'第 '+(b.phase+1)+' 区')+
   hint(post(u,s.rules)+' · '+op.state)+
   line('接入进度',op.progress.toFixed(1)+' / 8 秒')+meter(op.progress,8,'信标接入')+
   hint('暴露或信标被封锁会中断接入。成功后获得 20 物资，冷却 70 秒。')+
   row(`<button data-locate="${z.i}">定位信标</button><button class="deskDanger" data-abort="1">中止任务</button>`)
 }
 if(b.cool)return hint('接入设备冷却中，'+clock(b.cool)+'后可用。');
 const selected=available.filter(u=>g.selected.includes(u.i));
 const targets=frontIds(b.phase).map(i=>s.zones[i]);
 const chosen=selected.length?'已选 '+selected.length+' 个可用班':'先选在场步兵';
 const reason=!selected.length?'需选步兵':'';
 const targetCards=targets.map(z=>{
  const disabled=z.secured?'已稳固':z.team===t?'己方控制':z.closed>s.time?'封锁中':reason;
  return `<button data-infil="${z.i}" ${off(disabled)}><b>${LETTERS[z.i]}　${z.name}</b><small>${disabled||'派班接入　›'}</small></button>`
 }).join('');
 const recon=available.find(u=>spec(u.slot,s.rules)===1);
 return line(chosen,'可用 '+available.length+' 班')+
  row(`<button data-choose="1" ${off(!available.length?'暂无可用步兵':'')}>${recon?'选侦察班':'选可用步兵'}</button><button data-staff="1">查看编制</button>`)+
  line('选择信标派出一班','第 '+(b.phase+1)+' 区')+
  '<div class="deskTargets">'+targetCards+'</div>'+
  hint('步兵抵达后连续隐蔽接入 8 秒即可夺控信标。执行工程或阶段计划的班无法参加。')+
  `<button class="deskAction" data-map="1" ${off(reason||(!targets.some(z=>eligible(s,t,z))?'本区暂无可接入信标':''))}>在地图上选信标</button>`
}

// Keep live counters and unit updates from replacing a button under a held
// pointer or moving keyboard focus to the first control in a scrolling list.
function drawBody(body,html,reset){
 if(body.deskHTML===html&&!reset)return;
 const scroll=reset?0:body.scrollTop;
 const focus=body.getRootNode().activeElement;
 const key=!reset&&focus?.tagName==='BUTTON'&&body.contains(focus)?JSON.stringify(focus.dataset):'';
 body.innerHTML=html;body.deskHTML=html;
 if(key)Array.from(body.querySelectorAll('button')).find(b=>JSON.stringify(b.dataset)===key)?.focus({preventScroll:true});
 body.scrollTop=scroll
}
export function commandDesk(g,api){
 const nav=document.createElement('div'),frame=document.createElement('div'),box=document.createElement('aside');
 nav.id='r9nav';frame.id='deskBounds13';box.id='r9desk';box.hidden=true;
 box.setAttribute('role','dialog');box.setAttribute('aria-labelledby','deskHeading13');
 nav.innerHTML='<button id="r9staff"></button><button id="r9build"></button><button id="infil10" hidden>渗透</button>';
 $('plaMission').append(nav);frame.append(box);$('hud').append(frame);
 box.innerHTML=`<header title="拖动标题移动，双击复位"><b id="deskHeading13"></b><span class="deskGrip"></span>
  <button data-exit="1" title="关闭 · Esc" aria-label="关闭">×</button></header>
  <div class="deskMeta"></div><div class="deskPages" role="group" aria-label="切换页面"></div>
  <div class="deskBody"></div><div class="deskFoot" role="status"></div>
  <div class="deskConfirm" hidden><b></b><span></span><div class="deskRow"><button data-stay="1">保留</button>
  <button class="deskDanger" data-confirm="1">确认</button></div></div>`;
 const query=s=>box.querySelector(s),meta=query('.deskMeta'),tabs=query('.deskPages'),body=query('.deskBody'),note=query('.deskFoot'),ask=query('.deskConfirm');
 const disposeMove=movable(box,'header','ws11-desk');
 const controls=Object.entries(keys).map(([key,id])=>[key,$(id)]);
 let mode='',page='',company=0,sub=0,selected=-1,next=0,pending=null,arming=false,feedback='',until=0,lastAction='',lastTime=0;
 const ours=()=>g.s.u.filter(u=>u.t===g.team);
 const usable=()=>ours().filter(u=>ready(g.s,u));
 const selectedReady=()=>usable().some(u=>g.selected.includes(u.i));
 function message(label){
  feedback=label;until=performance.now()+2200;next=0
 }
 function expand(){
  for(const [name,button] of controls)button.setAttribute('aria-expanded',String(mode===name))
 }
 function cancelAsk(){
  pending=null;ask.hidden=true;body.inert=false;tabs.inert=false;note.hidden=false
 }
 function close(){
  if(mode==='infil'&&arming&&g.mode==='infil')g.mode='';
  arming=false;box.hidden=true;mode='';page='';until=0;cancelAsk();expand();
  body.replaceChildren();body.deskHTML='';next=0
 }
 function arm(){
  if(!g.s.battle||g.s.battle.op||g.s.battle.cool||!selectedReady())return false;
  if(!frontIds(g.s.battle.phase).some(i=>eligible(g.s,g.team,g.s.zones[i])))return false;
  if(g.mode!=='infil')api.infil();
  arming=g.mode==='infil';return arming
 }
 function show(m){
  if(mode===m)return close();
  close();
  const s=g.s,picked=s.u[g.selected[0]];
  if(g.lab||s.win>=0||!expanded(s.rules)||m==='build'&&!s.engineers||m==='infil'&&!s.battle)return;
  if(g.mode==='site'){g.mode='';g.ghost=null}
  if(g.mode==='infil'&&m!=='infil')g.mode='';
  mode=m;page=m==='build'?'free':'units';box.dataset.desk=m;box.hidden=false;
  query('#deskHeading13').innerHTML=icon(m)+names[m];
  company=picked?.army||0;sub=Math.min(3,Math.floor((picked?.slot||0)%52/12));selected=-1;
  if(m==='infil')arm();
  expand();update(true)
 }
 for(const [name,button] of controls){
  button.setAttribute('aria-controls','r9desk');button.onclick=()=>show(name)
 }
 function currentAction(kind,id){
  const s=g.s,t=g.team;
  if(kind==='infil'){
   const a=s.battle?.op;
   if(!a)return;
   return {key:'i'+a.id+'-'+a.zone,label:'中止 '+LETTERS[a.zone]+' 点渗透？',body:'当前接入进度将清零，执行班原地待命。',verb:'中止任务'}
  }
  const z=s.zones[id];
  const b=kind==='work'?z?.work:sitesOf(s,t).find(v=>v.id===id);
  if(!b||b.team!==t)return;
  const a=PROJECTS[b.kind],label=kind==='work'?'信标 '+LETTERS[id]:siteLabel(b);
  const refund=Math.min(Math.floor(a.cost/2),120-s.engineers.supply);
  return {key:[kind,id,b.kind,b.siteId,!!b.built].join('-'),label:(b.built?'拆除':'取消')+'「'+a.name+'」？',
   body:label+(b.built?' · 已完工，拆除不返还物资。':' · 返还 '+refund+' 物资，库存上限 120。'),verb:b.built?'确认拆除':'取消施工'}
 }
 function confirm(kind,id){
  const info=currentAction(kind,id);if(!info)return;
  pending={kind,id,key:info.key};
  ask.hidden=false;body.inert=true;tabs.inert=true;note.hidden=true;
  ink(ask.querySelector('b'),info.label);ink(ask.querySelector('span'),info.body);
  ink(query('[data-confirm]'),info.verb);
  query('[data-stay]').focus({preventScroll:true})
 }
 function validate(){
  if(!pending)return false;
  const info=currentAction(pending.kind,pending.id);
  if(info?.key===pending.key){ink(ask.querySelector('span'),info.body);return true}
  cancelAsk();message('状态已变化，未执行操作。');return false
 }
 function request(kind,payload){
  if(g.room&&!g.room.ready)return message('等待双方上线，再下达指令。');
  if(g.room&&g.planning&&g.room.prepared?.[g.team])return message('请先取消准备，再调整部署。');
  const tag=kind+JSON.stringify(payload),now=performance.now();
  if(tag===lastAction&&now-lastTime<600)return;
  lastAction=tag;lastTime=now;
  api.order(kind,payload);
  message(payload.kind==='remove'?'已请求撤销工程。':payload.kind==='resume'?'已请求派步兵接替。':'已请求在 '+LETTERS[payload.zone]+' 点修建'+PROJECTS[payload.kind].name+'。')
 }
 function selectPage(name){page=name;until=0;update(true)}
 box.onclick=e=>{
  const button=e.target.closest('button');if(!button||button.disabled||!box.contains(button))return;
  const a=button.dataset,s=g.s,t=g.team;
  if(a.exit)return close();
  if(pending){
   if(a.stay)cancelAsk();
   if(a.confirm&&e.detail<=1&&validate()){
    const {kind,id}=pending;cancelAsk();
    if(kind==='infil'){close();api.order('infil',{action:'cancel'});return}
    request(kind,{kind:'remove',zone:id})
   }
   return update(false,true)
  }
  if(a.page)return selectPage(a.page);
  if(a.clear){close();return api.clearWorks()}
  if(a.free){
   if(!blocker(s,t)&&s.engineers.supply>=PROJECTS[a.free].cost){close();return api.place(a.free)}
   return update(false,true)
  }
  if(a.works){
   const id=Number(a.id),b=sitesOf(s,t).find(v=>v.id===id);
   if(!b)return update(false,true);
   if(a.works==='remove')return confirm('build',id);
   if(b.state==='需接替'&&!blockerForRelief(s,t))request('build',{kind:'resume',zone:id})
  }
  if(a.job){
   const z=s.zones[Number(a.zone)];
   if(!z||z.team!==t)return update(false,true);
   selected=z.i;
   if(a.job==='remove')return confirm('work',z.i);
   if(!blocker(s,t,z)&&s.engineers.supply>=PROJECTS[a.job].cost)request('work',{zone:z.i,kind:a.job})
  }
  if(a.find!=null||a.locate!=null){
   const dest=a.find!=null?sitesOf(s,t).find(v=>v.id===+a.find):s.zones[+a.locate];
   if(dest){close();return api.wide(dest.x,dest.z,a.find!=null?27:51)}
  }
  if(a.company!=null){company=+a.company;sub=0}
  if(a.sub!=null)sub=+a.sub;
  if(a.point!=null)selected=+a.point;
  if(a.pick){
   const ids=a.pick.split(',').map(Number).filter(i=>s.u[i]?.t===t&&alive(s.u[i]));
   if(ids.length){close();return api.choose(ids,e.shiftKey)}
  }
  if(a.staff)return show('staff');
  if(a.choose){
   const list=usable(),u=list.find(v=>spec(v.slot,s.rules)===1)||list[0];
   if(u){api.choose([u.i]);arm()}
  }
  if(a.map&&arm()){arming=false;return close()}
  if(a.abort)return confirm('infil');
  if(a.infil!=null&&s.battle&&!s.battle.op&&!s.battle.cool&&selectedReady()&&eligible(s,t,s.zones[+a.infil])){
   close();return api.order('infil',{zone:+a.infil})
  }
  update(false,true)
 };
 box.onkeydown=e=>{
  if(e.key==='Escape'&&pending){e.preventDefault();e.stopPropagation();cancelAsk();return}
  if([' ','Enter','Tab'].includes(e.key))e.stopPropagation();
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const group=e.target.closest('.deskPages,.deskRow,.deskPoints');if(!group)return;
  const controls=[...group.querySelectorAll('button:not([disabled])')],i=controls.indexOf(e.target);
  if(i<0)return;
  e.preventDefault();e.stopPropagation();
  const dir=e.key==='ArrowLeft'?-1:1,n=controls.length;
  const current=controls[e.key==='Home'?0:e.key==='End'?n-1:(i+dir+n)%n];
  current.focus();if(current.dataset.page||current.dataset.company!=null||current.dataset.sub!=null||current.dataset.point!=null)current.click()
 };
 function update(reset=false,force=false){
  const s=g.s,r=s.rules,t=g.team,e=s.engineers,b=s.battle;
  nav.hidden=!expanded(r)||g.lab;
  if(nav.hidden||g.cinema||g.editing||s.win>=0){if(mode)close();return}
  const now=performance.now();if(!force&&!reset&&now<next)return;next=now+180;
  const us=ours(),sum=measure(us),sites=sitesOf(s,t);
  const op=b?.op;
  $('infil10').hidden=!b;
  if(b){
   ink($('infil10'),op?'接入 '+Math.floor(op.progress)+'/8':b.cool?'冷却 '+b.cool:'渗透');
   $('infil10').disabled=!op&&!!b.cool
  }
  ink($('r9staff'),'编制 '+sum.men+' 人');$('r9build').hidden=!e;
  if(e){
   const active=sites.find(p=>p.state==='需接替')||sites.find(p=>!p.built);
   const status=active?.state==='施工员就位中'?'就位中':active?.state;
   ink($('r9build'),'工事 '+(active?active.paused?(status||'准备中'):Math.floor(100*active.progress/buildTime(active.kind,r))+'%':e.supply));
   $('r9build').classList.toggle('hint',r.chapter===1&&!e.active&&s.zones.some(z=>safePoint(z,t,s.time)&&workCrew(s,t,z)))
  }
  if(!mode)return;
  if(mode==='build'&&!e||mode==='infil'&&!b||company>=r.armies)return close();
  if(mode==='infil'&&arming&&g.mode!=='infil'&&!op)return close();
  if(pending)validate();
  if(!force&&!reset&&box.matches(':active'))return;
  const picked=g.selected.length===1?s.u[g.selected[0]]:null,unit=picked?.t===t&&picked.foot?picked:null;
  const build=mode==='build',staff=mode==='staff',skill=!!b;
  const choices=build?[
   ['free','新建工事'],['manage','管理 · '+sites.length],...(!b?[['beacon','信标施工']]:[])
  ]:staff?[['units','按编制'],...(skill?[['role','按兵种']]:[]),...(unit?[['people','班内状态']]:[])]:[];
  if(choices.length&&!choices.some(([key])=>key===page)){page=choices[0][0];reset=true}
  tabs.hidden=choices.length<2;
  const tabHTML=choices.map(([key,label])=>`<button data-page="${key}" ${pressed(page===key)}>${label}</button>`).join('');
  drawBody(tabs,tabHTML,false);
  let summary,html,help;
  if(build){
   const stock=e.supply>=120?'库存已满':Math.max(0,Math.ceil(e.next-s.time))+' 秒后 +20';
   summary=`<b>物资 <strong>${e.supply}</strong> / 120</b><span>${stock}</span><b>工事 ${sites.length} / ${maxWorks(r)}</b>`;
   html=page==='manage'?sitePage(s,t):page==='beacon'?beaconPage(s,t,selected):buildPage(s,t,g);
   help=page==='manage'?'选择定位查看现场。需接替时可重新派班。':page==='beacon'?'争夺或封锁会暂停施工。':'左键放置　·　R 转向　·　右键或 Esc 取消'
  }else if(staff){
   summary=`<b>在场 <strong>${sum.men}</strong> / ${headcount(r)} 人</b><span>步兵 ${sum.foot}　车组 ${sum.crew}　车辆 ${sum.vehicles}</span>`;
   html=page==='people'?membersPage(s,unit):staffPage(s,us,g,company,sub,page);
   help=page==='people'?unitRole(unit,r)+'班 · 数字为队员当前体力':'点排或班选中　·　Shift 加选　·　F 跟随'
  }else{
   summary=`<b>${op?'任务进行中':'选择目标'}</b><span>隐蔽接入 8 秒　·　物资 +20</span>`;
   html=infilPage(s,t,g,usable());
   help=op?'任务进行期间，执行班将保持静默。':'可直接点地图信标　·　右键取消选点'
  }
  drawBody(meta,summary,false);drawBody(body,html,!!reset);
  ink(note,until>now?feedback:help);note.classList.toggle('pending',until>now)
 }
 function dispose(){close();disposeMove();nav.remove();frame.remove()}
 expand();return {dispose,update,close,isOpen:()=>!!mode}
}
