import {movable} from './floating.js';
import {flagState} from './frontStatus13.js';
import {frontIds} from './breakthrough.js';
import {LETTERS,isCampus} from './battlefield.js';
import {gridCoord} from './wargame.js';
import {assignment,decision,health,jobInfo,livePoint,makeETA,manJob,metres,number,objectiveInfo,own,roster,routeLength,seconds,sign,unitName,wave,wing} from './directorData.js';
import './director.css';

const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const pressed=(el,on)=>{if(el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on))};
const tone=(el,key)=>{if(el.dataset.tone!==key)el.dataset.tone=key};
const meter=(el,value)=>{
 const pct=Math.min(100,Math.max(0,Math.floor(100*value)));
 if(el.style.width!==pct+'%'){el.style.width=pct+'%';el.parentElement.setAttribute('aria-valuenow',String(pct))}
};
const label=(el,value)=>{if(el.title!==value)el.title=value};
const count=u=>u.people==null?'战力 '+health(u)+'%':u.people+'/'+u.cap+' 人';
const profile=(r,u)=>unitName(u,r);
const hot=u=>u.engage>=0||u.contact>=0||u.paceHold==='contact';
const delayed=u=>u.routeFailed||u.paceHold==='queue'||u.wait>.35&&u.path?.length;
const tabs={field:'在场',hot:'接敌',delay:'受阻',waiting:'待进',out:'退场'};
const perPage=12;
const icon={
 pin:'M3 12H7M17 12H21M12 3V7M12 17V21M19 12A7 7 0 1 1 5 12A7 7 0 1 1 19 12ZM12 11.5V12.5',
 back:'M15 5 8 12 15 19',next:'M9 5 16 12 9 19',close:'M6 6 18 18M6 18 18 6',
 fold:'M5 12H19',expand:'M5 12H19M12 5V19',
 down:'M5 9 12 16 19 9',
 view:'M2 6H15V18H2ZM15 10 22 6V18L15 14',
 drag:'M8 4H10M14 4H16M8 9H10M14 9H16M8 14H10M14 14H16M8 19H10M14 19H16',
 squad:'M11 3H13V5H11ZM12 6V11M5 15V11H19V15M12 11V15M2 15H8V21H2ZM9 15H15V21H9ZM16 15H22V21H16Z'
};
const svg=id=>'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon[id]+'"/>'+'</svg>';
export const directorButton='<button id="directorToggle" aria-keyshortcuts="Insert" title="查看己方分队的任务、位置与队员 · Insert" aria-controls="director" aria-expanded="false">'+svg('squad')+'<span>部队详情</span></button>';

