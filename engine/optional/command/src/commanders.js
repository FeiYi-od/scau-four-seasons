import {frontIds} from './breakthrough.js';
import {siegeConfig} from './siege.js';
import {expanded,measure,headcount,chapterRules} from './organization.js';
import './command9.css';
export const storyConfig=i=>({...rules(chapterRules(i)),team:0,doctrine:'balanced',entry:'story'});
function best(i){try{return Number(localStorage.getItem('wushan.r9.story.'+i))||0}catch{return 0}}
export function record(i,v){try{localStorage.setItem('wushan.r9.story.'+i,Math.max(best(i),v))}catch{}}
import {isCampus,pointsFor,frontFor,LETTERS,provinces} from './battlefield.js';
import {equipment,names,call} from './sim.js';
import {validDoctrine} from './tactics.js';
export {report} from './lobbyReview.js';
import {openLobby} from './lobby.js';
import {rules} from './rules.js';
import './commanders.css';
import {$} from './dom.js';
import {campaignConfig} from './campaign13.js';
import {stanceName,triggerText} from './operations.js';
import {planner,describe} from './phase.js';

const teams=['蓝方','红方'];
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
const text=(id,v)=>{const el=$(id);if(el.textContent!==v)el.textContent=v};
export function initial(){
 const q=new URLSearchParams(location.search);
 if(q.has('siege')&&!['front','host','qa','overview','brief','join'].some(k=>q.has(k)))return null;
 if(q.has('siege')){const cfg=siegeConfig(q.get('side')==='red'?1:0,q.get('pace')==='realism'?'realism':'quick');return {...cfg,...rules(cfg),entry:q.has('host')?'host':q.has('front')?'front':'siege'}}
 if(q.get('campaign')==='run')return campaignConfig();
 if(/^[123]$/.test(q.get('campaign')))return storyConfig(Number(q.get('campaign'))-1);
 const cfg={...rules({roster:q.get('roster')==='classic'?null:'battalion',field:q.get('field')==='lake'||q.has('lab')||q.has('breach')?'lake':'campus',mode:q.get('mode'),size:+q.get('size')||(q.get('field')==='lake'||q.has('lab')||q.has('breach')?12:48),difficulty:q.get('difficulty'),exercise:q.get('exercise')||'real'}),team:q.get('side')==='red'?1:0,doctrine:validDoctrine(q.get('doctrine')),exercise:q.get('exercise')||'real'};
 for(const key of ['tutorial','joint','front','strike','air','tour','demo','lab','breach','play','join','host','qa'])if(q.has(key)&&!q.has('menu'))return {...cfg,entry:key};
 return null
}
export function menu(current,canBack=false){return openLobby(current,canBack,best,storyConfig)}
export function headquarters(g,api){
 const {order,choose,pickGroup,pickArmy,action}=api;
 const h=document.createElement('aside');h.id='hq';$('hud').append(h);
 const buttons=pointsFor({field:'campus'}).map(([, ,name],i)=>'<button id="task'+i+'" title="派遣至'+name+'"><b>'+'ABCDEFGHI'[i]+'</b>'+name+'</button>').join('');
 const armies=Array.from({length:3},(_,i)=>'<section class="army"><button class="armyName" id="army'+i+'"><strong>第 '+(i+1)+' 合成营</strong><small></small></button><div class="wingGrid">'+Array.from({length:17},(_,j)=>j).map(j=>'<button class="sub" id="wing'+i+j+'"><b>'+(j+1)+'连</b><span></span><i></i></button>').join('')+'</div></section>').join('');
 h.innerHTML='<div class="hqTitle"><strong id="hqSide"></strong><button id="reservePick" title="选中全部预备队 · P">预备 0</button><button id="hqAll">全选 A</button></div><div id="hqStrength"></div><div id="orbat">'+armies+'</div>'+
 '<div class="hqTitle" id="subjectRow"><strong id="picked"></strong><button id="reposition" title="单选分队后，在部署区调整出发点">调整阵地 B</button></div>'+
 '<div class="tasks" id="stances">'+Object.entries(stanceName).map(([key,v])=>'<button id="stance-'+key+'">'+v+'</button>').join('')+'</div>'+
 '<div class="tasks" id="taskZones">'+buttons+'</div>'+
 '<details class="advFold"><summary>预备与分阶段作战计划</summary><div class="tasks" id="taskAdjust"><button id="trackZone">随焦点转移</button><button id="reserve" title="保持待命，按 P 选取预备队">留作预备</button><button id="revoke" title="清除当前任务与计划，原地待命">撤销任务</button></div>'+
 '<div class="tasks" id="phaseActions"><button id="makePlan" title="编排两阶段行动 · L">分阶段计划</button><button id="advancePlan">执行二阶段</button><button id="unplan" title="只取消后续计划，继续执行当前阶段">解除计划</button></div></details>'+
 '<div id="briefLine"></div><div id="dispatches"><strong id="summary"></strong><div id="recent"></div></div><button id="ordersGo"></button>';
 const scroll=document.createElement('div');scroll.className='hqScroll';
 for(const el of [...h.children])if(el.id!=='ordersGo')scroll.append(el);
 h.prepend(scroll);
 const editor=planner(g,api);
 $('hqAll').onclick=()=>action('all');
 $('reservePick').onclick=()=>action('pickReserve');
 for(let i=0;i<3;i++){
  $('army'+i).onclick=e=>pickArmy(i,e.shiftKey);
  for(let j=0;j<17;j++)$('wing'+i+j).onclick=e=>pickGroup(i*(g.s.rules.groupsPerWing||g.s.rules.brigades)+j,e.shiftKey);
  }
 for(let i=0;i<9;i++){
  $('task'+i).onclick=()=>order('assign',{kind:g.s.rules.mode==='eliminate'?'rally':'zone',zone:i});
 }
 const hints={assault:'沿任务路线前进，遇敌交战',scout:'发现敌方后停止、上报和拉开距离，保持静默',guard:'取消当前机动，就近寻找掩护警戒，保留后续阶段'};
 for(const k in hints){const b=$('stance-'+k);b.title=hints[k];b.onclick=()=>order('stance',{stance:k})}
 $('makePlan').onclick=editor.open;
 $('advancePlan').onclick=()=>order('advance');
 $('unplan').onclick=()=>order('unplan');
 $('reserve').onclick=()=>order('assign',{kind:'reserve'});$('trackZone').onclick=()=>order('assign',{kind:'focus'});
 $('revoke').onclick=()=>order('cancel');$('reposition').onclick=()=>action('deploy');$('ordersGo').onclick=()=>action('pause');
 function designation(s,u,goalOnly=false){
  if(u.out)return '退出';
  if(!goalOnly){
   if(u.dead)return u.heldBack?'梯队待命':'补员';
   if(u.routeFailed)return u.replanning?'重选路线':'受阻';if(u.pending)return '规划中';if(u.contact>=0)return '已发现';
   if(u.engage>=0)return '交战中';if(u.paceHold==='contact')return '局部接敌';if(u.paceHold==='queue')return '前队交战';if(u.paceHold==='bypass')return '另路通行';if(u.regroup)return '等候编队';
  }
  const task=s.tasks[u.i];
  if(task?.kind==='reserve')return task.guard?'固守':'预备';
  if(task?.duty)return LETTERS[task.zone]+' · '+task.duty;
   if(task?.until)return '增援 '+LETTERS[task.zone];
  if(task)return (u.stance==='scout'?'侦察 ':u.stance==='guard'?'固守 ':task.kind==='rally'?'集结 ':'驻控 ')+(task.kind==='focus'?'焦点':'ABCDEFGHI'[task.zone]);
  return u.path.length?'行军中':u.mode==='target'?'锁定中':u.stance==='scout'?'侦察':u.stance==='guard'?'固守':'待命'
 }
 let next=0;
 function draw(){
   const visible=g.air<0&&(g.big||g.commandView)&&!g.lab&&!g.cinema;
   h.hidden=!visible;
   if(!visible||performance.now()<next)return;
   next=performance.now()+100;editor.refresh();
   h.classList.toggle('red',g.team===1);h.classList.toggle('overlook',!g.big);
   const {s,team:t,selected}=g,r=s.rules,us=s.u.filter(u=>u.t===t),living=us.filter(u=>!u.dead),cars=living.filter(u=>u.k!==2).length;
   const layoutKey=r.field+(s.battle?'siege'+s.battle.phase+s.zones.map(z=>+!!z.secured).join(''):'');
   if(h.dataset.field!==layoutKey){
    h.dataset.field=layoutKey;$('phaseActions').hidden=!!s.battle;
    for(let i=0;i<9;i++){
     const z=s.zones[i],b=$('task'+i);b.hidden=!z||!!s.battle&&(!frontIds(s.battle.phase).includes(i)||z.secured);
     if(z){b.innerHTML='<b>'+LETTERS[i]+'</b>'+z.name;b.title='派遣至'+z.name}
    }
   }
   const current=us.filter(u=>selected.includes(u.i)&&!u.out);
   const waiting=current.filter(u=>u.dead&&!u.out&&!u.heldBack).length;
   const queued=current.filter(u=>u.dead&&!u.out&&u.heldBack).length;
   const intact=Math.round(100*living.length/Math.max(1,us.length));
   text('hqSide',teams[t]+'演习指挥部');text('hqStrength',expanded(r)?measure(living).men+' / '+headcount(r)+' 人 · '+cars+' 辆车':'齐装 '+intact+'% · '+cars+' 战车 · '+(living.length-cars)*4+' 步兵'+(r.stock?' · 补 '+s.stock[t]:' · 实兵'));
   for(let i=0;i<3;i++){
    const el=$('army'+i),family=us.filter(u=>u.army===i);
    el.parentElement.hidden=!family.length;if(!family.length)continue;
    const active=family.filter(u=>!u.dead);
    el.parentElement.classList.toggle('picked',family.some(u=>selected.includes(u.i)));
    const mark=el.querySelector('strong'),title='第 '+(i+1)+(r.pace==='realism'?' 加强营':expanded(r)?' 加强连':' 合成营');if(mark.textContent!==title)mark.textContent=title;
    el.disabled=family.every(u=>u.out);
    const remaining=family.filter(u=>!u.out),plans=remaining.map(u=>s.plans[u.i]?.phase||0).filter(Boolean);
    const planned=plans.length?(plans.length<remaining.length?'部分计划':new Set(plans).size>1?'分阶段':plans[0]===1?'阶段 Ⅰ':'阶段 Ⅱ'):active.some(u=>u.routeFailed&&!u.replanning)?active.filter(u=>u.routeFailed&&!u.replanning).length+'队受阻':active.some(u=>u.engage>=0)?'交战中':'';
    const label=el.querySelector('small'),caption=(planned||(s.battle?'协同':isCampus(r)?provinces[frontFor(r,i)]:''))+'   '+active.length+'/'+family.length;
    if(label.textContent!==caption)label.textContent=caption;
    for(let j=0;j<17;j++){
     const b=$('wing'+i+j),unit=family.filter(u=>u.group===i*(r.groupsPerWing||r.brigades)+j);
     const mark=b.querySelector('b'),title=expanded(r)?(j===(r.groupsPerWing||r.brigades)-1?'配属':r.pace==='realism'?(Math.floor(j/4)+1)+'连'+(j%4+1)+'排':(j+1)+'排'):(j+1)+'连';if(mark.textContent!==title)mark.textContent=title;
     b.hidden=j>=(r.groupsPerWing||r.brigades);if(b.hidden)continue;
     b.disabled=unit.every(u=>u.out);b.classList.toggle('selected',unit.some(u=>selected.includes(u.i)));
     const troops=unit.filter(u=>!u.out),tags=troops.map(u=>designation(s,u));
     const goals=new Set(troops.filter(u=>!u.dead).map(u=>designation(s,u,true)));
     const sub=b.querySelector('span'),tag=!tags.length?'退出':tags.includes('受阻')?tags.filter(v=>v==='受阻').length+'队受阻':tags.includes('交战中')?'交战中':tags.includes('已发现')?'已发现':tags.includes('重选路线')?'重选路线':tags.includes('梯队待命')&&tags.every(v=>v==='梯队待命'||v==='补员')?'梯队待命':tags.includes('规划中')?'规划中':!goals.size?s.battle?'待入场':'补员':goals.size===1?[...goals][0]:'分头行动';
     if(sub.textContent!==tag)sub.textContent=tag;
     b.classList.toggle('fighting',tag.endsWith('受阻')||['交战中','已发现'].includes(tag));
     b.title=unit.map(u=>call(u)+' · '+names[u.k]+' · '+designation(s,u)).join('\n');
     b.style.setProperty('--strength',Math.round(unit.reduce((v,u)=>v+u.hp/equipment[u.k].hp,0)/unit.length*100)+'%');
    }
   }
   text('picked','已选 '+current.length+' 队'+(queued?' · 待命 '+queued:'')+(waiting?(s.battle?' · 待入场 ':' · 待补 ')+waiting:''));$('trackZone').hidden=r.mode!=='rotate';$('reposition').hidden=!g.planning;
   $('subjectRow').classList.toggle('touchDeploy',g.planning&&current.length===1);
   text('reposition',innerWidth<=740?g.mode==='deploy'?'取消布阵':'调整出发点':'布阵 B');
   $('reposition').classList.toggle('selected',g.mode==='deploy');
   for(const k in hints){const b=$('stance-'+k),on=current.length>0&&current.every(u=>u.stance===k);
    b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on))}
   const plans=current.map(u=>s.plans[u.i]).filter(Boolean);
   const manual=plans.some(p=>p.phase===1&&p.trigger.kind==='manual');
   $('advancePlan').hidden=!manual;$('advancePlan').disabled=g.planning||s.time<=0;
   $('unplan').hidden=!plans.length;$('makePlan').disabled=!current.length;
   text('makePlan',plans.length?'调整计划':'分阶段计划　L');
   const p=plans[0],planText=p&&(plans.length!==current.length?plans.length+'/'+current.length+' 队有计划':plans.every(q=>q.id===p.id&&q.phase===p.phase)?p.phase===1?triggerText(p.trigger)+' → '+describe(p.second):'阶段 Ⅱ　'+describe(p.second):plans.length+' 队正在执行不同计划');
   const reserve=us.filter(u=>!u.out&&s.tasks[u.i]?.kind==='reserve'&&!s.tasks[u.i].guard).length;
   const stuck=current.filter(u=>!u.dead&&u.routeFailed&&!u.replanning).length;
   const rerouting=current.filter(u=>!u.dead&&u.replanning).length;
   const label=g.room?.prepared[t]&&g.planning?'部署已确认，等待对方。':g.mode==='deploy'?'点己方虚线区内空闲路面。':g.room?.phase==='paused'?'等待对方恢复连接':stuck?stuck+' 队遇阻，可切换纵队或更改路线。':rerouting?rerouting+' 队正在另选路线。':planText||(r.mode==='eliminate'?'点地标集结，或右键机动。':current.every(u=>u.stance==='scout')?'发现目标后停止并上报，不主动开火。':s.battle?'点当前目标派遣所选部队。U 全军协同。':g.planning?'点据点分派任务，或编排两阶段计划。':'选中连或排，随时调整任务。');
   text('briefLine',label);$('briefLine').classList.toggle('important',!!planText||!!stuck);
   text('reservePick','预备 '+reserve);$('reservePick').disabled=!reserve;
   const busy=us.filter(u=>!u.out&&(s.tasks[u.i]||u.path.length||u.pending)).length;
   const alerts=living.filter(u=>u.engage>=0).length;
   const n=us.filter(u=>!u.out&&u.dead).length;
   text('summary',g.planning?'部署进度　'+busy+' / '+r.size+' 队已受命':'战况　交战 '+alerts+'　预备 '+reserve+(s.battle?'　待入场 ':'　待补 ')+n);
   const log=g.planning?['待命 '+(r.size-busy)+' 队　·　预备 '+reserve+' 队','按 J 切排，1–4 选单支分队。']:s.events.slice(0,3).map(ev=>fmt(ev.at)+'　'+ev.text);
   text('recent',log.join('\n')||'暂无战况通报');$('ordersGo').hidden=!!g.room&&!g.planning;
   text('ordersGo',g.room?g.room.prepared?.[t]?'取消准备':'确认部署 · 准备':g.starting?'规划行军路线…':g.planning?'开始军演　Space':g.paused?'继续推演　Space':'暂停下令　Space')
 }
 draw.editor=editor;
 return draw
}

