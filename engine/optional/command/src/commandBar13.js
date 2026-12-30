import {$,roomsEnabled} from './dom.js';
import {frontChoices} from './frontChoices13.js';
import {frontIds,stepName} from './breakthrough.js';
import {hasLines} from './fronts.js';
import {isCampus} from './battlefield.js';
import {expanded,measure,chapters,role,post} from './organization.js';
import {equipment} from './sim.js';
import {canDrop} from './airSupport.js';
import {directorButton} from './director.js';
import './commandBar13.css';

// Orders are independent of camera state. All buttons dispatch through the same
// validated actions and order channel used by keyboard and multiplayer clients.
const paths={
 layers:'M12 3 2 8l10 5 10-5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
 menu:'M4 6h16M4 12h16M4 18h16',
 map:'m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14m6-12v14',
 cube:'m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10',
 focus:'M3 9V4h5m8 0h5v5m0 6v5h-5M8 20H3v-5M9 8l6 4-6 4Z',
 move:'M4 12h15m-6-6 6 6-6 6',
 push:'m4 6 6 6-6 6m9-12 6 6-6 6',
 hold:'M12 3 4 6v6q0 6 8 10 8-4 8-10V6ZM9 12l2 2 4-5',
 more:'M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM19 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z',
 follow:'M2 12q10-15 20 0-10 15-20 0ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 flag:'M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0',
 strike:'M11 4q1-4 2 0l1 5 8 5v2l-8-2v4l2 2v1l-4-1-4 1v-1l2-2v-4l-8 2v-2l8-5Z',
 works:'M3 20h18M3 15h18M3 10h18V5H3v15M21 10v10M11 5v5m-3 0v5m8-5v5m-4 0v5',
 clear:'M12 5a7 7 0 1 1-7 7m0-5V3M3 6h4m5-4v5m0 10v5M2 12h5m10 0h5m-10-10v.2',
 fire:'m13 2-9 12h7l-1 8 10-13h-8Z',
 help:'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20ZM9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.2',
 report:'M5 5h14v16H5ZM9 3h6v4H9Zm0 9h6m-6 4h4',
 units:'M4 5h16v14H4Zm0 0 16 14M20 5 4 19',
 log:'M3 6h18M3 12h12M3 18h16',
 back:'m14 5-7 7 7 7',
 chart:'M4 20V8m6 12V4m6 16v-7m5 7H2',
 clock:'M12 3a9 9 0 1 0 9 9M12 7v6l4 1m1-11h5v5M21 4l-5 5',
 close:'M6 6l12 12M18 6 6 18'
};
function glyph(k){
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
}
function button(id,name,icon,key='',tip=''){
 return '<button id="'+id+'" type="button"'+(tip?' title="'+tip+'"':'')+(key?' aria-keyshortcuts="'+key+'"':'')+'>'+
 (icon?glyph(icon):'')+'<span>'+name+'</span>'+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
}
const label=(id,s)=>{const el=$(id);if(el.textContent!==s)el.textContent=s};
const state=(id,on)=>{const el=$(id);if(el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on))};
const visible=(id,on)=>{const el=$(id);if(el.hidden===!!on)el.hidden=!on};
const nameOf=(r,i)=>'第'+(i+1)+(r.pace==='realism'?'营':expanded(r)?'连':'营');
const tagZone=i=>'ABCDEFGHI'[i];
function order(id,name,key,tip){
 return button(id,name,'',key,tip)
}
export function commandBar(g,api,flags,mission,feed){
 const hud=$('hud'),top=hud.querySelector(':scope > header'),time=$('timebar'),nav=$('hoiNav');
 const front=document.createElement('div');front.id='opBar13';
 front.innerHTML='<button id="atlas12" title="查看完整推进路线 · O"><b></b><small></small></button><div id="opGoals13"></div>'+
 '<div id="opScore13"><b></b><small></small></div>';
 top.insertBefore(front,time);
 $('opGoals13').append(flags);
 nav.insertAdjacentHTML('afterbegin',button('hoiViewMap','地图','map','','作战地图 · M')+button('hoiView3D','实景','cube','','三维实景 · M')+
 button('fieldShot13','前线','focus','J','跟看前线队员 · 再按 J 切换，不改指令'));
 $('system13').innerHTML=glyph('menu')+'<span>菜单</span>';$('system13').setAttribute('aria-label','系统菜单 F8');
 time.insertAdjacentHTML('beforeend',button('mission13','任务','report','','任务详情、编制和工事')+button('ordersOpen13','帮助','help','','操作指南 · F1'));
 $('ordersOpen13').setAttribute('aria-keyshortcuts','F1');$('ordersOpen13').setAttribute('aria-label','操作指南');
 const deck=document.createElement('div');deck.id='hoiDeck';
 const groups=[0,1,2].map(i=>'<button id="hoiArmy'+i+'" class="army13" type="button"><span>'+glyph('units')+'<b></b><kbd>'+'ZXC'[i]+'</kbd></span><small></small></button>').join('');
 deck.innerHTML=
 '<section class="group13" aria-label="选择部队"><div class="row13">'+directorButton+button('pickAll13','全选','','A','选中全军，含本场未进场的梯队')+'</div><div class="row13 battalions13">'+groups+'</div></section>'+
 '<section class="unit13" aria-label="下达命令"><div class="row13"><strong id="selectName13"></strong><small id="selectMeta13"></small>'+
 button('cam13','跟随','follow','F','跟随选中的在场分队')+'</div>'+
 '<div class="row13 issue13">'+['leftJob','rightJob'].map(id=>'<button class="job13" id="'+id+'" type="button"><b></b><span></span></button>').join('')+
 button('routes13','战线','flag','','查看三线、增援和保障')+button('move13','机动','move','Q','指定地面位置 · 可用右键直接机动')+button('push13','推进','push','E','指定推进终点，沿途遇敌交战')+button('hold13','驻守','hold','H','停止推进，原地驻守')+button('extra13','更多','more','','姿态、队形、渗透和其他命令')+'</div>'+
 '<div class="row13 air13" hidden>'+button('ground13','返回地面','back')+button('airPatrol13','巡查','map')+button('airFire13','选目标','clear','B')+button('airReturn13','返航','','R')+button('airQuiet13','侦察','','Y')+'</div>'+
 '<div id="unitPop13" class="pop13" hidden><h3>所选部队 <small>命令只影响已选分队</small></h3>'+
 '<div>'+order('target13','指定目标','T','仅能选择当前可见的敌方标志')+order('return13','回撤','R')+order('form13','队形','D')+
 order('auth13','交还调度','','给所选部队按当前战况重新分派任务')+order('infil13','渗透信标')+order('deploy13','布阵','B')+
 order('plan13','阶段计划','L')+order('safe13','禁止射击')+order('unplan13','解除计划')+'</div>'+
 '<h3>行动姿态</h3><div>'+order('assault13','强攻')+order('scout13','侦察')+order('guard13','固守')+'</div>'+
 '<h3>全军</h3><div>'+order('hoiExecAll','全军分线','U','将重新分配所有分队的任务')+order('pickReserve13','选预备队','P')+order('staff13','编制表')+'</div></div></section>'+
 '<section class="resources13" aria-label="战场支援"><div class="row13"><strong>支援</strong><small id="hoiAirStat"></small></div><div class="row13 tools13">'+
 button('hoiStrike','轰炸','strike','','点选轰炸落点，无需先选飞机')+
 '<button id="quickWorks" title="选择工事，再点可用地面">'+glyph('works')+'<span>工事</span></button>'+
 button('breach13','破障','clear','G','指派可用车辆清除路障或破坏外墙')+button('power13','火力','fire','','炮火、烟幕、直升机和防空')+
 '</div><div id="powerPop13" class="pop13" hidden><h3>远程支援 <small>选择项目后指定位置</small></h3><div>'+
 order('hoiArtHE','炮火急袭','','炮火急袭 · 左键选落点')+order('hoiArtSmoke','远程烟幕')+order('hoiHeli','直升机')+
 '</div><h3>选中分队</h3><div>'+order('hoiSmoke','施放烟幕','W')+order('hoiAA','专职防空','Y')+order('coverage13','防空范围','I')+'</div>'+
 '<h3>航空编队 <small>选机查看状态</small></h3><div>'+order('flightOne13','直升机 1','5')+order('flightTwo13','直升机 2','6')+order('flightJet13','F-16C','7')+'</div></div></section>';
 hud.append(deck);
 const log=document.createElement('div');log.id='log13';
 log.innerHTML=button('logOpen13','战报','log','N','打开战报')+button('replay13','回看','clock','F7','回看最近 16 秒')+'<small id="front13Hint" hidden></small><div id="ticker13"></div>';
 hud.append(log);$('ticker13').append(feed);
 const refreshLines=frontChoices(deck,g,api);
 const popups=[['extra13','unitPop13'],['power13','powerPop13'],['routes13','linesPop13']];
 let popup='',wasActive=false,firstView=true;
 const tips={
  hoiViewMap:'M 切到地图，滚轮缩放，双击地面进实景',hoiView3D:'M 切到实景，右键转动，中键平移',
  fieldShot13:'J 跟看交战中的队员，再按换人，选队不变',
  mission13:'查看任务进度，可拖动、收起或关闭',
  pause:'空格开战或暂停，暂停时也能下令',ordersOpen13:'F1 看操作，可直接选择命令',
  directorToggle:'选连、排或班，再查看每名队员的状态',
  pickAll13:'A 选择全军，含尚未进场的梯队',
  move13:'Q 左键选终点，或直接右键地面机动',push13:'E 选择推进终点，多队可拖出一条线',
  hold13:'H 停止移动，原地驻守',extra13:'调整姿态、布阵和全军指令',
  hoiStrike:'先点轰炸，再点落点，右键取消选点',
  quickWorks:'选工事，R 转向，左键落位，步兵到场开工',
  breach13:'G 选路障，或在实景点外墙',
  power13:'呼叫火力、施放烟幕、管理航空编队',
  frontFlag130:'只定位，不派兵。用底栏命令派队',
  frontFlag131:'只定位，不派兵。用底栏命令派队'
 };
 let hovered=null,focused=null;
 const watched=el=>el?.closest?.('#hud > header button,#hoiDeck .row13 button')||null;
 function help(e){
  const over=e.type==='pointerover'||e.type==='focusin';
  const el=watched(over?e.target:e.relatedTarget);
  if(e.type.startsWith('focus'))focused=el;else hovered=el
 }
 const modes=['pointerover','pointerout','focusin','focusout'];
 for(const kind of modes)hud.addEventListener(kind,help);
 function lookup(){
  const btn=hovered||(g.keyboardUI&&focused);
  if(!btn||btn.disabled||btn.hidden||g.mode||popup||!$('modal').hidden)return '';
  if(btn.id.startsWith('hoiArmy'))return '选择这支部队，按住 Shift 加选，再右键下令';
  if(btn.id==='auto')return g.auto?'关闭自动协同，保留已下达的命令':g.s.battle?'开启自动协同，保留你手动接管的分队':'开启自动指挥，手动下令时接管';
  return tips[btn.id]||btn.title||''
 }
 function closePop(restore=false){
  if(!popup)return false;
  const key=popup;popup='';
  for(const [btn,id] of popups)if(id===key){
   $(id).hidden=true;$(btn).setAttribute('aria-expanded','false');
   if(restore)$(btn).focus({preventScroll:true})
  }
  return true
 }
 function hideOutside(e){
  if(!popup||$(popup).contains(e.target)||e.target.closest?.('#extra13,#power13,#routes13'))return;
  closePop();
  // Consume an outside click in the world. It dismisses the menu only.
  if(e.target.matches?.('#view,#radar')){
   e.stopPropagation();e.preventDefault()
  }
 }
 const host=hud.getRootNode();
 host.addEventListener('pointerdown',hideOutside,true);
 for(const [btn,id] of popups){
  const el=$(btn);el.setAttribute('aria-expanded','false');el.setAttribute('aria-controls',id);
  el.onclick=()=>{
   const opening=popup!==id;closePop();
   if(opening){popup=id;$(id).hidden=false;el.setAttribute('aria-expanded','true')}
  };
  $(id).addEventListener('click',e=>{if(e.target.closest('button'))closePop()})
 }
 const action=id=>()=>api.action(id);
 for(const [buttonId,fn] of Object.entries({
  fieldShot13:'fieldShot',atlas12:'fullMap',pickAll13:'all',cam13:'follow',move13:'move',push13:'push',hold13:'hold',target13:'target',
  return13:'return',form13:'formation',deploy13:'deploy',plan13:'plan',safe13:'safe',hoiExecAll:'front',pickReserve13:'pickReserve',
  breach13:'breach',hoiSmoke:'smoke',hoiAA:'defense',coverage13:'coverage',ground13:'ground',airPatrol13:'patrol13',
  airFire13:'airDrop',airReturn13:'airHome',airQuiet13:'silent',logOpen13:'journal',replay13:'echo13',ordersOpen13:'help'
 }))$(buttonId).onclick=action(fn);
 for(const [j,id] of ['flightOne13','flightTwo13','flightJet13'].entries())$(id).onclick=()=>api.airPick(j,true);
 $('mission13').onclick=()=>$(mission.hidden?'open11':'exit11').click();
 $('infil13').onclick=()=>$('infil10')?.click();
 $('staff13').onclick=()=>$('r9staff')?.click();
 for(const key of ['assault','scout','guard'])$(key+'13').onclick=()=>api.order('stance',{stance:key});
 $('auth13').onclick=()=>api.order('front',{front:-1});
 $('unplan13').onclick=()=>api.order('unplan');
 $('hoiViewMap').onclick=()=>{if(!g.big)api.action('map')};
 $('hoiView3D').onclick=()=>{if(g.big)api.action('map')};
 for(let i=0;i<3;i++){
  $('hoiArmy'+i).onclick=e=>api.pickArmy(i,e.shiftKey);
 }
 for(const [j,id] of ['leftJob','rightJob'].entries()){
  $(id).onclick=()=>{
   const b=g.s.battle,idx=b&&frontIds(b.phase)[j];
   if(!b||idx==null||g.s.zones[idx]?.secured)return;
   if($(id).dataset.zone!==String(idx))return api.toast('战区已更新，请确认新目标');
   api.order('front',{front:j})
  }
 }
 function view(on){
  if(wasActive===on)return;
  wasActive=on;
  if(!on)closePop();
  if(!on)hovered=focused=null;
  if(on&&firstView){firstView=false;$('exit11').click()}
 }
 function update(s){
  const t=g.team,r=s.rules,b=s.battle,campus=isCampus(r),modern=expanded(r),lines=hasLines(r),air=g.air>=0&&!g.quickStrike,chapter=chapters[r.chapter];
  const mine=s.u.filter(u=>u.t===t&&!u.out),keys=new Set(g.selected),picked=mine.filter(u=>keys.has(u.i));
  const live=picked.filter(u=>!u.dead),ready=live.length>0,squad=live.some(u=>u.k===2),single=picked.length===1,first=picked[0];
  const ledger=b?.ledger,all=mine.length===picked.length&&!!mine.length;
  const wc=measure(live),teamName=t?'红方':'蓝方',staff=ledger?.field??measure(mine).men;
  const goal=chapter?.name||(b?stepName[b.phase]:r.mode==='eliminate'?'歼灭战':r.mode==='rotate'?'轮换争夺':campus?'全图占点':'积分争夺');
  const setTitle=(el,txt)=>{if(el.title!==txt)el.title=txt};
  const put=(el,txt)=>{if(el.textContent!==txt)el.textContent=txt};
  const mark=(id,k,txt)=>put($(id).querySelector(k),txt);
  const activeTeam=t===0?'blue':'red';
  if(hud.dataset.seat!==activeTeam)hud.dataset.seat=activeTeam;
  hud.classList.toggle('live13',!!g.room);
  hud.classList.toggle('real13',r.pace==='realism');
  hud.classList.toggle('siege13',!!b);
  hud.classList.toggle('selecting13',!!g.mode);
  hud.classList.toggle('aimAir13',air);
  top.classList.toggle('quiet13',!!g.paused);
  const brief=$('atlas12');
  mark('atlas12','b',b?(b.phase+1)+' / 5　'+goal:goal);
  mark('atlas12','small',b?(t?'红方防守':'蓝方进攻')+(g.wholeMap?' · 前线 O':' · 全校 O'):teamName+' · 任务详情');
  brief.onclick=b?action('fullMap'):$('mission13').onclick;
  setTitle(brief,b?(g.wholeMap?'返回当前前线':'全校实时指挥')+' · O　作战详图 · Shift + O':'查看当前任务');
  if(b){
   mark('opScore13','b','蓝方票数');
   mark('opScore13','small',String(b.tickets??'—'));
   $('opScore13').classList.toggle('urgent13',b.tickets<=b.capacity*.25);
   setTitle($('opScore13'),$('plaPhase').title)
  }else{
   const control=r.exercise==='real'||!!chapter;
   const score=control?[0,1].map(k=>s.zones.filter(z=>z.team===k).length):r.mode==='eliminate'?s.kills:s.score;
   mark('opScore13','b','蓝 '+Math.floor(score[0]||0)+(control?' 点':''));
   mark('opScore13','small','红 '+Math.floor(score[1]||0)+(control?' 点':''));
   setTitle($('opScore13'),$('mGoal').textContent)
  }
  state('mission13',!mission.hidden);
  state('hoiViewMap',!!g.big);state('hoiView3D',!g.big);
  state('auto',g.auto);$('auto').setAttribute('aria-label',g.auto?'已开启自动协同，点击关闭':'自动协同未开启，点击开启');state('pickAll13',all&&!air);
  visible('replay13',!g.room&&!g.planning);
  const touch=innerWidth<600||window.matchMedia?.('(pointer:coarse)')?.matches;
  const touchHint=touch&&(g.planning?(g.auto?'点开战 · 可单独改派':!first?'点选部队 · 双指缩放':'点机动再点地图 · 开战'):g.paused?'已暂停 · 点继续':g.wholeMap&&b?'金圈可争夺 · 点前线返回':'');
  const hint=lookup()||touchHint||(g.planning?(g.auto?'协同已开 · 空格开战，可单独改派':!first?'左键选择部队 · Shift 加选或框选':g.room?'右键下令 · 部署后点确认':'右键下令 · 空格开战 · ? 操作指南')
   :g.paused?'已暂停 · 可下令，空格继续':g.wholeMap&&b?'金圈可争夺 · 灰标待开放 · O 返回前线':'');
  visible('front13Hint',!!hint);if(hint)label('front13Hint',hint);
  const whole=new Set();
  for(let i=0;i<3;i++){
   const group=mine.filter(u=>u.army===i),card=$('hoiArmy'+i);
   card.hidden=i>=r.armies;
   if(card.hidden)continue;
   const active=group.filter(u=>!u.dead),here=measure(active),n=group.filter(u=>keys.has(u.i)).length;
   const full=!!group.length&&n===group.length;
   if(full)whole.add(i);
   const hot=active.some(u=>u.engage>=0),wait=group.length-active.length;
   const status=!active.length?wait?'待进':'退场':hot?'交战':active.some(u=>u.occupying)?'占点':
    active.some(u=>u.pending||u.path?.length||u.v>.1)?'机动':active.some(u=>u.jobSite)?'施工':'待命';
   card.disabled=!group.length;
   state(card.id,full&&!air);
   card.classList.toggle('part13',!!n&&!full&&!air);
   card.classList.toggle('hot13',hot);
   mark(card.id,'b',nameOf(r,i));mark(card.id,'small',active.length?status+' · '+(modern?here.men+'人':active.length+'队'):status);
   setTitle(card,nameOf(r,i)+' · 在场 '+active.length+' 队，待进 '+wait+' 队，已选 '+n+' 队。Shift 加选，镜头保持原位')
  }
  const caption=air?($('airTitle').textContent||['直升机 1','直升机 2','F-16C'][g.air]):!first?'请先选择部队':all?'全军':single?(modern?role(first.slot,r):equipment[first.k].name):
   whole.size===1&&picked.every(u=>whole.has(u.army))?nameOf(r,first.army):'选中 '+picked.length+' 队';
  label('selectName13',caption);
  const unitData=!ready?'':(modern?wc.men+' 人'+(wc.vehicles?'　'+wc.vehicles+' 车':''):live.length+' 队在场');
  const assignments=new Set(picked.map(u=>s.tasks[u.i]?.zone).filter(Number.isInteger));
  const dispatch=assignments.size&&assignments.size<=2?' → '+[...assignments].sort().map(tagZone).join(' / '):
   ready&&live.every(u=>u.manualOrder&&u.mode==='hold')?' · 驻守':'';
  const note=air?$('airStats').textContent:!first?'点营卡或地图上的己方标记':(unitData+(picked.length>live.length?(ready?'　':'')+'待进 '+(picked.length-live.length)+' 队':''));
  label('selectMeta13',note+(air?'':dispatch));
  setTitle($('selectName13'),first&&single&&modern?post(first,r):caption);
  setTitle($('selectMeta13'),note+(air?'':dispatch)+' · '+teamName+'在场 '+staff+' 人');
  for(const el of deck.querySelectorAll('.issue13'))el.hidden=air;
  deck.querySelector('.air13').hidden=!air;
  visible('routes13',lines&&!b);
  if((air&&popup==='unitPop13')||(popup==='linesPop13'&&(!lines||b||air)))closePop();
  if(popup==='linesPop13')refreshLines(s,picked);
  for(const k of ['leftJob','rightJob']){
   const z=b&&s.zones[frontIds(b.phase)[k==='leftJob'?0:1]],el=$(k);
   visible(k,!!z);if(!z)continue;
   const action=z.secured?'稳固':z.team===t?'驻防':'夺取';
   el.disabled=!!z.secured||!picked.length;
   mark(k,'b',tagZone(z.i));mark(k,'span',action);el.dataset.zone=String(z.i);
   setTitle(el,z.secured?'本区目标已完成':'派选中部队'+action+' '+tagZone(z.i)+' · '+z.name+'，含后续梯队')
  }
  visible('airQuiet13',air&&g.air!==2);
  if(air){
   const a=s.air?.[g.air],off=!a||a.hp<=0||a.evac;
   mark('airQuiet13','span',a?.quiet?'自动对地':'只侦察');
   mark('airFire13','span',g.air===2?'轰炸':'对地');
   state('airFire13',['hunt','drop'].includes(g.mode));
   state('airPatrol13',g.mode==='patrol');
   for(const id of ['airFire13','airPatrol13','airQuiet13','airReturn13'])$(id).disabled=off
  }
  visible('cam13',ready||air);
  for(const id of ['move13','push13','hold13','target13','return13','safe13'])$(id).disabled=!ready;
  visible('auth13',!!b);$('auth13').disabled=!picked.length;
  visible('hoiExecAll',lines);
  visible('infil13',!!b&&squad);
  visible('staff13',modern);
  visible('deploy13',g.planning&&single&&ready);visible('plan13',!b);
  visible('unplan13',!b&&picked.some(u=>s.plans[u.i]));
  for(const k of ['scout','assault','guard']){
   $(k+'13').disabled=!picked.length;
   state(k+'13',!!picked.length&&picked.every(u=>u.stance===k))
  }
  mark('form13','span',({line:'横列',column:'纵列',auto:'自动队形'})[g.formation]||'自动队形');
  mark('safe13','span',ready&&live.every(u=>u.safe)?'允许射击':'禁止射击');
  visible('hoiStrike',campus);visible('quickWorks',!!s.engineers);
  visible('power13',campus);
  visible('pickReserve13',!b);
  visible('powerPop13',campus&&popup==='powerPop13');
  const airframes=s.air||[],jet=airframes[2],jetReady=!!jet&&canDrop(jet,s.time)&&!jet.evac,
   heli=airframes.some(a=>a.k<2&&a.hp>0&&!a.evac&&a.ammo);
  const wg=s.wg,he=wg?.heCd||0,sm=wg?.smokeCd||0;
  mark('hoiArtHE','span',he>0?'炮火 '+Math.ceil(he)+'s':'炮火急袭');
  mark('hoiArtSmoke','span',sm>0?'烟幕 '+Math.ceil(sm)+'s':'远程烟幕');
  mark('hoiHeli','span',heli?'直升机':'整备中');
  $('hoiArtHE').disabled=he>0;$('hoiArtSmoke').disabled=sm>0;$('hoiHeli').disabled=!heli;
  $('hoiSmoke').disabled=!ready;
  const cars=live.filter(u=>u.k===3),aa=cars.length>0&&cars.every(u=>u.aa);
  $('hoiAA').disabled=!cars.length;
  mark('hoiAA','span',aa?'恢复对地':'专职防空');
  setTitle($('hoiAA'),cars.length?'切换选中支援车的防空状态':'请先选择在场支援车');
  state('hoiAA',aa);state('coverage13',!!g.coverage);
  mark('hoiStrike','span','轰炸');$('hoiStrike').classList.toggle('cd13',!jetReady);
  const jetText=jetReady?'':jet?.mode==='run'?'飞行中':jet?.available>s.time?'整备 '+Math.ceil(jet.available-s.time)+'s':'整备中';
  setTitle($('hoiStrike'),jetReady?'点击后指定任意可用落点，无需先选据点':'轰炸机'+jetText);
  label('hoiAirStat',[s.engineers&&'物资 '+s.engineers.supply,campus&&jetText].filter(Boolean).join(' · '));
  for(const [id,mode] of [['hoiStrike','drop'],['quickWorks','site'],['breach13','breach'],['move13','move'],['push13','push'],['target13','target'],['infil13','infil'],['deploy13','deploy'],['hoiArtHE','art_he'],['hoiArtSmoke','art_smoke'],['hoiHeli','hunt']])state(id,g.mode===mode);
  state('power13',['art_he','art_smoke','hunt'].includes(g.mode));
  if(roomsEnabled()&&g.room)setTitle($('room'),'房间 '+g.room.code)
 }
 function keydown(k){
  if(k==='escape'){
   if(closePop(true))return true;
   if(!mission.hidden&&!g.mode&&!g.cinema){$('exit11').click();return true}
  }
  if(k!=='tab'&&k!=='shift')closePop();
  return false
 }
 return {deck,view,update,keydown,closePop,reset(){closePop();$('exit11').click()},
  dispose(){for(const kind of modes)hud.removeEventListener(kind,help);host.removeEventListener('pointerdown',hideOutside,true)}}
}