const layout=`
 <header class="dirTitle" title="拖动标题移动 · 双击复位">
  ${svg('drag')}<strong id="dirCaption">部队详情</strong><span id="dirSummary"></span>
  <button id="dirFold" aria-label="收起部队详情" aria-expanded="true" aria-controls="dirBody" title="收起">${svg('fold')}</button>
  <button id="dirExit" aria-label="关闭部队详情" aria-keyshortcuts="Escape" title="关闭 · Esc">${svg('close')}</button>
 </header>
 <div id="dirBody">
  <div id="dirList">
   <div id="dirLedger" hidden>
    <span>全军在场 <strong></strong></span><span>编制 <strong></strong></span><span>待进 <strong></strong></span>
   </div>
   <div id="dirScopes" class="dirRow" role="group" aria-label="查看范围">
    <button data-scope="selected">已选</button><button data-scope="all">全军</button>
    ${[0,1,2].map(n=>'<button data-scope="'+n+'"></button>').join('')}
   </div>
   <div id="dirTabs" class="dirRow" role="group" aria-label="分队状态">
    ${Object.keys(tabs).map(key=>'<button data-tab="'+key+'">'+tabs[key]+' <b></b></button>').join('')}
   </div>
   <div id="dirPages">
    <span>点分队查看 · Shift 加选</span>
    <button id="dirPrevPage" aria-label="上一页" title="上一页 · Page Up">${svg('back')}</button><b id="dirPage"></b>
    <button id="dirNextPage" aria-label="下一页" title="下一页 · Page Down">${svg('next')}</button>
   </div>
   <div id="dirUnits" role="group" aria-label="分队列表，上下键切换，回车查看"></div><p id="dirEmpty" hidden></p>
  </div>
  <div id="dirDetail" hidden>
   <div id="dirTools" class="dirRow">
    <button id="dirBack" title="返回分队列表">${svg('back')}分队列表</button>
    <button id="dirPrev" title="上一分队" aria-label="上一分队">${svg('back')}</button>
    <b id="dirIndex"></b>
    <button id="dirNext" title="下一分队" aria-label="下一分队">${svg('next')}</button>
    <button id="dirChange" aria-expanded="false" aria-controls="dirOrders">改派</button>
   </div>
   <div id="dirScroll">
    <div class="dirSection">
     <div id="dirOrders" class="dirRow" hidden>
      <button data-goal="0"></button><button data-goal="1"></button>
      <button id="dirPush" title="在地图或三维地面指定推进目的地">指定推进</button>
      <button id="dirHold" title="保持当前位置，转入防守姿态">就地转防</button>
     </div>
     <div id="dirTask">
      <strong id="dirDuty"></strong>
      <button id="dirRoster" aria-controls="dirGrid" title="查看班内队员" hidden><span></span>${svg('down')}</button>
      <span id="dirPower"></span>
     </div>
     <div id="dirLogic"><b id="dirState"></b><span id="dirWhy"></span></div>
     <div id="dirNote"></div>
     <div id="dirRoute"></div>
     <div id="dirProgress" hidden>
      <div class="dirLine"><strong id="dirObjective"></strong><button id="dirZone" title="在地图上定位任务目标">${svg('pin')}定位目标</button></div>
      <div class="dirLine"><span id="dirCircle" title="进入圈内且能直视信标才计入占领。渗透队不参与常规占领。"></span><span id="dirGoal"></span></div>
      <div class="dirMeter" role="progressbar" aria-label="目标进度" aria-valuemin="0" aria-valuemax="100"><i id="dirFill"></i></div>
     </div>
     <div id="dirOverride" hidden><span></span><button id="dirRestore" title="只交还当前分队，保留全军设置">交还调度</button></div>
    </div>
    <div id="dirMembers" hidden>
     <div class="dirSubtitle"><strong>班内队员</strong><span id="dirRosterHint">点队员查看</span><button id="dirWhole" hidden>查看全班</button></div>
     <div id="dirGrid" role="group" aria-label="班内队员，方向键切换，回车查看"></div>
    </div>
   </div>
   <footer id="dirCamera">
    <div id="dirPerson" hidden><div><b></b><span></span></div><p></p></div>
    <div class="dirRow">
     <button id="dirMap">${svg('pin')}<span>定位分队</span></button>
     <button id="dirFollow">${svg('view')}<span>跟随分队</span></button>
    </div>
   </footer>
  </div>
 </div>`;

function unitRow(){
 const button=document.createElement('button');
 button.innerHTML='<strong></strong><b></b><em></em><small></small><span></span>';
 return button
}
function personRow(j){
 const button=document.createElement('button');
 button.dataset.member=j;
 button.innerHTML='<b>'+number(j+1)+'</b><span></span><em></em><small></small><i aria-hidden="true"></i>';
 return button
}

// Life cycle follows the match HUD. There is no timer, global hotkey, storage
// of match data or use of the authoritative world. Only the panel position
// is retained by the same drag helper as the existing mission card.
export function createDirector(g,api,hud){
 const box=document.createElement('aside'),pin=document.createElement('div'),safe=document.createElement('div');
 const toggle=hud.querySelector('#directorToggle'),eta=makeETA();
 box.id='director';box.hidden=true;box.setAttribute('aria-label','己方部队详情');box.innerHTML=layout;
 pin.id='dirPin';pin.hidden=true;pin.setAttribute('aria-hidden','true');
 // Drag bounds belong to the usable field, including in the embedded game.
 safe.id='dirSafe';safe.append(box);hud.append(safe,pin);
 const stop=movable(box,'.dirTitle','ws13-director-field');
 const el=Object.fromEntries([...box.querySelectorAll('[id]')].map(node=>[node.id.slice(3),node]));
 const scopes=[...el.Scopes.children],filters=[...el.Tabs.children],goals=[...el.Orders.querySelectorAll('[data-goal]')];
 const rows=Array.from({length:perPage},unitRow);
 el.Units.append(...rows);
 let enabled=false,visible=false,opened=false,folded=false,detail=-1,person=-1,scope='all',tab='field',page=0;
 let next=0,lastPicked='',team=-1,observed=-1,match='',source=[],navigable=[],lastGrid='',changedAt=-1,prior='',change='';
 let seenWatch=null,opener=toggle;
 let usingKeys=false;
 const activeElement=()=>hud.getRootNode().activeElement;
 const focusButton=b=>{if(!b||b.hidden||b.disabled)return;b.focus({preventScroll:true});b.scrollIntoView({block:'nearest',inline:'nearest'})};
 const inPlay=()=>enabled&&!g.lab&&!g.cinema&&!g.editing&&!g.tutorial&&!g.showcase&&g.s.win<0&&g.air<0;
 const get=i=>own(g.s.u[i],g.team)?g.s.u[i]:null;
 const picked=()=>g.selected.filter(i=>get(i));
 const subject=()=>get(detail);
 const canLocate=u=>u&&wave(u)==='field';
 const cookie=()=>[g.team,g.s.rules.size,g.s.rules.field,g.s.rules.mode,g.s.rules.chapter,g.s.rules.operation].join('/');
 const single=u=>g.selected.length===1&&g.selected[0]===u.i;
 function commands(on){
  el.Orders.hidden=!on;el.Change.setAttribute('aria-expanded',String(on));text(el.Change,on?'收起':'改派')
 }
 // Browsing has its own cursor. It must never change the tracked camera.
 function clearPreview(){person=-1;pin.hidden=true}
 function resetDetail(i=-1){
  clearPreview();eta.reset();commands(false);
  detail=i;lastGrid='';changedAt=-1;prior=change='';
  el.Scroll.scrollTop=el.Body.scrollTop=0
 }
 function renderState(){
  box.hidden=!visible||!opened;
  toggle.setAttribute('aria-expanded',String(!box.hidden&&!folded));
  el.Body.hidden=folded;el.Fold.setAttribute('aria-expanded',String(!folded));
  el.Fold.setAttribute('aria-label',folded?'展开部队详情':'收起部队详情');
  el.Fold.firstElementChild.firstElementChild.setAttribute('d',icon[folded?'expand':'fold']);label(el.Fold,folded?'展开':'收起')
 }
 function fold(on){
  folded=on;renderState();next=0;
  if(!on){box.removeAttribute('data-tucked');refresh()}
 }
 function close(){
  const returnFocus=box.contains(activeElement());
  seenWatch=g.watchMan;
  opened=false;resetDetail();source=[];navigable=[];observed=-1;renderState();
  if(returnFocus&&opener?.isConnected&&!opener.hidden)opener.focus({preventScroll:true})
 }
 function chooseScope(key,selection=picked()){
  scope=key;page=0;tab='field';el.Units.scrollTop=0;
  source=scope==='selected'?selection.slice():[];
  const units=pool();
  if(!units.some(u=>wave(u)==='field'))tab=units.some(u=>wave(u)==='waiting')?'waiting':'out'
 }
 function pool(){
  return scope==='selected'?source.map(get).filter(Boolean):
   g.s.u.filter(u=>own(u,g.team)&&(scope==='all'||u.army===Number(scope)))
 }
 function groups(){
  const list=pool(),field=list.filter(u=>wave(u)==='field');
  return {field,hot:field.filter(hot),delay:field.filter(delayed),waiting:list.filter(u=>wave(u)==='waiting'),out:list.filter(u=>wave(u)==='out')}
 }
 function syncSelection(){
  const ids=picked();lastPicked=g.selected.join(',');
  resetDetail();
  const a=ids.length===1?get(ids[0]):null;
  chooseScope(a?String(a.army):ids.length?'selected':'all',ids);
  if(a){
   detail=a.i;tab=wave(a);const list=groups()[tab];
   page=Math.max(0,Math.floor(list.indexOf(a)/perPage))
  }
 }
 function open(army){
  if(!inPlay())return;
  if(!opened)opener=hud.contains(activeElement())?activeElement():toggle;
  visible=opened=true;team=g.team;box.dataset.seat=String(team);observed=g.s.time;match=cookie();
  if(army!=null){resetDetail();chooseScope(String(army));lastPicked=g.selected.join(',')}
  else syncSelection();
  fold(false)
 }
 function togglePanel(keyboard=false){
  if(opened&&folded)fold(false);
  else if(opened)return close();
  else open();
  usingKeys=keyboard;
  if(keyboard)focusButton(subject()?el.Back:rows.find(b=>!b.hidden)||el.Scopes.querySelector('[aria-pressed=true]'))
 }
 toggle.onclick=e=>togglePanel(e.detail===0);
 el.Fold.onclick=()=>fold(!folded);
 el.Exit.onclick=close;
 el.Back.onclick=()=>{
  const id=detail;resetDetail();refresh();
  if(usingKeys)focusButton(rows.find(b=>!b.hidden&&Number(b.dataset.unit)===id)||rows.find(b=>!b.hidden)||el.Scopes.querySelector('[aria-pressed=true]'))
 };
 el.Change.onclick=()=>{commands(el.Orders.hidden);refresh()};
 function pages(n){page=Math.max(0,page+n);el.Units.scrollTop=el.Body.scrollTop=0;refresh()}
 el.PrevPage.onclick=()=>pages(-1);el.NextPage.onclick=()=>pages(1);
 for(const btn of scopes)btn.onclick=()=>{chooseScope(btn.dataset.scope);refresh()};
 for(const btn of filters)btn.onclick=()=>{tab=btn.dataset.tab;page=0;pages(0)};
 function clearField(){
  // Keep both the center point and the newly tracked subject unobstructed.
  const frame=safe.getBoundingClientRect(),pane=box.getBoundingClientRect(),cx=frame.x+frame.width/2;
  if(frame.width<900||frame.height<330||pane.left<cx+76&&pane.right>cx-76){
   box.dataset.tucked='true';fold(true);
   if(box.contains(activeElement()))el.Fold.focus({preventScroll:true})
  }
 }
 function reframe(x,z,zoom){
  if(g.mode)api.cancelSupport();
  g.big=true;g.mx=x;g.mz0=z;g.mz=isCampus(g.s.rules)?zoom:Math.min(4,zoom/5);
  clearField()
 }
 function locate(map=g.big){
  const u=subject();
  if(!canLocate(u))return;
  const v=livePoint(u,person,g.team);
  if(!v){clearPreview();refresh();return}
  if(map)reframe(v.x,v.z,person>=0?24:15);
  else{
   if(g.mode)api.cancelSupport();
   g.watchMan=person>=0?{i:u.i,j:person}:null;
   seenWatch=g.watchMan;
   api.focus(u.i);
   clearField()
  }
 }
 function inspect(i,add=false){
  const u=get(i);if(!u)return;
  if(!u.out){
   api.choose([i],add,true);lastPicked=g.selected.join(',');
   if(add){
    if(scope==='selected')source=picked();
    refresh();return
   }
  }
  resetDetail(i);refresh()
 }
 function step(by){
  const index=navigable.indexOf(detail);
  if(index<0||navigable.length<2)return;
  const dest=(index+by+navigable.length)%navigable.length;
  page=Math.floor(dest/perPage);inspect(navigable[dest]);
  if(usingKeys&&!box.contains(activeElement()))focusButton(el.Back)
 }
 el.Next.onclick=()=>step(1);el.Prev.onclick=()=>step(-1);
 el.Map.onclick=()=>locate(true);el.Follow.onclick=()=>locate(false);
 el.Zone.onclick=()=>{
  const u=subject(),z=u&&objectiveInfo(g.s,u,g.team)?.z;
  if(z)reframe(z.x,z.z,10)
 };
 el.Roster.onclick=()=>{
  const target=el.Grid.children[person]||el.Grid.querySelector('button:enabled');
  if(!target)return;
  el.Members.scrollIntoView({block:'start',inline:'nearest'});
  focusButton(target)
 };
 el.Whole.onclick=()=>{const member=person;clearPreview();refresh();if(usingKeys)focusButton(el.Grid.children[member])};
 el.Units.onclick=e=>{
  const target=e.target.closest('button[data-unit]');
  if(target){
   inspect(Number(target.dataset.unit),e.shiftKey);
   if(!e.shiftKey&&usingKeys)focusButton(el.Back)
  }
 };
 el.Grid.onclick=e=>{
  const target=e.target.closest('button[data-member]'),u=subject();
  if(!target||!canLocate(u))return;
  const j=Number(target.dataset.member);
  if(!livePoint(u,j,g.team))return;
  person=person===j?-1:j;refresh();
  target.scrollIntoView({block:'nearest',inline:'nearest'})
 };
 // A report never dispatches a unit. Only an explicit order on an exact,
 // current single selection can do so, via the game's normal command path.
 function issue(kind,k){
  const u=subject();if(!u||!single(u)||u.out||!inPlay())return;
  if(kind==='front'){
   if(u.jobSite||u.infil)return;
   const id=frontIds(g.s.battle?.phase)[k];
   if(id==null||g.s.zones[id].secured)return;
   api.order('front',{front:k})
  }else if(kind==='guard')api.order('stance',{stance:'guard'});
  else if(!u.dead){
   if(g.mode!=='push')api.action('push');
   api.toast('点地图或三维地面指定推进地点 · Esc 取消');
   clearField()
  }
  commands(false);next=0
 }
 goals.forEach((b,i)=>b.onclick=()=>issue('front',i));
 el.Hold.onclick=()=>issue('guard');el.Push.onclick=()=>issue('push');

 function overridden(s,u){
  return !!(s.battle&&!u.out&&!u.jobSite&&!u.infil&&(u.manualOrder||s.tasks?.[u.i]?.assigned||u.stance!=='assault'||u.safe))
 }
 el.Restore.onclick=()=>{
  const u=subject();
  if(!inPlay()||!u||!single(u)||!overridden(g.s,u))return;
  api.choose([u.i],false,true);
  api.order('front',{front:-1,stance:'assault'});
  commands(false);next=0
 };
 function drawList(s,t,list,counts){
  const r=s.rules,pages=Math.max(1,Math.ceil(list.length/perPage));
  page=Math.min(page,pages-1);
  const led=s.battle?.ledger;
  el.Ledger.hidden=!led;
  if(led){
   const [field,limit,waiting]=el.Ledger.children;
   text(field.firstElementChild,String(led.field));text(limit.firstElementChild,String(led.establishment));
   text(waiting.firstElementChild,String(led.due));
   label(el.Ledger,'全军人员 · 在场 '+led.field+' 人 · 编制 '+led.establishment+' 人 · 待进 '+led.due+' 人')
  }
  text(el.Caption,'部队详情');text(el.Summary,(t?'红方':'蓝方')+' · '+(scope==='all'?'全军':scope==='selected'?'所选编组':Number(scope)+1+wing(r)));
  for(const b of scopes){
   const key=b.dataset.scope;
   if(key==='selected'){b.disabled=!g.selected.length;text(b,scope==='selected'?'所选 '+source.length:'已选 '+g.selected.length)}
   else if(key!=='all'){b.hidden=Number(key)>=r.armies;text(b,Number(key)+1+wing(r))}
   pressed(b,key===scope)
  }
  for(const b of filters){
   const key=b.dataset.tab;
   pressed(b,key===tab);text(b.firstElementChild,String(counts[key].length));
   b.disabled=!counts[key].length&&key!==tab
  }
  el.PrevPage.disabled=page===0;el.NextPage.disabled=page===pages-1;
  text(el.Page,(page+1)+' / '+pages);
  el.Page.hidden=el.NextPage.hidden=el.PrevPage.hidden=pages===1;
  text(el.Pages.firstElementChild,tab==='out'?'点分队查看退场记录':'点分队查看 · Shift 加选');
  el.Empty.hidden=!!list.length;
  if(!list.length)text(el.Empty,'暂无'+tabs[tab]+'分队，可切换查看范围');
  const start=page*perPage,selected=new Set(g.selected);
  rows.forEach((row,j)=>{
   const u=list[start+j];row.hidden=!u;if(!u)return;
   const d=decision(s,u,t,g.planning),task=assignment(s,u,t);
   if(row.dataset.unit!==String(u.i))row.dataset.unit=u.i;
   const [id,name,job,report,state]=row.children;
   text(id,sign(u));text(name,profile(r,u));text(job,task);
   const status=u.out?'已退出本局':u.dead?(u.heldBack?'等待进场名额':'预计 '+seconds(u.dead)):(count(u)+' · '+(u.occupying?'计入 '+LETTERS[u.claimZone]+' 点':gridCoord(u.x,u.z,r)));
   text(report,status);text(state,d.state);tone(state,d.tone);pressed(row,selected.has(u.i));
   label(row,[unitName(u,r),d.why,u.out?'查看退场记录':u.dead?'查看待进场任务':'点击查看详情 · Shift 加选'].join(' · '))
  })
 }
 function drawMembers(s,t,u,z){
  const members=roster(u,s.rules,t);
  el.Members.hidden=!members.length;
  if(!members.length){if(person>=0)clearPreview();el.Person.hidden=true;return}
  if(lastGrid!==u.i+'/'+members.length){
   el.Grid.replaceChildren(...Array.from({length:members.length},(_,j)=>personRow(j)));
   lastGrid=u.i+'/'+members.length
  }
  const current=members[person],focused=activeElement();
  if(person>=0&&!current)clearPreview();
  for(let j=0;j<members.length;j++){
   const m=members[j],row=el.Grid.children[j],job=m?.job||manJob(u,j,s.rules);
   const [,name,hp,action]=row.children;
   row.disabled=!m;pressed(row,person===j);
   text(name,job);text(hp,m?m.hp+'%':'—');
   text(action,m?m.action:'已退场');tone(action,m?.tone||'quiet');
   row.classList.toggle('leader',!!m?.leader);
   row.classList.toggle('wounded',!!m&&m.hp<=45);
   const percent=(m?m.hp:0)+'%';
   if(row.lastElementChild.style.width!==percent)row.lastElementChild.style.width=percent;
   label(row,number(j+1)+' '+job+(m?(m.leader?' · 当前带队':'')+' · '+m.why+' · 体力 '+m.stamina+'%':' · 退场'))
  }
  if(usingKeys&&focused?.disabled&&el.Grid.contains(focused))focusButton(el.Roster);
  el.Person.hidden=el.Whole.hidden=!current;
  if(!current){text(el.RosterHint,(members.some(p=>p?.leader)?'◆ 带队 · ':'')+'点队员查看');return}
  const m=current,[line,explain]=el.Person.children;
  text(el.RosterHint,gridCoord(m.x,m.z,s.rules));
  text(line.firstElementChild,number(m.j+1)+' '+m.job+(m.leader?' · 带队':''));
  text(line.lastElementChild,'健康 '+m.hp+'% · 体力 '+m.stamina+'%');
  const range=z?Math.hypot(m.x-z.x,m.z-z.z)-s.rules.radius:0;
  const where=z?(range<0?LETTERS[z.i]+' 圈内':'距 '+LETTERS[z.i]+' 圈 '+metres(range)):'距班组中心 '+metres(Math.hypot(m.x-u.x,m.z-u.z));
  text(explain,m.why+' · '+where);
  tone(explain,m.tone)
 }
 function drawDetail(s,t,u){
  const r=s.rules,field=canLocate(u),d=decision(s,u,t,g.planning);
  const task=assignment(s,u,t),job=jobInfo(s,u,t),zone=objectiveInfo(s,u,t),selectionOK=single(u);
  const group=profile(r,u);
  text(el.Caption,sign(u));text(el.Summary,group);
  label(el.Summary,unitName(u,r));tone(el.Caption,'ready');
  const pos=navigable.indexOf(detail);
  el.Prev.disabled=el.Next.disabled=pos<0||navigable.length<2;
  text(el.Index,pos>=0?(pos+1)+' / '+navigable.length:'—');
  el.Map.disabled=el.Follow.disabled=!field;
  el.Camera.hidden=!field;
  text(el.Duty,task);
  el.Roster.hidden=!(field&&u.foot?.length);
  if(!el.Roster.hidden)text(el.Roster.firstElementChild,'队员 '+(u.people??u.foot.length/7)+(u.cap?'/'+u.cap:''));
  text(el.Power,field?(el.Roster.hidden?count(u)+' · ':'')+'压制 '+(u.sup||0)+'%':u.out?'已退场':u.cap?'编制 '+u.cap+' 人':'暂未进场');
  el.Change.hidden=!selectionOK||u.out;
  if(el.Change.hidden)commands(false);
  el.Override.hidden=!selectionOK||!overridden(s,u);
  if(!el.Override.hidden)text(el.Override.firstElementChild,g.auto?'仅本队恢复自动调度':'仅本队按当前分区继续推进');
  if(!el.Orders.hidden){
   const ids=u.jobSite||u.infil?[]:frontIds(s.battle?.phase);
   goals.forEach((button,j)=>{
    const z=s.zones[ids[j]];button.hidden=!z;if(!z)return;
    button.disabled=!!z.secured;
    text(button,LETTERS[z.i]+(z.secured?' 已稳固':z.team===t?' 驻守':' 夺取'))
   });
   el.Push.hidden=!field
  }
  text(el.State,d.state);tone(el.State,d.tone);
  const reason=job.name,detailReason=d.why;
  text(el.Why,detailReason);
  const route=[];
  if(field){
   route.push(gridCoord(u.x,u.z,r));
   if(u.path?.length){
    const distance=routeLength(u),secs=eta.sample(s,u,distance);
    route.push('余程 '+metres(distance));
    if(secs)route.push('约 '+seconds(secs));
    else if(u.v>.1)route.push(u.v.toFixed(1)+' 米/秒')
   }else{
    eta.reset();
    if(job.stance)route.push(job.stance);
    if(u.safe)route.push('停止射击');
    else if(u.aa)route.push('专职防空')
   }
   if(g.paused&&!g.planning)route.push('已暂停')
  }else eta.reset();
  text(el.Route,route.join(' · '));el.Route.hidden=!route.length;
  label(el.Route,'地图网格 · 按剩余路线和最近稳定速度估算到达路线终点所需的推演时间');
  el.Progress.hidden=!(zone||job.label);
  if(!el.Progress.hidden){
   el.Zone.hidden=!zone;
   text(el.Objective,job.label?job.name:zone.key+' '+zone.z.name);
   // Use the same public two-sided progress convention as the objective flags.
   const flag=s.battle&&zone&&!job.label&&frontIds(s.battle.phase).includes(zone.z.i)?flagState(s,zone.z,t):null;
   const objective=flag?flag.line:job.label||zone.label;
   text(el.Goal,objective);
   label(el.Goal,flag?.title.split('。点击')[0]||objective);
   meter(el.Fill,flag?flag.fill/100:job.value??zone.value);
   const color=flag?.tone||(job.label?'ready':zone.tone);
   const side=color==='red'?1:color==='blue'||color==='secured'?0:-1;
   tone(el.Fill,side>=0?(side===t?'ready':'red'):color==='alert'?'caution':color);
   el.Fill.parentElement.setAttribute('aria-valuetext',objective);
   text(el.Circle,zone?.where||'');el.Circle.hidden=!zone?.where
  }
  if(prior&&prior!==task){change=prior+' → '+task;changedAt=s.time}
  prior=task;
  const note=[];
  if(changedAt>=0&&s.time-changedAt<12)note.push(change);
  if(reason&&!job.label&&reason!==detailReason)note.push(s.battle?'调度依据 · '+reason:reason);
  if(!field&&!u.out&&s.tasks?.[u.i])note.push('进场后按任务行动');
  if(u.infil||u.jobSite)note.push('特殊任务中');
  if(u.out&&!selectionOK)note.push('查看记录，不改变当前选择');
  text(el.Note,note.join(' · '));el.Note.hidden=!note.length;
  drawMembers(s,t,u,zone?.z);
  if(field){
   const name=person>=0?' '+number(person+1)+' 号':'分队';
   text(el.Map.lastElementChild,'定位'+name);
   label(el.Map,'在作战地图上定位'+name);
   label(el.Follow,'切换到三维实景跟随'+name);
   const watched=api.watched?.();
   const tracking=!g.big&&person>=0&&watched?.i===u.i&&watched?.j===person;
   text(el.Follow.lastElementChild,(tracking?'跟随中 ·':'跟随')+name);
   el.Follow.classList.toggle('tracking',tracking)
  }
 }
 function refresh(){
  if(!opened||!visible)return;
  const s=g.s,t=g.team;
  if(g.selected.join(',')!==lastPicked)syncSelection();
  const u=subject();
  if(folded){
   if(u){const d=decision(s,u,t,g.planning);text(el.Summary,(person>=0?'队员 '+number(person+1)+' · ':'')+d.state)}
   else{text(el.Caption,'部队详情');text(el.Summary,scope==='all'?'全军':scope==='selected'?'所选编组':Number(scope)+1+wing(s.rules))}
   next=performance.now()+360;return
  }
  const counts=groups(),list=counts[tab];
  navigable=list.map(v=>v.i);
  el.Detail.hidden=!u;el.List.hidden=!!u;
  if(u)drawDetail(s,t,u);
  else{
   tone(el.Caption,'quiet');label(el.Summary,'');drawList(s,t,list,counts)
  }
  next=performance.now()+180
 }
 function update(show){
  enabled=show;
  const active=inPlay();
  if(opened&&(g.team!==team||cookie()!==match||g.s.time+.3<observed||g.s.win>=0))close();
  if(visible!==active){visible=active;renderState();next=0}
  // A saved camera may already be following a soldier. Recover the report
  // without moving the camera or issuing another selection/order.
  if(active&&!opened&&g.watchMan&&g.watchMan!==seenWatch&&!g.watchMan.quick){
   seenWatch=g.watchMan;
   const watch=g.watchMan,u=get(watch.i);
   if(u&&single(u)&&Number.isInteger(watch.j)&&watch.j>=0&&livePoint(u,watch.j,g.team)){
    open();person=watch.j;refresh()
   }
  }
  toggle.hidden=!active;
  if(!opened||!active){pin.hidden=true;return}
  observed=g.s.time;
  if(performance.now()>=next)refresh();
  pin.hidden=true;
  if(person<0)return;
  const u=subject();
  if(!livePoint(u,person,g.team)){clearPreview();next=0;return}
  if(g.big||!api.project)return;
  const w=api.watched?.();
  if(w?.i!==detail||w.j!==person)return;
  const height=w.pose===4?.62:w.pose>=2?1.48:2.02;
  const point=api.project(w.x,w.z,height);
  const narrow=innerWidth<900;
  if(!point||point[0]<34||point[1]<(narrow?118:82)||point[0]>innerWidth-34||point[1]>innerHeight-(narrow?140:110))return;
  pin.hidden=false;
  text(pin,number(person+1)+' '+manJob(u,person,g.s.rules));
  pin.style.transform='translate3d('+Math.round(point[0])+'px,'+Math.round(point[1])+'px,0) translate(-50%,-100%)'
 }
 // Called after the map has drawn its labels. Scale and world transform come
 // from that same frame, so zoom, aspect ratio and drag stay aligned.
 function drawMap(c,pt,sc,w,h,blocked=[]){
  if(!opened||!visible||detail<0||g.mode||!g.big)return;
  const u=subject(),v=livePoint(u,person,g.team);if(!v)return;
  const [x,y]=pt(v.x,v.z);
  if(x<0||y<0||x>w||y>h)return;
  c.save();
  if(sc>=3&&u.foot){
   c.fillStyle='#65dfd2';c.strokeStyle='#101d28';c.lineWidth=1.5;
   for(let j=0;j+6<u.foot.length;j+=7){
    const [a,b]=pt(u.foot[j+1]/100,u.foot[j+2]/100);
    if(a<0||a>w||b<0||b>h)continue;
    c.beginPath();c.arc(a,b,2.7,0,2*Math.PI);c.fill();c.stroke()
   }
  }
  const man=person>=0,r=man?8:16;
  c.strokeStyle='#101d28';c.lineWidth=4.2;
  c.beginPath();
  for(const a of [0,Math.PI/2,Math.PI,1.5*Math.PI]){
   c.moveTo(x+Math.cos(a+.17)*r,y+Math.sin(a+.17)*r);c.arc(x,y,r,a+.17,a+Math.PI/2-.17)
  }
  c.stroke();c.strokeStyle='#ffcd79';c.lineWidth=2;c.stroke();
  if(man){
   c.beginPath();c.arc(x,y,3.2,0,2*Math.PI);c.fillStyle='#ffcd79';c.fill();
   const name=number(person+1)+' '+manJob(u,person,g.s.rules);
   c.font='600 12px "Microsoft YaHei",sans-serif';c.textAlign='center';c.textBaseline='middle';
   const dx=Math.ceil(c.measureText(name).width/2)+7;
   const pos=[[0,-36],[0,36],[dx+19,-24],[-dx-19,-24],[dx+19,24],[-dx-19,24]]
    .map(([a,b])=>[x+a,y+b]).find(([a,b])=>a>=dx&&a<=w-dx&&b>=12&&b<=h-12&&
      !blocked.some(p=>Math.abs(p.x-a)<(p.w||18)+dx+2&&Math.abs(p.y-b)<(p.h||11)+12));
   if(pos){
    const [a,b]=pos;
    c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
    c.fillStyle='#101d28f5';c.fillRect(a-dx,b-11,2*dx,22);c.strokeRect(a-dx,b-11,2*dx,22);
    c.fillStyle='#ffda9e';c.fillText(name,a,b)
   }
  }
  c.restore()
 }
 // Limit navigation keys to the drawer. Tab normally hides the HUD and the
 // arrows move the map, so keep them local only while navigating controls.
 function keyInPanel(e){
  if(e.altKey||e.ctrlKey||e.metaKey||box.hidden)return;
  const key=e.key,button=e.target.closest('button');
  if(key==='Escape'&&keydown('escape')){
   e.stopPropagation();e.preventDefault();
   if(!box.hidden&&usingKeys)focusButton(el.Change);
   return
  }
  if(key==='Tab'){
   e.stopPropagation();e.preventDefault();usingKeys=true;
   const available=[...box.querySelectorAll('button:not(:disabled)')].filter(b=>b.getClientRects().length);
   const dest=available[available.indexOf(button)+(e.shiftKey?-1:1)]||toggle;
   focusButton(dest);return
  }
  if(!button)return;
  if(key==='Enter'||key===' '&&usingKeys){
   usingKeys=true;e.stopPropagation();
   if(e.repeat){e.preventDefault();return}
   if(e.shiftKey&&button.dataset.unit!=null){
    e.preventDefault();inspect(Number(button.dataset.unit),true)
   }
   return
  }
  if(!usingKeys&&!button.matches(':focus-visible'))return;
  if(key==='Backspace'&&!el.Detail.hidden){
   e.stopPropagation();e.preventDefault();
   if(person>=0)el.Whole.click();else el.Back.click();return
  }
  if(key==='PageDown'||key==='PageUp'){
   e.stopPropagation();e.preventDefault();
   const by=key==='PageDown'?1:-1;
   if(!el.List.hidden){
    const nextButton=by===1?el.NextPage:el.PrevPage;
    if(!nextButton.disabled){pages(by);focusButton(rows.find(b=>!b.hidden))}
   }else if(!el.Next.disabled)step(by);
   return
  }
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(key))return;
  e.stopPropagation();e.preventDefault();usingKeys=true;
  const parent=button.parentElement,group=parent===el.Grid||parent===el.Units||parent===el.Scopes||parent===el.Tabs?parent:box;
  const candidates=[...group.querySelectorAll('button')].filter(b=>b.getClientRects().length);
  const stride=group===el.Grid&&(key==='ArrowUp'||key==='ArrowDown')?3:1;
  const by=(key==='ArrowLeft'||key==='ArrowUp'||key==='End'?-1:1)*stride;
  let i=key==='Home'?0:key==='End'?candidates.length-1:candidates.indexOf(button)+by;
  while(candidates[i]?.disabled)i+=by;
  if(candidates[i])focusButton(candidates[i])
 }
 box.addEventListener('pointerdown',e=>{
  usingKeys=false;
  if(box.dataset.tucked&&e.target.closest('.dirTitle')&&!e.target.closest('button')){
   box.removeAttribute('data-tucked');
   box.style.left='8px';box.style.top='6px'
  }
 },{capture:true});
 box.addEventListener('keydown',keyInPanel);
 function keydown(k){
  if(!inPlay()||g.mode||g.drag)return false;
  if(k==='insert'){togglePanel(true);return true}
  if(k==='escape'&&opened){
   if(!el.Orders.hidden)commands(false);
   else close();
   return true
  }
  return false
 }
 function showSubject(map){
  if(!opened||!visible||!canLocate(subject())||g.mode)return false;
  locate(map);return true
 }
 return {open,close,update,drawMap,keydown,showSubject,dispose(){close();stop();safe.remove();pin.remove();toggle.onclick=null}}
}
