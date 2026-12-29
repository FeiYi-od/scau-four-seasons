import {canClear,worksIn,nearbyWork,reach,workLabel} from './obstacleUI.js';
import {instantReview,moments} from './echo13.js';
import {sampleView} from './sample13.js';
import {fieldGuide} from './orders13.js';
import {systemMenu} from './system13.js';
import {siegeBrief} from './brief13.js';
import {saveGame,loadGame,resolveGameMenu} from './save13.js';
import {simulationChannel} from './simulationChannel.js';
import {checkpoint,resumeCheckpoint,setAutonomy} from './match13.js';
import {campaignBrief,campaignEnd} from './campaign13.js';
import {wheelScale,createMapZoom,frameCampus,pinchGesture} from './zoom.js';
import {frontIds,objectiveOpen,focusSector} from './breakthrough.js';
import './r12.css';
import {overview} from './overview.js';
import './support.css';
import {layered,inspect,shape} from './earthworks.js';
import {commandDesk} from './command9.js';
import {record,storyConfig} from './commanders.js';
import {chapters,headcount,measure,expanded} from './organization.js';
import {objective} from './initiative.js';
import {mapPoint,where,zoneAt} from './airSupport.js';
import {frontDesk} from './frontDesk.js';
import {hasLines} from './fronts.js';
import {airNames} from './aviation.js';
import {isCampus,boundsFor,nearPoint,LETTERS} from './battlefield.js';
import {showcase} from './showcase.js';
import {journal} from './journal.js';
import {roomsEnabled} from './dom.js';
import {suspendSeat,savedSeat,forgetSeat} from './seat.js';
import {roomClient} from './protocol.js'
import {installInfantry} from './infantry.js'
import {monitor} from './perf.js'
import {stanceName} from './operations.js'
import {training} from './training.js'
import {physics} from './physical.js'
import {exercise,clamp,dist,diff,equipment} from './sim.js'
import {createField} from './render.js'
import {ui,$} from './hud.js'
import {createAudio} from './audio.js'
import {createHOI} from './hoi.js'

import {menu,report,headquarters} from './commanders.js'
export function play({view,bytes,nav,paths,config,horizon,session=null}){
 let P=physics(bytes,paths);
 if(nav)try{installInfantry(P,nav)}catch(err){nav=null;console.warn('步兵图不可用，已切换栅格导航',err)}
 const B=exercise(P);P=layered(P);const f=createField(view,P,{session,horizon}),r=f.rig;
 const events=new AbortController(),listen=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:events.signal});
 let disposed=false,raf=0;
 let live=B.init(config);
 const g={s:B.perspective(live,config.team),quality:'auto',weather:'clear',muted:false,cinema:false,team:config.team,doctrine:config.doctrine||'balanced',selected:[],air:-1,auto:false,paused:true,planning:true,formation:'auto',group:0,rate:1,mode:'',reach:false,lab:false,big:true,mx:-600,mz0:-140,mz:1};
 let replayRec={version:13,config:{...config},orders:[]},replayPlay=null;
 const audio=createAudio();
 listen(window,'pointerdown',audio.unlock,{capture:true,once:true});
 const hud=ui(g,f,P,B,bytes),url=new URLSearchParams(location.search);
 const drawHQ=headquarters(g,{order:issue,choose,pickGroup,pickArmy,action});
 const lines=frontDesk(g,{order:issue,action});
 const hoi=createHOI(g,{
  project:(x,z,above=1.95)=>f.project(x,P.height(x,z)+above,z),watched:()=>f.watched,
  choose:(...a)=>choose(...a),order:(...a)=>issue(...a),action:(...a)=>action(...a),pickArmy:(...a)=>pickArmy(...a),
  locateLine(i){
   mapZoom.cancel();g.frameMap13=null;
   const lane=g.s.zones.slice(i*3,i*3+3);
   const middle=key=>{const values=lane.map(z=>z[key]);return (Math.min(...values)+Math.max(...values))*.5};
   g.big=true;g.mx=middle('x');g.mz0=middle('z');g.mz=i===1?1.48:2.7
  },
  locateFlag(z){mapZoom.cancel();g.frameMap13=null;g.big=true;g.mx=z.x;g.mz0=z.z;g.mz=6},
  wide:(...a)=>wide(...a),focus:(...a)=>focus(...a),toast:(...a)=>toast(...a),
  airPick:(...a)=>airPick(...a),armDrop:(...a)=>armDrop(...a),
  preparePoint(mode){desk.close();reports.close();ground(false);cancelSupport();g.mode=mode;$('toast').hidden=true},
  quickHeli(k){desk.close();reports.close();ground(false);cancelSupport();g.air=k;armDrop();if(g.mode==='hunt')g.quickStrike=true;else ground(false)},
  strike(){
   if(g.mode==='drop')return cancelSupport();
   desk.close();reports.close();ground(false);cancelSupport();g.air=2;armDrop();
   if(g.mode!=='drop')ground(false);else g.quickStrike=true
  },build(){
   cancelSupport();reports.close();$('r9build').click()
  },cancelSupport,turnSite
 });
 const desk=commandDesk(g,{choose,order:issue,wide,clearWorks:()=>action('breach'),place:kind=>{
   ground(false);g.mode='site';g.blueprint=kind;g.turn=0;g.ghost=null;
   $('toast').hidden=true
  },infil:()=>{
   if(!g.selected.some(i=>g.s.u[i]?.k===2&&!g.s.u[i].dead))return toast('先选择一支在场步兵');
   ground(false);g.mode='infil';g.big=true;toast('点击本区非己方信标 · 未被发现时接入 8 秒',4800)
  }});let next3D=0,nextRadar=0;
 g.hoiArrows=hoi.drawArrows;
 g.hoiBubbles=hoi.drawBubbles;
 g.hoiMode=()=>hoi.isEnabled();
 const perf=monitor(g,view,f,hud,B,()=>g.lab?g.s:live);
 if(!roomsEnabled())$('room').style.display='none';
 const lesson=training(g,action,choose),reports=journal(g,{choose,wide});
 const tour=showcase(g,{issue,action,choose,pickArmy,listen});
 let previous=null,arrival=0;
 function centerLine(s){
  mapZoom.cancel();
  focusSector(g,s);g.frameMap13={}
 }
 function publish(next){
  echo.push(next);
  if(next.battle&&!g.s?.battle)centerLine(next);
  // Keep the player's map, selection, live gesture and 3D follow target.
  if(next.battle&&g.s?.battle&&next.battle.phase>g.s.battle.phase){
   const names=frontIds(next.battle.phase).map(i=>LETTERS[i]+' '+next.zones[i].name).join(' · ');
   toast('战线推进至 '+names+'　点上方目标定位',4300)
  }
   if(next.time!==g.s.time){
     previous=next.time>g.s.time&&next.time-g.s.time<(g.room?.41:.25)?g.s:null;
     arrival=g.room||channel.active?performance.now():last;
   }
   g.s=next;
 }
 const channel=simulationChannel({B,bytes,paths,nav,enabled:(!session||session.simWorker===true)&&url.get('simThread')!=='0'&&url.get('worker')!=='0',
  onThread(mode){g.simThread=mode;if(mode==='local')g.simMetrics=null},
  onFrame(m,op){
   if(g.room||disposed)return;
   const target=g.lab?saved.g:g;target.simMetrics=m.metrics;target.simTransport={workMs:m.workMs,rtt:m.rtt};
   if(m.view){if(g.lab)target.s=m.view;else publish(m.view)}
   if(perf&&!g.lab){
    for(const ms of m.times)perf.step(ms);
    if(op.kind==='pump')perf.plan()
   }
  },
  onFallback(state,auto){
   live=state;const target=g.lab?saved.g:g;target.auto=auto;target.simThread='local';target.simMetrics=null;
   if(!g.lab)sync();toast('独立线程不可用 · 当前进度已由主线程接续',4000)
  },
  onError(err){console.error(err);g.paused=true;toast('推演中断 · 请读取上次进度',5500)}
 });
 const busyPlanning=()=>channel.active?(channel.busy||channel.pending):B.pendingCount(live);
 const sync=()=>{if(!channel.active&&!g.room&&!g.lab)publish(B.perspective(live,g.team))};
 // Smooth presentation between known poses, never predicting through a wall.
 // A contact that has left sight has no interpolated pose in the next frame.
 function present(now,dt){
  const state=g.s;P.use(state);
  if(g.air>=0&&state.air?.[g.air]?.mode==='down'&&(r.flight>=0||aiming())){g.big=true;r.flight=-1;g.mode='';toast('飞机已被拦截 · 查看整备倒计时')}
  if(previous&&!g.lab&&!g.paused&&!dialog&&!g.big&&state.time>previous.time){
   const t=clamp((now-arrival)*.001*g.rate/(state.time-previous.time),0,1);
   if(t<1){
    g.s=sampleView(previous,state,t)
   }
  }
  const mapMoving=mapZoom.tick(dt);g.wholeMap=mapZoom.whole;
  if(!g.big||now>=next3D){f.draw(g,dt);next3D=now+850}
  g.commandView=g.air<0&&!g.big&&innerWidth>1180&&r.d>=105&&r.follow<0;
  if(!g.big||mapMoving||now>=nextRadar||g.drag){hud.draw();drawHQ();lines();reports.draw();hoi.update();desk.update();nextRadar=now+30}audio.update(g,r);g.s=state
 }
 const cinema=(yes)=>{
  g.cinema=yes;g.big=false;g.mode='';g.drag=null;
  $('game').classList.toggle('cinematic',yes);
  $('hud').hidden=$('overlay').hidden=yes;
  $('cinemaTip')?.remove();
  if(yes){lesson.end();let tip=document.createElement('div');tip.id='cinemaTip';tip.textContent='按 Tab 或双击画面恢复界面';$('game').append(tip)}
 };
 let held={},last=0,acc=0,handle,saved,socket,dialog='';
 const toast=(m,ms=2200)=>{$('toast').hidden=false;$('toast').textContent=m;clearTimeout(handle);handle=setTimeout(()=>$('toast').hidden=true,ms)};
 const echo=instantReview(g,f,{toast,audio,mayOpen:()=>!dialog&&!g.overview&&!g.editing&&!g.showcase&&!g.drag&&!g.tutorial&&g.s.win<0,
  restore:()=>{audio.reset();last=performance.now();next3D=nextRadar=0;held={};previous=null;acc=0}
 });
 const showOverview=overview(g,P);
 let dialogOrigin;
 function modal(name,text){
  hoi.closeBar?.();reports.close();drawHQ.editor.close();if(g.cinema)cinema(false);lesson.end();
  const el=$('modal');
  if(!dialog)dialogOrigin=el.getRootNode().activeElement;
  held={};g.drag=null;dialog=name;el.dataset.panel=name;
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.innerHTML='<section tabindex="-1">'+text+'</section>';el.hidden=false;
  const heading=el.querySelector('h1,h2,h3,strong');
  el.setAttribute('aria-label',heading?.textContent||'作战菜单');
  el.firstElementChild.focus({preventScroll:true})
 }
 function close(){
  dialog='';$('modal').hidden=true;
  if(g.keyboardUI&&dialogOrigin?.isConnected)dialogOrigin.focus?.({preventScroll:true});
  dialogOrigin=null
 }
 function modalTab(e){
  const el=$('modal'),at=el.getRootNode().activeElement;
  const items=[...el.querySelectorAll('button:enabled,input:enabled,select:enabled,textarea:enabled,summary,a[href],[tabindex="0"]')]
   .filter(b=>b.getClientRects().length&&b.tabIndex>=0&&!b.closest('[inert]'));
  const i=items.indexOf(at);
  if(!items.length||i<0||(e.shiftKey?i===0:i===items.length-1)){
   e.preventDefault();(e.shiftKey?items.at(-1):items[0])?.focus()
  }
 }
  const offset=()=>g.team*g.s.rules.size;
 function selected(){return g.s.u[g.selected.find(i=>!g.s.u[i]?.dead)??g.selected[0]??offset()]}
 const aiming=()=>g.mode==='drop'||g.mode==='hunt';
 function cancelSupport(){
  if(g.quickStrike)ground(false);
  g.quickStrike=false;g.mode='';g.ghost=null;g.pointer=null
 }
 function turnSite(){
  if(g.mode!=='site')return;
  g.turn=1-g.turn;
  if(g.ghost){const b=shape(g.blueprint,g.ghost.x,g.ghost.z,g.turn);b.why=inspect(P,g.s,b);g.ghost=b}
 }
 function armDrop(){
  if(!campus()||g.air<0)return;
  const a=g.s.air[g.air],jet=g.air===2;
  if(a.mode==='down'||a.evac)return toast('正在返航或整备，请切换其他飞机');
  if(jet&&a.available>g.s.time)return toast('F-16C 正在补给 · '+Math.ceil(a.available-g.s.time)+' 秒');
  if(jet&&a.mode==='run')return toast('正在飞往投放点 · R 返航取消');
  if(aiming()){g.mode='';return}
  // Keep the current map pan and zoom when switching airframes or targeting.
  if(!g.big&&r.flight>=0)g.big=true;
  g.pointer=null;g.mode=jet?'drop':'hunt';
  if(jet)$('toast').hidden=true;else toast('点击可见对手或指定支援区域 · Esc 取消',1800)
 }
 function launchDrop(id,point,stay=false){
  const a=point||g.s.zones[id];if(!a)return;
  issue('air',point?{air:2,action:'drop',x:a.x,z:a.z}:{air:2,action:'drop',zone:id});
  if(g.mode!=='drop'&&g.quickStrike)cancelSupport();
  else if(g.mode!=='drop'&&!stay)airFocus()
 }
 function airFocus(){
  const a=g.s.air?.[g.air];if(!a)return;
  if(a.mode==='down')return toast('该机正在重新整备，请选择其他飞机');
  g.big=false;g.mode='';
  const d=a.k===2?21:24;
  f.go(a.x,a.z,d,a.yaw+.77,a.k===2?.44:.32);
  r.flight=a.k;r.tracking=true
 }
 function airPick(k,map=g.big){
  if(g.lab||!g.s.air?.[k])return;
  if(g.editing)drawHQ.editor.close();
  g.air=k;g.quickStrike=false;g.mode='';reports.close();
  if(map||g.s.air[k].mode==='down'){g.big=true;r.flight=-1}
  else airFocus()
 }
 function ground(camera=true){
  g.quickStrike=false;
  if(g.air<0)return;
  g.air=-1;g.mode='';
  if(r.flight>=0&&!g.big&&camera){const a=selected();if(a&&!a.dead)wide(a.x,a.z,158);else wide()}
  r.flight=-1
 }
 // The live spectator camera never selects a unit or changes its task.
 // The current redacted frame is the sole source, even in a network match.
 const recentSubjects=[];
 function fieldShot(){
  if(g.lab||g.drag||g.overview||g.editing||g.s.win>=0)return;
  if(g.mode&&g.mode!=='deploy')return toast('按 Esc 取消当前选点，再按 J 切换镜头');
  const choices=moments([g.s],g.team);
  const contact=choices.filter(v=>v.label==='交火'||v.label==='接触');
  const pool=contact.length?contact:choices;
  if(!pool.length)return toast('等待第一批部队进场');
  const shot=pool.find(v=>!recentSubjects.includes(v.i))||pool.find(v=>v.i!==recentSubjects[0])||pool[0];
  recentSubjects.unshift(shot.i);recentSubjects.length=Math.min(4,recentSubjects.length);
  hoi.dismissReport();ground(false);mapZoom.cancel();g.big=false;g.mode='';
  const {i,j,aim,label}=shot;
  g.watchMan=j==null?null:{i,j,quick:true};
  f.glide(aim.x,aim.z,j==null?14:9.35,aim.yaw+.61,j==null?.27:.214,i);
  toast('前线镜头 · '+label+'　'+(g.team?'红':'蓝')+String(shot.u.slot+1).padStart(2,'0')+(j==null?'':' / '+(j+1)+' 号')+'　J 换镜头 · M 地图',2650)
 }
 function focus(i=selected().i){
  if(g.watchMan?.quick&&g.watchMan.i!==i)g.watchMan=null;
  ground(false);
  let u=g.s.u[i];if(!u||u.dead||u.hidden)return toast('请先选择在场分队');
  // An infantry squad's simulation anchor may be empty ground. Lock the
  // shot to a living member, retaining any explicit choice from the roster.
  let aim=u;
  if(!g.lab&&u.t===g.team&&u.k===2&&u.foot?.length){
   const a=u.foot,watch=g.watchMan?.i===i?g.watchMan.j:-1;
   let j=0,best=Infinity;
   for(let k=0;k<a.length;k+=7){
    if(a[k]===watch){j=k;break}
    const delta=(a[k+1]*.01-u.x)**2+(a[k+2]*.01-u.z)**2;
    if(delta<best){best=delta;j=k}
   }
   if(watch!==a[j])g.watchMan={i,j:a[j],quick:true};
   aim={x:a[j+1]*.01,z:a[j+2]*.01,yaw:a[j+3]*.01}
  }
  g.big=false;g.mode='';f.glide(aim.x,aim.z,u.k===2?8.6:12.6,aim.yaw+.49,u.k===2?.245:.195,i)
 }
 const campus=()=>!g.lab&&isCampus(g.s.rules);
 const homeD=()=>Math.max(1930,Math.min(3600,3120*innerHeight/innerWidth));
 function wide(x,z,d,animate=false){
  if(x==null){
   if(g.s.battle){centerLine(g.s);x=g.mx;z=g.mz0;d=250}
   else if(campus()){x=0;z=-160;d=homeD()}
   else{x=g.team?-551:innerWidth>1180?-649:-628;z=-135;d=228}
  }
  const travel=animate&&!g.big?f.glide:f.go;
  g.big=false;g.mode='';travel(x,z,d??228,Math.PI,d>=105?.225:.55)
 }
 const mapZoom=createMapZoom(g,campus);
 let returnMap=null;
 function liveMap(){
  if(!g.s.battle||g.drag||g.editing||g.cinema)return;
  const toFront=mapZoom.whole;
  if(!g.big)toggle();
  g.frameMap13=null;
  if(toFront){
   const canvas=$('radar'),target={team:g.team};
   // Restore the actual viewport even if the order tray changed its height.
   if(returnMap&&returnMap.phase===g.s.battle.phase&&returnMap.team===g.team&&returnMap.width===innerWidth&&returnMap.height===innerHeight){
    mapZoom.frame(returnMap.x,returnMap.z,returnMap.zoom)
   }else{
    focusSector(target,g.s);frameCampus(target,canvas.clientWidth,canvas.clientHeight);
    mapZoom.frame(target.mx,target.mz0,target.mz)
   }
   returnMap=null
  }else{
   returnMap={x:g.mx,z:g.mz0,zoom:g.mz,team:g.team,phase:g.s.battle.phase,width:innerWidth,height:innerHeight};
   mapZoom.frame(0,-160,1)
  }
 }
 function zoomMap(m,x,y){
  mapZoom.request(m,x!=null&&hud.lens.scale>0?mapLoc(x,y):null)
 }
 function zoomField(m,x,y){
  if(m===1)return;
  const wanted=clamp(r.desired*m,4.3,campus()?3600:232);
  if(wanted===r.desired)return;
  f.zoomTo(wanted,campus()&&r.follow<0&&r.flight<0&&x!=null?{x,y}:null,g.s.damage)
 }
 function orient(){
  const u=g.s.air?.[g.air]||selected();if(!u)return;
  if(g.big){g.mx=u.x;g.mz0=u.z;g.mz=campus()?6:1.3}
  else wide(u.x,u.z,185)
 }
 let mapOrigin=null;
 function toggle(){
  mapZoom.cancel();f.stopZoom();g.big=!g.big;g.ghost=null;g.drag=null;g.pointer=null;
  if(g.big){
   if(campus()&&Number.isFinite(r.x)&&Number.isFinite(r.z)){
    const [x0,z0,x1,z1]=boundsFor(g.s.rules);
    g.mx=clamp(r.x,x0+5,x1-5);g.mz0=clamp(r.z,z0+5,z1-5);
    g.mz=clamp(1850/Math.max(1,r.d),1,6)
   }
   mapOrigin=[g.mx,g.mz0,g.mz];g.frameMap13={anchor:mapOrigin};return
  }
  // Map inspection never retargets a camera or an order. If the player
  // moved the map, continue from that area when entering the 3D view.
  if(campus()&&(!mapOrigin||Math.hypot(g.mx-mapOrigin[0],g.mz0-mapOrigin[1])>.1||Math.abs(g.mz-mapOrigin[2])>.05||aiming()&&r.flight>=0)){
   g.watchMan=null;f.go(g.mx,g.mz0,clamp(730/Math.max(1,g.mz),72,homeD()),Math.PI,.62)
  }
  mapOrigin=null
 }
 function choose(ids,add=false){
  if(g.lab)return;
  ground(false);cancelSupport();
  ids=ids.filter(i=>g.s.u[i]?.t===g.team&&!g.s.u[i].out);
  if(!ids.length)return toast('所选分队已退出');
  g.selected=add?Array.from(new Set([...g.selected,...ids])):ids;g.mode='';
  g.group=g.s.u[ids[0]].group;
  if(ids.length===1)lesson.notify('unit');
 }
 function pickGroup(i,add=false){
  if(g.lab||i>=(g.s.rules.groupsPerWing||g.s.rules.brigades)*g.s.rules.armies)return;
  const ids=g.s.u.filter(u=>u.group===i&&u.t===g.team&&!u.out).map(u=>u.i);
  choose(ids,add)
 }
 function pickArmy(i,add=false){
  if(g.lab||i>=g.s.rules.armies)return;
  const ids=g.s.u.filter(u=>u.army===i&&u.t===g.team&&!u.out).map(u=>u.i);
  choose(ids,add);if(ids.length)lesson.notify('group')
 }
 function groupId(j){return g.s.u.filter(u=>u.t===g.team&&u.group===g.group)[j]?.i}
 function cycleBrigade(){
  if(g.lab||g.s.rules.brigades===1)return;
  const b=g.s.rules.groupsPerWing||g.s.rules.brigades,base=Math.floor(g.group/b)*b;
  const next=base+(g.group-base+1)%b;
  if(g.s.u.some(u=>u.t===g.team&&u.group===next&&!u.out))pickGroup(next);
  else toast('该连已退出演习')
 }
 function automation(enabled){
  g.auto=enabled;
  const t=g.team,rec=replayRec;
  const note=at=>{if(!replayPlay&&!g.room)rec.orders.push({at,t,auto:enabled})};
  if(channel.active&&!g.lab){channel.auto(enabled,m=>note(m.at));return}
  setAutonomy(live,t,enabled);
  if(!g.lab)note(live.time)
 }
 function replayEvent(e){
  if(typeof e.auto==='boolean')automation(e.auto);
  else B.order(live,e.t,e.o)
 }
 function take(){if(g.auto){automation(false);toast((g.team?'红':'蓝')+'方已交由你指挥')}}
 let seq=0;
 const confirmations=new Map();
 function notify(mode){
  if(['move','push','assign'].includes(mode))lesson.notify('order');
  else if(mode==='stance'||mode==='plan')lesson.notify(mode)
 }
 function issue(mode,p={},enemy=-1,queue=false){
   if(g.lab||g.s.win>=0)return;
   if(replayPlay)return toast('回放中可切换视角和倍速');
   if(g.room&&!g.room.ready)return toast('等待双方上线');
   if(g.room&&g.planning&&g.room.prepared[g.team])return toast('请先取消准备，再调整部署');
   if(g.s.battle){
    if(['move','push','air','build','artillery','breach'].includes(mode)&&p.x!=null&&!mapPoint(g.s.rules,p.x,p.z))return toast('请选择校区范围内的地面');
    if(mode==='assign'&&p.kind==='zone'&&(!frontIds(g.s.battle.phase).includes(p.zone)||g.s.zones[p.zone]?.secured))return toast('该目标未开放或已稳固')
   }
   if(mode!=='air'&&mode!=='rush'&&g.air>=0)ground();
   if(mode!=='artillery'&&mode!=='build'&&mode!=='infil'&&mode!=='work'&&mode!=='air'&&mode!=='rush'&&!g.selected.length)return toast('先选择己方编队');
   const o={mode,...(mode==='build'&&!g.selected.length?{autoPick:true}:{}),ids:((mode==='build'||mode==='infil'||mode==='artillery')&&!g.selected.length)||mode==='work'||mode==='air'||mode==='rush'?[offset()]:g.selected,air:p.air,action:p.action,front:p.front,x:p.x,y:p.y,z:p.z,...(mode==='breach'&&p.fort!=null?{fort:p.fort}:{}),x2:p.x2,z2:p.z2,kind:p.kind,zone:p.zone,formation:g.formation,stance:p.stance,first:p.first,second:p.second,trigger:p.trigger,until:p.until,round:p.round,enemy,queue};
   if(g.room){if(socket?.readyState!==1)return toast('连接中断');confirmations.set(++seq,mode);socket.send(JSON.stringify({type:'order',id:seq,o}));g.mode='';return}
   if(channel.active){
    const request=structuredClone(o);g.mode='';
    channel.order(request,m=>confirmSolo(request,m.count,m.at,true));
    return
   }
   const count=B.order(live,g.team,o);sync();return confirmSolo(o,count,live.time,false)
 }
 function confirmSolo(o,count,at,asyncReply){
   const {mode,queue}=o,p=o;
   if(!count)return toast(mode==='build'?'无法开工 · 检查步兵、通路、空地和物资':mode==='infil'?'目标已控制、锁定或无可用步兵':mode==='work'?'施工未执行，请检查控制权、步兵、物资和数量上限':mode==='artillery'?'配属炮兵装填中或落点越界':mode==='smoke'?'烟幕冷却中，稍后再试':mode==='line'?'这条线没有可用位置，已保留原令':mode==='op'?'可用兵力已变动，已保留原令':mode==='air'?'未能改派 · 检查整备状态、目标或地图边界':mode==='deploy'?'请在己方虚线区内选择可通行、无占用的地面':mode==='breach'?'未能破障 · 检查射程与遮挡，已保留原令':'指令未执行 · 检查障碍、道路宽度或目标状态');
   if(!replayPlay)replayRec.orders.push({at,t:g.lab?saved.g.team:g.team,o:structuredClone(o)});
   if(g.lab)return;
   if(!g.s.battle)take();
   if(!asyncReply)g.mode='';
   notify(mode);audio.playOrder(mode==='artillery'?'alert':mode==='smoke'?'smoke':mode==='target'?'target':'order');
   if(mode==='build'&&g.mode!=='site')g.ghost=null;
   if(mode==='build')return toast(p.kind==='remove'?'已撤销工程':p.kind==='resume'?'已派接替班':'已派步兵施工'+(g.planning?' · 按空格开演':''));
   if(mode==='infil')return toast(p.action==='cancel'?'已取消渗透':'信标接入任务已下达');
   if(mode==='work')return toast(p.kind==='remove'?'已撤销工程':'已下达施工令 · '+LETTERS[p.zone]);
   if(mode==='artillery')return toast(p.kind==='smoke'?'远程烟幕弹幕已发射 · 2.2 秒后展开':'155mm 榴弹急袭已发射 · 3.2 秒后着弹',2200);
   if(mode==='smoke')return toast(count+' 队已施放烟幕 · 遮断直瞄 14 秒',1800);
   if(mode==='front'&&g.s.battle)return toast((p.front===-1?'分区调度':'指定目标')+' · '+count+' 队，后续梯队进场后执行',2800);
   if(mode==='front'&&chapters[g.s.rules.chapter])return toast(chapters[g.s.rules.chapter].goal,3200);
   if(mode==='front')return toast(count+' 队 · '+(p.front<0?'各连分线推进':['西','中','东'][p.front]+'线增援已出发')+(g.planning?' · 按空格开演':''),2000);
   if(mode==='air'){
    const to=p.zone??zoneAt(g.s,p.x,p.z);
    const msg={return:'返航',quiet:g.s.air[p.air].quiet?'只侦察':'自动对地',hunt:'对地支援',drop:'投弹 · '+where(g.s,to),patrol:'巡查区已更新'};
    return toast(airNames[p.air]+' · '+msg[p.action]+(g.planning?' · 按空格开演':''),1600)
   }
   if(mode==='rush')return toast(p.action==='land'?'本轮已加快地面补员':'本轮已加快飞机整备');
   if(mode==='line')return toast('划线'+(p.action==='push'?'推进':'机动')+' · '+count+' / '+g.selected.length+' 队受命'+(queue?' · 已追加':'')+(count<g.selected.length?' · 未受命部队保留原令':''));
   if(mode==='defense')return toast(count+' 辆支援车 · '+(p.action==='guard'?'专职防空，暂停对地射击':'恢复自动防空与对地射击'));
   if(mode==='op')return toast(count+' 队'+(p.action==='relief'?'增援 '+LETTERS[p.zone]+' · 90 秒后归建':p.action==='send'?'临时增援 '+LETTERS[p.zone]+' · 本轮结束归建':'已恢复原任务'));
   const task=p.kind==='focus'?'随计分点转移':p.kind==='reserve'?'转入预备，原地待命':(p.kind==='rally'?'集结至 ':'持续驻控 ')+LETTERS[p.zone];
   const label=({stance:stanceName[p.stance],plan:'两阶段计划已签发',advance:'执行第二阶段',unplan:'计划已解除，保留当前任务',assign:task,deploy:'已调整出发位置',cancel:'已撤销任务，原地待命',breach:'已指定破障目标',move:'机动至所选地点',push:'推进，遇敌交战',hold:'原地驻守',target:'指定目标，视线阻断时停火',return:'撤回出发点',safe:'射击许可已切换'})[mode];
   toast(count+(count<o.ids.length?'/'+o.ids.length:'')+' 队 · '+label+(queue?' · 追加路径':''),1600)
 }
 let lastSavedAt=0,autoSaving=false,autoWarning=false;
 const canLoad=()=>!g.lab&&!g.room&&!replayPlay;
 const canSave=()=>canLoad()&&g.s.win===-1&&!g.showcase;
 function saveUI(){
  const {x,z,d,angle,tilt,follow}=r;
  return {big:g.big,mx:g.mx,mz0:g.mz0,mz:g.mz,selected:g.selected.slice(),planning:g.planning,group:g.group,formation:g.formation,custom:g.custom,weather:g.weather,watchMan:g.watchMan,camera:{x,z,d,angle,tilt,follow}}
 }
 async function saveSlot(slot){
  if(!canSave())throw Error('当前对局无法保存');
  const rec=replayRec;
  const world=channel.active?await channel.save():checkpoint(B,live,g.team,g.auto);
  if(disposed||rec!==replayRec||!canSave())throw Error('对局已切换');
  return saveGame({world,rec,ui:saveUI()},slot)
 }
 function autoSave(){
  if(!canSave()||dialog||g.paused||!g.s.battle||autoSaving||autoWarning||g.s.time-lastSavedAt<180)return;
  lastSavedAt=g.s.time;autoSaving=true;
  saveSlot('auto').then(ok=>{if(ok)g.lastSave=performance.now()}).catch(()=>{
   if(!disposed){autoWarning=true;toast('自动存档未完成 · 请检查浏览器存储权限和剩余空间',4500)}
  }).finally(()=>{autoSaving=false})
 }
 function loadSlot(game){
  const {world,rec,ui:savedUI={}}=game;
  if(disposed||!canLoad())return;
  const state=resumeCheckpoint(B,world);
  const display=B.perspective(state,world.team);
  channel.stop();lesson.end();tour.end();replayPlay=null;saved=null;
  live=state;replayRec=rec;
  Object.assign(g,{s:display,team:world.team,exercise:rec.config.exercise,doctrine:rec.config.doctrine,room:null,paused:true,planning:!!savedUI.planning,auto:!!world.auto,lab:false,rate:1,reach:false});
  formationStart();
  for(const k of ['big','mx','mz0','mz','group','formation','custom','weather','watchMan'])if(savedUI[k]!=null)g[k]=savedUI[k];
  const selected=savedUI.selected?.filter(i=>display.u[i]?.t===g.team);
  if(selected?.length)g.selected=selected;
  const c=savedUI.camera;
  if(c)f.go(c.x,c.z,c.d,c.angle,c.tilt,c.follow);
  lastSavedAt=live.time;last=performance.now();
  if(live.battle)channel.start(rec.config,world);
  toast('已恢复本局 · 按空格继续',4000)
 }
 function showSystem(){
  if(g.overview||dialog||g.editing)return;
  desk.close();
  systemMenu(g,{modal,close,action,canLoad,canSave,review:echo.ready,save:saveSlot,read:async slot=>loadSlot(await loadGame(slot))})
 }
 function formationStart(){
  lastSavedAt=0;autoWarning=false;
  recentSubjects.length=0;desk.close();echo.reset();audio.reset();hoi.reset?.();g.watchMan=null;nextRadar=0;next3D=0;
  hud.resetRadar();drawHQ.editor.close();reports.reset();g.starting=null;confirmations.clear();perf?.reset();
  mapOrigin=null;returnMap=null;g.frameMap13=null;
  g.custom={};g.quickStrike=false;g.ghost=null;g.pointer=null;g.coverage=false;g.air=-1;g.selected=Array.from({length:4*g.s.rules.brigades},(_,i)=>offset()+i);g.group=0;g.formation='auto';g.mode='';g.drag=null;
  g.mx=campus()?0:-600;g.mz0=campus()?-160:-140;g.mz=1;wide();g.big=innerWidth<=740;previous=null;acc=0;held={};close()
 }
 function reset(cfg=(!g.room&&!g.lab&&replayRec.config.entry==='campaign13'?replayRec.config:{...g.s.rules,team:g.team,doctrine:g.doctrine,exercise:g.exercise})){
  tour.end();lesson.end();replayPlay=null;
  if(cfg.entry==='resume13')return loadSlot(cfg.resume);
  const cleanCfg={...cfg,doctrine:cfg.doctrine||g.doctrine||'balanced',exercise:cfg.exercise||g.exercise||'standard'};
  live=B.init(cleanCfg);
  replayRec={version:13,config:cleanCfg,orders:[]};
  Object.assign(g,{team:cleanCfg.team,doctrine:cleanCfg.doctrine,exercise:cleanCfg.exercise,s:B.perspective(live,cleanCfg.team),room:null,auto:false,paused:true,planning:true,lab:false,rate:1,reach:false});
  saved=null;formationStart();$('toast').hidden=true;
  if(live.battle&&!['room','join','host'].includes(cfg.entry))channel.start(cleanCfg);
  else channel.stop();
  const c=chapters[g.s.rules.chapter];
  if(c)g.big=true;
  if(c&&!campaignBrief(cleanCfg,g.s,{modal,close,setup,action,reset})){
   modal('story','<h2>雨过五山　/　'+c.part+' · '+c.name+'</h2><p>'+c.dispatch+'</p><div class="r9dispatch"><b>'+c.goal+'</b><p>时限 '+c.limit/60+' 分钟　｜　我方 '+headcount(g.s.rules)+' 人　｜　低于 35% 失败</p><p>'+c.tip+'</p></div><button id="storyGo" class="primary">展开开战</button><button id="back">自行部署</button><button id="storyHome">返回备战</button>');
   $('storyGo').onclick=()=>{close();action('front');action('pause')};$('back').onclick=close;$('storyHome').onclick=()=>{close();setup()}
  }
  if(g.s.battle&&(cfg.entry==='siege'||cfg.entry==null)){
   g.big=true;
   const r=g.s.rules,long=r.pace==='realism';
   centerLine(g.s);
   if(g.team){const h=g.s.u[g.s.rules.size].home;g.mx=h[0]-70;g.mz0=h[1];g.mz=3.6}
   modal('siege',siegeBrief(g.s,g.team));
   $('back').onclick=close;$('siegeGo').onclick=()=>{close();centerLine(g.s);action('auto')};
   $('allSectors').onclick=showOverview;
   for(const [id,pace] of [['paceQuick','quick'],['paceLong','realism']])$(id).onclick=()=>reset({...cfg,pace,size:pace==='quick'?60:156,entry:'siege'});
   $('reverseSide').onclick=()=>reset({...cfg,entry:'siege',team:1-g.team})
  }
  if(cfg.entry==='demo')action('auto');
  if(cfg.entry==='front'&&g.s.battle){
   centerLine(g.s);g.big=true;action('auto')
  }
  if(!g.s.battle&&(cfg.entry==='front'||cfg.entry==='joint')&&hasLines(g.s.rules)){
   action('front');
   for(let k=0;k<(cfg.entry==='joint'?2:3);k++)issue('air',{...g.s.zones[k*3+1],air:k,action:'patrol'});
   pickArmy(0);
   if(cfg.entry==='joint'){
    issue('air',{air:0,action:'hunt',...g.s.zones[g.team?0:2]});
    action('defense');airPick(0,false);action('x2');if(g.planning)action('pause');
    toast('空地协同 · 直升机已出发 · M 观察全校 · 7 切换战机',4700)
   }else{
   action('x1');if(g.planning)action('pause');
   g.big=true;
   toast('全军 '+g.s.rules.size+' 队已沿战线展开 · 点营卡选部队 · J 看前线',3800)
   }
  }
  if(cfg.entry==='strike'&&campus()){
   airPick(2,false);
   launchDrop(cfg.team?6:7);
   action('auto');
   toast('F-16C 投弹演示 · 释放后自动跟拍 · M 查看全校',2400)
  }
  if(cfg.entry==='air'&&campus()){
   for(let k=0;k<3;k++)issue('air',{...g.s.zones[k*3+1],air:k,action:'patrol'});
   action('auto');airPick(clamp((Number(url.get('air'))||1)-1,0,2)|0,false);
   toast('5 / 6 / 7 切换飞机 · M 派遣巡查 · Tab 隐藏界面',4500)
  }
  if(cfg.entry==='tour')tour.run();
  if(cfg.entry==='play'&&campus()&&url.has('buildings')){
   g.big=false;f.go(-492,195,174,.59,.19);
   toast('滚轮调整距离 · M 打开全校地图 · 空格开始演习',3700)
  }
  if(url.has('map')||cfg.entry==='qa')g.big=true;
  if(cfg.entry==='lab')lab();
  if(cfg.entry==='breach')demoBreak();
  if(cfg.entry==='tutorial')lesson.start();
  if(['room','join','host'].includes(cfg.entry))rooms();
  const ticket=roomsEnabled()&&savedSeat();
  if(cfg.entry==='host'&&!ticket)connect({type:'create',config:g.s.rules});
  if(cfg.entry==='join'&&ticket?.code!==url.get('join')&&/^\d{6}$/.test(url.get('join')))connect({type:'join',code:url.get('join')})
 }
 async function setup(){
  if(g.room)return rooms();
  if(g.lab)lab();if(g.cinema)cinema(false);
  lesson.end();held={};g.drag=null;dialog='setup';
  const cfg=await resolveGameMenu(()=>menu({...g.s.rules,team:g.team,doctrine:g.doctrine},true));
  if(disposed)return;if(cfg.entry==='back')return close();
  reset(cfg)
 }
 function testcase(name){
  hud.resetRadar();previous=null;g.breakRun=null;g.case=name;g.big=false;g.s=B.init();
  let a=g.s.u[1],e=g.s.u[5],wall=name==='wall';
  for(let u of g.s.u){u.safe=true;if(u!==a&&u!==e)u.dead=1e6}
  Object.assign(e,wall?{x:-672,z:-53}:{x:-608,z:-130});
  a.gun=Math.atan2(e.x-a.x,e.z-a.z);a.yaw=a.gun;e.yaw=e.gun=a.yaw+Math.PI;
  a.lock=e.i;a.mode='target';g.selected=[1];g.reach=false;
  if(wall)f.go(-670,-101,139,.26,.14);else f.go(-640,-130,83,Math.PI,.47);
  B.log(g.s,wall?'已放置隔楼目标':'已放置同路目标')
 }
 function lab(){
  if(g.room)return;
  if(g.cinema)cinema(false);lesson.end();
  if(g.lab){hud.resetRadar();previous=null;const q=g.quality;Object.assign(g,saved.g,{quality:q,breakRun:null});Object.assign(r,saved.r);saved=null;acc=0;return}
  saved={g:{...g},r:{...r}};g.lab=true;g.team=0;g.group=0;g.planning=false;g.paused=false;g.auto=false;g.rate=1;g.mode='';testcase('wall')
 }
 function demoBreak(){
  if(g.room)return;
  if(!g.lab)lab();else testcase('wall');
  const [x,y,z]=B.trace(g.s.u[1],g.s.u[5],g.s).end;
  f.go(x,z-.27,13.5,-.27,.155);
  g.breakRun={next:.8,count:0};g.case='demoBreak'
 }
 function action(id){
  if(id==='control'){
   if(g.room||g.lab||replayPlay)return;
   automation(!g.auto);
   return toast(g.auto?(g.planning?'开战后自动协同 · 可随时改派':'自动协同已开启'):'手动指挥 · 已下达的命令保留',1900)
  }
  if(id==='patrol13'&&g.air>=0){
   if(g.mode==='patrol')return cancelSupport();
   g.mode='patrol';g.pointer=null;return
  }
  if(id==='system13')return showSystem();
  if(id==='echo13')return echo.open();
  if(id==='fullMap')return liveMap();
  if(id==='overview')return showOverview();
  if(id==='fieldShot')return fieldShot();
  if(id==='front'){
   if(!hasLines(g.s.rules)||g.lab)return;
   action('all');return issue('front',{front:-1})
  }
  if(id==='landRush'||id==='airRush'){
   const r=g.s.logistics;
   if(!r||r.spent||g.planning)return;
   return issue('rush',{round:r.turn,air:r.air,action:id==='airRush'?'air':'land'})
  }
  if(id==='defense'){
   if(!campus())return;
   const list=g.selected.map(i=>g.s.u[i]).filter(u=>u?.k===3&&!u.dead);
   if(!list.length)return toast('请选择包含支援车的分队 · 步兵会自动近距防空');
   g.coverage=true;
   return issue('defense',{action:list.every(u=>u.aa)?'auto':'guard'})
  }
  if(id==='coverage'){g.coverage=!g.coverage;return}
  if(id==='raidNotice'){
   const h=g.s.raids.find(r=>!r.done&&r.t!==g.team)||g.s.raids.find(r=>!r.done)||g.s.raids.find(r=>g.s.time<=r.until+2.6);
   if(!h)return;
   g.mx=h.end[0];g.mz0=h.end[2];g.mz=4.5;g.big=true;g.mode='';return
  }
  if(id==='op'){
   const w=objective(g.s.rules,g.s.time);if(!w||g.lab)return;
   const take=g.selected.filter(i=>!g.s.u[i]?.out&&!g.s.plans[i]);
   if(!take.length)return toast('请改选未签发两阶段计划的部队');
   return issue('op',{action:take.every(i=>g.s.tasks[i]?.until)?'recall':'send',zone:w.zone,until:w.end})
  }
  if(id==='silent'&&g.air>=0&&g.air!==2)return issue('air',{air:g.air,action:'quiet'});
  if(id==='airDrop')return armDrop();
  if(id==='airToggle')return g.air>=0?ground():airPick(0);
  if(id==='ground')return ground();
  if(id==='airRoute')return airPick(Math.max(0,g.air),true);
  if(id==='airHome'||id==='return'&&g.air>=0)return issue('air',{air:g.air,action:'return'});
  if(id==='airFollow'||id==='follow'&&g.air>=0)return airFocus();
  if(g.air>=0&&['move','push','target','breach','all','hold','stance','journal','deploy','plan','tutorial','lab','formation','safe'].includes(id))ground();
  if(id==='sound'){g.muted=!g.muted;audio.setMuted(g.muted);if(!g.muted)audio.unlock();return toast(g.muted?'战场音效已静音':'战场音效已开启',1200)}
  if(id==='smoke')return issue('smoke');
  if(id==='cinema')return cinema(!g.cinema);
  if(id==='quality'){g.quality=({auto:'high',high:'low',low:'auto'})[g.quality];return}
  if(id==='journal')return reports.toggle();
  if(id==='tutorial'&&g.s.battle)return guide();
  if(id==='tutorial'){reports.close();if(g.lab)lab();return lesson.start()}
  if(id==='demoBreak')return demoBreak();
  if(id==='follow'||id==='map'||id==='wide')lesson.notify(id);
  if(id==='lab'||id==='leaveLab')return lab();
  if(id==='wall'||id==='street')return testcase(id);
  if(id==='shoot'){
   if(g.breakRun)return toast('连续试射中');
   let a=g.s.u[1],e=g.s.u[5];if(e.dead)return testcase(g.case);
   if(g.s.fx.some(h=>!h.done))return;
   a.cd=0;B.fire(g.s,a,e,true);return
  }
  if(id==='in'||id==='out'){const m=id==='in'?.72:1/.72;if(g.big)return zoomMap(m);return zoomField(m)}
  if(id==='north'){f.stopZoom();r.angle=Math.PI;r.tracking=false;return}
  if(id==='follow')return g.selected.some(i=>g.s.u[i]&&!g.s.u[i].out&&!g.s.u[i].dead)?focus():toast('请先选择在场分队');
  if(id==='wide')return wide(null,null,null,true);
  if(id==='orient')return orient();
  if(id==='map'||id==='expand')return toggle();
  if(id==='reach'){g.reach=!g.reach;return}
  if(id==='min'){$('details').hidden=!$('details').hidden;$('min').textContent=$('details').hidden?'+':'−';return}
  if(id==='help')return guide();
  if(id==='lobby')return setup();
  if(g.lab)return;
  if(id==='room'&&roomsEnabled())return rooms();
  if(id==='brigade')return cycleBrigade();
  if(id==='plan'&&g.s.battle)return toast('突破战自动转区 · 点当前目标单独派遣');
  if(id==='plan'){if(!g.big&&!g.commandView)g.big=true;held={};return drawHQ.editor.open()}
  if(id==='formation'){
   g.formation=({auto:'line',line:'column',column:'auto'})[g.formation];
   return toast('下一条机动命令 · '+({auto:'自动队形',line:'横列队形',column:'纵列队形'})[g.formation])
  }
  if(id==='deploy'){
   if(!g.planning)return toast('布阵只在开演前开放');
   if(g.selected.length!==1)return toast('先单选一支分队，再按 B 布阵');
   if(g.room?.prepared[g.team])return toast('请先取消准备');
   g.big=true;g.mode=g.mode==='deploy'?'':'deploy';return
  }
  if(!g.lab&&['move','push','target'].includes(id)&&!g.selected.some(i=>g.s.u[i]&&!g.s.u[i].out&&!g.s.u[i].dead))return toast('选择已入场的分队后再下令');
  if(['move','push','target','breach'].includes(id)&&g.mode&&id!==g.mode)cancelSupport();
  if(['x1','x2','x4'].includes(id)&&!g.room&&!g.lab&&g.s.rules.pace!=='realism'&&hoi.isEnabled()){
   g.rate=+id[1];return
  }
  if(['pause','auto','x1','x2','x4'].includes(id)){
   if(g.s.rules.pace==='realism'&&(id==='x2'||id==='x4'))return toast('拟真模式锁定实时 1×');
   if(g.room){
    if(id==='pause'&&g.planning&&socket?.readyState===1){socket.send(JSON.stringify({type:'ready',value:!g.room.prepared[g.team]}));lesson.notify('pause')}
    return
   }
   if(g.paused&&busyPlanning()){g.starting=id;return}
   g.starting=null;g.planning=false;if(g.mode==='deploy')g.mode='';
   if(id==='pause'){g.paused=!g.paused;lesson.notify('pause');return}
   g.paused=false;
   if(id==='auto'){
    if(g.auto)return take();
    automation(true);g.mode='';if(g.s.battle)toast('自动协同已开启 · 手动改派只影响接令分队',2400);return
   }
   g.rate=+id[1];return
  }
  if(id==='pickReserve'){
   const ids=g.s.u.filter(u=>u.t===g.team&&!u.out&&g.s.tasks[u.i]?.kind==='reserve'&&!g.s.tasks[u.i]?.guard).map(u=>u.i);
   return ids.length?choose(ids):toast('尚未指定预备队')
  }
  if(id==='all')return choose(g.s.u.filter(u=>u.t===g.team&&!u.out).map(u=>u.i));
  if(id==='breach'&&g.mode!=='breach'){
   const ready=u=>canClear(u,g.team);
   if(!g.selected.some(i=>ready(g.s.u[i]))){
    const c=g.big?{x:g.mx,z:g.mz0}:r;
    const u=g.s.u.filter(ready).sort((v,w)=>dist(v,c)-dist(w,c))[0];
    if(!u)return toast('尚无可破障的车辆 · 等待坦克到场，或选支援车按 Y 解除专职防空',3800);
    choose([u.i]);if(g.big){g.mx=u.x;g.mz0=u.z;g.mz=Math.max(4,g.mz)}else wide(u.x,u.z,102);
    toast('已选'+(u.k===1?'坦克':'支援车')+' · 点击障碍下令，右键取消',3000)
   }else toast(g.big?'点金色障碍标记 · 虚线为射程 · 右键取消':'点沙袋、路障或外墙 · M 打开地图 · 右键取消',2600)
  }
  if(['move','push','target','breach'].includes(id))g.mode=g.mode===id?'':id;
  if(['return','hold','safe'].includes(id))issue(id)
 }
 for(let k=0;k<3;k++)$('flight'+k).onclick=()=>airPick(k);
 for(let id of ['system13','sound','smoke','raidNotice','silent','coverage','defense','airDrop','airToggle','ground','airRoute','airHome','airFollow','lobby','formation','cinema','quality','tutorial','demoBreak','breach','in','out','north','help','room','pause','auto','follow','lab','leaveLab','shoot','wall','street','wide','map','expand','min','reach','safe','all','move','push','target','return','hold','x1','x2','x4'])$(id).onclick=()=>action(id);
  $('auto').onclick=()=>action(hoi.isEnabled()?'control':'auto');
 Array.from($('chips').children).forEach((el,i)=>el.onclick=()=>{let z=g.s.zones[i];if(z){if(g.mode==='drop')return launchDrop(i);if(g.mode==='hunt')return issue('air',{...z,air:g.air,action:'hunt'});if(g.air>=0)issue('air',{...z,air:g.air,action:'patrol'});else wide(z.x,z.z,campus()?164:84)}});
 $('brigade').onclick=cycleBrigade;
 Array.from($('groups').children).forEach((el,i)=>el.onclick=e=>pickArmy(i,e.shiftKey));
 Array.from($('roster').children).forEach((el,i)=>{
  el.onclick=e=>choose([groupId(i)],e.shiftKey);el.ondblclick=()=>focus(groupId(i))
 });
 function guide(){
  if(g.lab||g.tutorial||!hoi.isEnabled())return manual();
  desk.close();fieldGuide(g,{modal,close,action,manual,review:echo.ready})
 }
 function manual(){
  const r=g.s.rules;
  const real=r.field==='campus'&&r.mode==='control'&&r.exercise==='real';
  const story=chapters[r.chapter];const mission=g.s.battle?'突破战沿西向东推进。每点夺取后稳固 '+r.holdTime+' 秒，争夺暂停，失守清零。每段全数稳固，增援入口前移。最后夺取 I 启林南操场。红方拖满单段时限即胜。':story?story.goal+'。'+story.tip:real?'无补员。稳控 7 处据点连续 20 秒，或开局 15 秒后令对方在场兵力不足 35% 即胜。争夺中、暂停中的据点不计。到时按有效控点数和在场比例裁决。':{control:g.s.zones.length+' 处据点各每秒积 1 分，有争夺时暂停计分，先得 '+r.target+' 分获胜。',rotate:'只有高亮的据点计分，每 '+r.rotation+' 秒轮换一次，先得 '+r.target+' 分获胜。',eliminate:'无补员。令对方分队全部退出或到时击退数领先即胜。'}[r.mode];
  if(g.s.battle){
   modal('help','<h2>向东突破　/　指挥手册</h2><p>'+mission+'</p><div class="r9dispatch"><b>选部队　→　派任务　→　查看前线</b><p>点营卡，或从「部队详情」选连、排或班。Shift 框选，A 全选，U 下达一次全军分线令。左键查看，右键派遣，或点击底栏的目标命令，右键点空地机动，按 E 后点地面推进。右键拖出阵线。</p><p>空格开始或暂停。M 切换地图和三维，F 跟随，滚轮缩放，K 定位。联机时双方确认部署后开战。</p></div><p>点击「轰炸」后在本区内点地面，无需选择飞机。点「工事」选类型，R 旋转，左键放置。在场步兵抵达后开始施工，工兵更快。选步兵点「更多 → 渗透信标」再选敌方目标。到场且未暴露 8 秒可接入。</p><p>O 看推进全图。单机按 F7 看最近 16 秒，F8 打开系统。每损失一名蓝方地面人员扣一票，耗尽即败。蓝方突破后从新入口调入后备，最多追加 '+(r.pace==='realism'?36:8)+' 个已退场步兵班。蓝方后备耗尽且不足 '+(r.pace==='realism'?15:5)+' 人持续 60 秒，未在稳固目标时判负。</p><button id="back" class="primary">返回</button>');
   $('back').onclick=close;return
  }
  modal('help','<h2>五山兵棋　/　总指挥手册</h2><p>'+mission+' 每局最多 '+r.limit/60+' 分钟。'+(real?'积分只供复盘。':'积分相同时依次比较击退数和在场分队数。')+(r.stock&&!g.s.battle?'本方有 '+r.stock+' 次补员，分队退出后 17 秒返回。':'')+'</p><p>F7 回看最近的交战，F8 暂停并打开系统菜单。按 M 切换指挥图。Z、X、C 选营或连，J 前线镜头，1–4 选班或车组，A 全军。Shift 加选或框选。开演前单选分队按 B，点己方部署区调整出发位置。空格开始或暂停，联机需双方准备。</p><p>全校争夺按 U 下令全军分线推进。选连后点某线「增援」将接替该线任务，单独下令可退出。每条线从己方起点每多连一处无争夺据点，额外 +0.5 分/秒。</p><p>全校争夺每 100 秒有一次限时加分，最后 30 秒控制目标每秒额外 +2。按 O 派所选部队临时增援，再按 O 撤回。已签发计划的分队自动跳过。每轮有一次保障机会，可为最多 4 支待补分队缩短 10 秒，或让等待最久的飞机提前 20 秒整备。不增加补员次数，未用机会不累计。Shift 加 8、9、0 保存当前编组，单按数字召回选择。按 N 打开战报，点选一条上报即可定位到己方分队。按 L 编排两阶段计划。触发条件可选指定时刻、我方占点或手动下令。侦察分队遇敌会停车并上报，固守就近警戒。补员继承任务。预备队原地待命，按 P 可全部选中重新指派。右键机动。选择多队后在态势图按住右键拖出阵线，青点表示可用位置，橙点表示受阻。按 E 后点地面推进，D 换队形，Shift 追加路径。临时调动会替换持续任务。</p><p>在态势图双击空地进入三维，F 跟随，V 俯瞰全图，K 定位选中部队，Tab 隐藏界面。滚轮缩放，右键拖动旋转，中键或方向键平移。只能点选可见对手。按 G 后点墙面可试射，装甲和支援车可造成局部破损。</p><p>全校模式按 5、6、7 选直-20、UH-1H、F-16C。M 展开态势图，右键地图派遣巡查。F 跟随飞机，R 返航，Esc 返回地面指挥。战机按 B 点地图任意位置投弹，Shift 点击保留态势图。直升机按 B 选择支援位置或可见目标，Y 切换只侦察。选中支援车后按 Y 切换专职防空，I 显示防空圈。专职防空会停止对地射击。4.5 秒预警，离开警示圈或利用遮挡可规避。补给 75 秒。飞机不占点，也不参与地面淘汰。机体来自 FeiYi-od 的《飞越五山》。</p><p>《游历五山》三维场景 · 地图数据 © OpenStreetMap 贡献者　'+(session?'':'<a style="color:#9fe7ff" href="/NOTICE.txt" target="_blank" rel="noopener">素材署名</a>')+'</p><button id="back" class="primary">返回</button>'+(!g.room&&!g.lab?'<button id="again">重新开局</button>':''));
  $('back').onclick=close;if($('again'))$('again').onclick=()=>reset();
 }
 let retry,until=0;
 function leave(msg){
  forgetSeat();clearTimeout(retry);until=0;const old=socket;socket=null;if(old?.readyState===1)old.send(JSON.stringify({type:'leave'}));old?.close();reset();if(msg)toast(msg,4200)
 }
 function connect(req){
  clearTimeout(retry);
  const prev=socket,ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/room');
  prev?.close();
  g.ping=undefined;confirmations.clear();
  const decode=roomClient(ws,ms=>g.ping=ms,perf?.addBytes);
  ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({...req,doctrine:g.doctrine,protocol:4}))};
  ws.onmessage=e=>{
   if(ws!==socket)return;const m=decode(e.data);if(!m)return;
   if(m.type==='error'){
    if(!g.room){if(req.type==='resume'){forgetSeat();$('resumeMatch')?.remove()}socket=null;ws.close();if($('error'))$('error').textContent=m.message;else toast(m.message);return}
    if(req.type==='resume'&&until)return leave(m.message);
    toast(m.message);return
   }
   if(m.type==='ack'){if(m.count)notify(confirmations.get(m.id));confirmations.delete(m.id);return toast(m.message)}
   if(m.type!=='state')return;
   if(m.s?.battle&&(m.s.zones?.length!==9||m.s.zones[8]?.name!=='启林南操场')){
    return leave('联机主机仍在运行旧版攻防。请使用 R13 包的「启动局域网联机」开房。单机不受影响。')
   }
   until=0;
   const init=!g.room,was=g.room?.phase,newRound=g.s.win>=0&&m.s.win<0||was!=='waiting'&&m.phase==='waiting';
   const {s,...meta}=m;if(init)channel.stop();publish(s);
   Object.assign(g,{room:meta,team:m.team,exercise:s.rules.exercise,doctrine:s.doctrines?.[m.team]||'balanced',rate:1,planning:m.phase==='planning',paused:m.phase!=='running',auto:false});
   if(init||newRound){forgetSeat();formationStart();if(s.battle){g.big=true;centerLine(s)}}
   if(m.phase==='waiting'&&(init||newRound))rooms();
   if(m.phase==='paused'&&was!=='paused')toast('连接中断 · 已暂停，等待恢复',4500);
   if(m.ready&&(!was||['waiting','paused'].includes(was))){
    if(dialog==='room')close();toast((g.team?'红':'蓝')+'方就绪 · '+(g.planning?'双方准备后开始':'联机已恢复'))
   }
   if(m.phase==='running'&&was==='planning'){g.mode='';toast('双方部署完毕 · 军演开始')}
  };
  ws.onclose=e=>{
   if(ws!==socket)return;socket=null;
   if(!g.room){if($('error'))$('error').textContent='未能连接房间服务';return}
   if(e.code===1000||e.code===4001)return leave('房间连接已结束');
   if(!until)until=Date.now()+60000;
   if(Date.now()>=until)return leave('恢复连接超时');
   g.room.phase='paused';g.room.ready=false;g.paused=true;g.planning=false;
   toast('连接中断，正在恢复对局…');
   retry=setTimeout(()=>{if(g.room)connect({type:'resume',code:g.room.code,token:g.room.token})},1300)
  }
 }
 function rooms(){
  if(g.room){
   modal('room','<h2>'+({running:'双方在线',waiting:'等待红方加入',planning:'双方部署中',paused:'等待恢复连接',finished:'军演结束'})[g.room.phase]+'</h2><p>房间号</p><h1>'+g.room.code+'</h1><p>另一位玩家打开同一服务地址，点「联机对战」输入房间号。双方都确认部署后开始。</p><button class="primary" id="back">返回战场</button><button id="leave">退出房间</button>');
   $('back').onclick=close;$('leave').onclick=()=>leave();return
  }
  const ticket=savedSeat();
  const offer=ticket?'<button id="resumeMatch" class="primary">恢复 '+(ticket.team?'红':'蓝')+'方席位　'+ticket.code+'</button>':'';
  modal('room','<h2>双人演习</h2>'+offer+'<p>房主指挥蓝方，加入者指挥红方。每方 '+g.s.rules.armies+' 个营，'+g.s.rules.size+' 支分队 · '+(g.s.rules.stock?'连续补员':'无复活')+'。进入房间将结束当前单人对局。</p><button id="new" class="primary">创建房间</button><button id="back">取消</button><p><input maxlength="6" inputmode="numeric" autocomplete="off" aria-label="六位房间号" id="code" placeholder="六位房间号"><button id="join">加入红方</button></p><p class="error" id="error"></p>');
  $('back').onclick=()=>{if(socket&&!g.room){const s=socket;socket=null;s.close()}close()};
  if(ticket)$('resumeMatch').onclick=()=>{
   const resume=savedSeat();
   if(!resume){$('resumeMatch').remove();$('error').textContent='席位已过期，请重新加入';return}
   connect({type:'resume',code:resume.code,token:resume.token})
  };
  $('code').onkeydown=e=>{if(e.key==='Enter'){$('join').click();e.preventDefault()}};
  $('new').onclick=()=>connect({type:'create',config:g.s.rules});$('join').onclick=()=>{
   let code=$('code').value.trim();if(/^\d{6}$/.test(code))connect({type:'join',code});else $('error').textContent='请输入六位房间号'
  }
 }
 function exportReplay(){
  const blob=new Blob([JSON.stringify(replayRec)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='wushan-r13-'+Math.round(g.s.time)+'s.wsreplay.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  toast('已导出本局指令录像（.wsreplay.json）',2000);
 }
 function startReplay(){
  const rec=structuredClone(replayRec);
  tour.end();lesson.end();close();
  channel.stop();live=B.init(rec.config);
  Object.assign(g,{team:rec.config.team,doctrine:rec.config.doctrine||'balanced',s:B.perspective(live,rec.config.team),room:null,auto:false,paused:false,planning:false,lab:false,rate:2,reach:false});
  formationStart();g.paused=false;g.planning=false;g.rate=g.s.rules.pace==='realism'?1:2;
  replayPlay={orders:rec.orders,idx:0};
  while(replayPlay.idx<replayPlay.orders.length&&replayPlay.orders[replayPlay.idx].at<=0){
   replayEvent(replayPlay.orders[replayPlay.idx++]);
  }
  sync();toast('录像回放中 · 可自由切换视角与倍速',2800);
 }
 function finish(){
  const s=g.s,wasReplay=!!replayPlay;replayPlay=null;
  if(!g.room&&!g.lab&&campaignEnd(replayRec.config,s,{modal,setup,reset,report,startReplay,exportReplay,wasReplay}))return;
  const i=s.rules.chapter,c=chapters[i],done=c&&s.win===0,next=done&&chapters[i+1];
  const n=measure(s.u.filter(u=>u.t===g.team)).men,stars=1+(n>=headcount(s.rules)*.6)+(n>=headcount(s.rules)*.85);
  if(done&&!wasReplay)record(i,stars);
  const intro=c?'<div class="r9dispatch"><b>'+c.name+'　'+(done?'★'.repeat(stars):'考核未通过')+'</b><p>'+(done?c.result:c.goal+'。'+c.tip)+'</p>'+(next?'<button class="primary" id="nextStory">下一章　'+next.name+'</button>':'')+'</div>':'';
  modal('end',intro+report(s,g.team)+'<button class="primary" id="again">再来一局</button>'+(!g.room?'<button id="replayBtn">回放本局</button><button id="exportReplay">导出录像</button>':'')+(g.room?'<button id="leave">退出房间</button>':'<button id="swap">交换阵营</button><button id="configure">返回备战</button>'));
  $('again').onclick=()=>{if(!g.room)return reset();if(socket?.readyState!==1)return toast('等待重新连接');socket.send(JSON.stringify({type:'again'}));$('again').disabled=true;$('again').textContent='等待对手确认'};
  if($('replayBtn'))$('replayBtn').onclick=startReplay;
  if($('exportReplay'))$('exportReplay').onclick=exportReplay;
  if(g.room)$('leave').onclick=()=>leave();
  else{if(c)$('swap').hidden=true;if(next)$('nextStory').onclick=()=>reset(storyConfig(i+1));$('swap').onclick=()=>reset({...s.rules,team:1-g.team,doctrine:g.doctrine});$('configure').onclick=setup}
 }
 const mapLoc=(x,y)=>{let a=$('radar').getBoundingClientRect(),l=hud.lens;return {x:l.x+(x-a.left-a.width/2)/l.scale,z:l.z+(y-a.top-a.height/2)/l.scale}};
 function blueprint(e,map){
  const a=map?mapLoc(e.clientX,e.clientY):f.pick(e.clientX,e.clientY,g.s.damage);
  if(!a)return g.ghost=null;
  const b=shape(g.blueprint,a.x,a.z,g.turn);
  b.why=!map&&a.y>P.height(a.x,a.z)+.65?'请选择地面':inspect(P,g.s,b);
  return g.ghost=b
 }
 function click(e,map){
  if(g.cinema||e.button!==0&&e.button!==2)return;
  if(e.button===2&&g.mode)return cancelSupport();
  if(g.mode==='site'){
    if(e.button===2)return cancelSupport();
    const b=blueprint(e,map);if(!b||b.why)return toast(b?.why||'请选择地面');
    return issue('build',{kind:b.kind,x:b.x,z:b.z,action:b.turn?'turn':'flat'})
   }
   if(g.mode==='infil'){
    if(e.button===2){g.mode='';return}
    const a=map?mapLoc(e.clientX,e.clientY):f.pick(e.clientX,e.clientY,g.s.damage);
    const z=a&&g.s.zones.find(z=>!z.secured&&frontIds(g.s.battle.phase).includes(z.i)&&Math.hypot(z.x-a.x,z.z-a.z)<Math.max(36,map?19/hud.lens.scale:0));
    if(!z)return toast('请选择当前区域高亮的非己方信标');
    return issue('infil',{zone:z.i})
   }
   if(g.mode==='breach'){
    if(e.button===2){g.mode='';return}
    const a=map?mapLoc(e.clientX,e.clientY):f.pick(e.clientX,e.clientY,g.s.damage);
    const b=a&&(map?nearbyWork(g.s,a.x,a.z,hud.lens.scale):a.fort&&worksIn(g.s).find(v=>v.id===a.fort));
    if(b){
     if(b.team===g.team)return toast('这是己方工事 · 可在工事面板拆除');
     if(!reach(g,b))return toast(workLabel(b)+'超出射程 · 先移动车辆');
     return issue('breach',{x:b.x,y:b.y+b.h*.58,z:b.z,fort:b.id})
    }
    if(map)return toast('请点选地图障碍标记 · 按 M 回三维可点建筑外墙');
    if(!a||!a.solid||Math.abs(a.ny)>.78)return toast('请点选可见的路障或建筑外墙');
    return issue('breach',a);
  }
  const x=e.clientX,y=e.clientY,right=e.button===2;
  if(g.mode==='art_he'||g.mode==='art_smoke'){
   if(right){g.mode='';return}
   const a=map?mapLoc(x,y):f.pick(x,y,g.s.damage);
   if(!a)return toast('请在作战要图内选定炮火落点');
   const kind=g.mode==='art_smoke'?'smoke':'he';
   g.mapPing={x:a.x,z:a.z,at:performance.now(),kind};
   return issue('artillery',{x:a.x,z:a.z,kind});
  }
  if(aiming()){
   if(right)return cancelSupport();
   const a=map?mapLoc(x,y):f.pick(x,y,g.s.damage);
   if(!a||!mapPoint(g.s.rules,a.x,a.z))return toast('请选择全校战场内的位置');
   if(g.mode==='drop')return launchDrop(undefined,a,e.shiftKey);
   const rect=$('radar').getBoundingClientRect();
   const target=(map?hud.mapPins:hud.pins).find(p=>p.i!=null&&g.s.u[p.i]?.t!==g.team&&
    Math.abs(p.x+(map?rect.left:0)-x)<(p.w||21)&&Math.abs(p.y+(map?rect.top:0)-y)<(p.h||13));
   issue('air',{x:a.x,z:a.z,air:g.air,action:'hunt'},target?.i??-1);
   if(!aiming()&&g.quickStrike)cancelSupport();
   return
  }
  if(g.air>=0&&(right||g.mode==='patrol')){
   const a=map?mapLoc(x,y):f.pick(x,y,g.s.damage);
   if(!a)return toast('请在校区内选择巡查区');
   return issue('air',{...a,air:g.air,action:'patrol'})
  }
  if(g.mode==='deploy'){
    const pos=map?mapLoc(x,y):f.pick(x,y,g.s.damage);return pos&&issue('deploy',pos)
  }
  if(map&&g.big&&!right&&!g.mode&&g.hoiBubblesList?.length){
   const rect=$('radar').getBoundingClientRect();
   const hit=g.hoiBubblesList.find(b=>Math.hypot(b.x+rect.left-x,b.y+rect.top-y)<22);
   if(hit){wide(hit.wx,hit.wz,54);return toast('已切至激战现地 · 点击「地图」或按 M 返回',1800)}
  }
  if(map&&!g.big&&!right&&!g.mode){let a=mapLoc(x,y);wide(a.x,a.z,96);return}
  let rect=$('radar').getBoundingClientRect(),list=map?hud.mapPins:hud.pins;
  let pin=list.find(p=>Math.abs(p.x-x+(map?rect.left:0))<(map?p.w??p.r??14:p.dot?9:p.z?43:33)&&Math.abs(p.y-y+(map?rect.top:0))<(map?p.h??p.r??10:p.dot?9:14));
  if(!pin&&!map)pin=list.find(p=>p.i!==undefined&&Math.hypot(x-p.px,y-p.py)<24);
  if(pin?.plane!==undefined&&!right&&!g.mode)return airPick(pin.plane);
  let u=g.s.u[pin?.i];
  if(g.lab){if(u)focus(u.i);return}
  if(pin?.cluster&&u?.t===g.team&&!right&&!g.mode){
   return pickArmy(pin.army,e.shiftKey)
  }
  if(u&&u.t===g.team&&!right&&!g.mode){choose([u.i],e.shiftKey);return}
  if(u&&u.t!==g.team&&!g.mode&&!right)return toast('发现'+(equipment[u.k]?.name||'对方分队')+' · 右键标记指定目标');
  if(u&&u.t!==g.team&&(g.mode==='target'||right))return issue('target',{},u.i);
  if(pin?.z&&!g.mode&&!right){
   const z=pin.z;
   if(map){mapZoom.cancel();g.mx=z.x;g.mz0=z.z;g.mz=Math.max(g.mz,4)}
   return toast(LETTERS[z.i]+' '+z.name+' · '+(z.secured?'已稳固 · 右键可机动':objectiveOpen(g.s,z.i)?'右键派遣所选部队':'后续目标 · 可机动，暂不占领'))
  }
  if(pin?.z&&!g.mode&&right&&!e.shiftKey&&objectiveOpen(g.s,pin.z.i))return issue('assign',{kind:g.s.rules.mode==='eliminate'?'rally':'zone',zone:pin.z.i});
  if(g.mode==='target')return toast('请点击对方的单位标记');
  let p=pin?.z||(map?mapLoc(x,y):f.pick(x,y,g.s.damage));
  if(!p)return toast('请点选战区内的路面');
  if(map&&(right||g.mode))g.mapPing={x:p.x,z:p.z,at:performance.now(),kind:'order'};
  if(right&&!g.mode&&!e.shiftKey){
   const z=g.s.zones.find(q=>dist(q,p)<14);
   if(z&&objectiveOpen(g.s,z.i))return issue('assign',{kind:g.s.rules.mode==='eliminate'?'rally':'zone',zone:z.i});
  }
  if(!map&&!pin&&p.fort){
   const b=worksIn(g.s).find(v=>v.id===p.fort);
   if(b)return toast(workLabel(b)+' · 耐久 '+Math.ceil(b.hp)+(b.team===g.team?' · 工事面板管理':' · 按 G 破障'),2400)
  }
  if(!right&&!g.mode){
   if(g.air>=0)return toast('点击「巡查」指定区域，或按 Esc 返回地面');
   if(!e.shiftKey&&!g.lab)g.selected=[];
   return
  }
  if(!pin&&p.y!==undefined&&p.y-P.height(p.x,p.z)>1.05)return toast('目标位于障碍物上，请改选地面');
  issue(g.mode||'move',p,-1,e.shiftKey)
 }
 for(let el of [$('view'),$('radar')]){
  let map=el.id==='radar';
  const pinch=pinchGesture((factor,x,y)=>{
   if(map&&g.big)zoomMap(factor,x,y);
   else if(!map)zoomField(factor,x,y)
  });
  listen(window,'blur',()=>{pinch.clear();g.drag=null});
  el.oncontextmenu=e=>e.preventDefault();
  el.onpointerdown=e=>{
   audio.unlock();
   if(map&&g.big)mapZoom.cancel();else f.stopZoom();
   el.setPointerCapture(e.pointerId);
   if(pinch.begin(e)){g.drag=null;g.pointer=null;g.ghost=null;g.lastPointClick=performance.now();return}
   g.drag={map,pointer:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,cx:r.x,cz:r.z,angle:r.angle,pitch:r.tilt,mx:g.mx,mz:g.mz0,
    line:map&&g.big&&g.air<0&&!g.lab&&g.selected.length>1&&(
     e.button===2&&!g.mode||e.button===0&&(g.mode==='move'||g.mode==='push')),
    box:(!map||g.big&&e.shiftKey)&&!g.mode&&e.button===0&&e.pointerType!=='touch'&&!e.altKey,
    rotate:!map&&(e.button===2||e.altKey||e.pointerType==='touch')}
  };
  el.onpointerleave=()=>{if(g.pointer?.map===map)g.pointer=null};
  el.onpointermove=e=>{
   if(pinch.move(e)||g.drag&&g.drag.pointer!==e.pointerId)return;
   if(g.mode==='site'&&!g.drag)blueprint(e,map);
   if(aiming())g.pointer={map,x:e.clientX,y:e.clientY};
   const d=g.drag;if(!d)return;d.dx=e.clientX-d.x;d.dy=e.clientY-d.y;
   if(Math.hypot(d.dx,d.dy)<5||d.box)return;
   if(d.line){const p=mapLoc(e.clientX,e.clientY);d.preview={...mapLoc(d.x,d.y),x2:p.x,z2:p.z,action:g.mode==='push'?'push':'move'};return}
   if(map){
    if(g.big){
     const [x0,z0,x1,z1]=boundsFor(g.s.rules);
     const k=campus()?Math.max(0,Math.min(1,(g.mz-1)*2.2)):1;
     const limit=(v,l,h)=>clamp(v,(l+h)*.5-((h-l)*.5-5)*k,(l+h)*.5+((h-l)*.5-5)*k);
     g.mx=limit(d.mx-d.dx/hud.lens.scale,x0,x1);
     g.mz0=limit(d.mz-d.dy/hud.lens.scale,z0,z1)
    }
    return
   }
   if(d.rotate){r.tracking=false;r.angle=d.angle-d.dx*.006;r.tilt=clamp(d.pitch+d.dy*.005,campus()&&r.d>150?-.15:.115,1.51)}
   else {r.flight=-1;r.follow=-1;const a=r.angle,k=r.d/innerHeight;r.x=d.cx+(d.dx*Math.cos(a)+d.dy*Math.sin(a))*k;r.z=d.cz+(-d.dx*Math.sin(a)+d.dy*Math.cos(a))*k}
  };
  el.onpointerup=e=>{
   if(pinch.end(e)){g.lastPointClick=performance.now();return}
   if(g.drag&&g.drag.pointer!==e.pointerId)return;
   const d=g.drag;g.drag=null;if(!d)return;
   if(Math.hypot(d.dx,d.dy)<5){if(e.button===0&&g.mode)g.lastPointClick=performance.now();return click(e,map)}
   if(d.line&&d.preview)return issue('line',d.preview,-1,e.shiftKey);
   if(d.box){
    const rect=$('radar').getBoundingClientRect(),x=d.x-(map?rect.left:0),y=d.y-(map?rect.top:0);
    const pins=map?hud.mapPins:hud.pins;
    const ids=pins.filter(p=>p.i!==undefined&&g.s.u[p.i].t===g.team&&(p.x-x)*(p.x-x-d.dx)<=0&&(p.y-y)*(p.y-y-d.dy)<=0).flatMap(p=>p.members||[p.i]);
    if(ids.length)choose([...new Set(ids)],e.shiftKey&&!map)
   }
  };
  el.onpointercancel=el.onlostpointercapture=e=>{
   pinch.end(e);
   if(g.drag?.pointer===e.pointerId)g.drag=null
  };
  el.onwheel=e=>{
   e.preventDefault();
   const m=wheelScale(e);if(m===1||g.drag)return;
   if(map&&g.big)return zoomMap(m,e.clientX,e.clientY);
   zoomField(m,map?undefined:e.clientX,map?undefined:e.clientY)
  }
 }
 $('radar').ondblclick=e=>{
   if(!g.big||g.mode||g.cinema||g.air>=0||performance.now()-g.lastPointClick<450)return;
   const a=mapLoc(e.clientX,e.clientY);if(mapPoint(g.s.rules,a.x,a.z))wide(a.x,a.z,88)
 };
 $('view').ondblclick=e=>{
   if(g.mode||performance.now()-g.lastPointClick<450)return;
   if(g.cinema)return cinema(false);
   const pin=hud.pins.find(p=>p.i!==undefined&&g.s.u[p.i].t===g.team&&Math.hypot(e.clientX-p.px,e.clientY-p.py)<42);
   if(pin)focus(pin.i)
 };
 const keydown=e=>{
  let k=e.key.toLowerCase();
  if(echo.active){if(!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(!e.repeat)echo.key(k)}return}
  audio.unlock();
  if(e.shiftKey&&/^Digit[890]$/.test(e.code))k=e.code.slice(-1);
  if(g.showcase)tour.end();
  if(g.overview)return;
  if(k==='o'&&g.s.battle&&!g.editing&&(!dialog||dialog==='siege')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat){e.preventDefault();return e.shiftKey||dialog?showOverview():liveMap()}
  if(g.editing){if(k==='escape')drawHQ.editor.close();return}
  if(dialog){
   if(k==='tab')return modalTab(e);
   if(k==='escape'&&dialog==='setup')$('backHQ')?.click();
   else if(k==='escape'&&dialog!=='end')$('back')?.click();
   return
  }
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(k==='?'||k==='f1'||k==='/'){e.preventDefault();return guide()}
  if(g.mode==='site'&&k==='r')return turnSite();
  if(k==='escape'&&hoi.closeBar?.(true))return;
  if(k==='escape'&&g.drag){g.drag=null;return}
  if(k==='escape'&&g.mode)return cancelSupport();
  if((k==='enter'||k===' ')&&e.target?.closest?.('#hoiDeck button:focus-visible, #hud > header button:focus-visible')&&g.keyboardUI){
   e.preventDefault();e.target.click();return
  }
   if(k==='tab'&&e.shiftKey){g.keyboardUI=true;return}
  if(k==='tab'&&g.keyboardUI)return;
  if(k==='tab'){e.preventDefault();return action('cinema')}
  if(k==='escape'&&desk.isOpen())return desk.close();
  if(k==='escape'&&g.cinema)return cinema(false);
  if(k==='escape'&&reports.opened)return reports.close();
  if(k==='escape'&&g.tutorial)return lesson.end();
  if(hoi.keydown?.(k)){e.preventDefault();return}
  if(g.cinema&&'qegthrma'.includes(k))return;
  if(k===' '||k.startsWith('arrow'))e.preventDefault();
  held[k]=true;
  if(k==='escape'){
   if(g.air>=0)return ground(false);
   if(g.lab)return lab();
   if(g.selected.length){g.selected=[];return}
   showSystem();return
  }
  if(k==='f7'){e.preventDefault();return echo.open()}
  if(k==='f8'){e.preventDefault();return showSystem()}
  if(k==='f9'&&perf){e.preventDefault();return perf.hide()}
  if(k==='j')return fieldShot();
  if(k==='u')return action('front');
  if(['8','9','0'].includes(k)&&!g.lab){
   g.custom??={};
   if(e.shiftKey){g.custom[k]=g.selected.slice();return toast('编组 '+k+' 已保存 · '+g.selected.length+' 队')}
   const ids=(g.custom[k]||[]).filter(i=>g.s.u[i]?.t===g.team&&!g.s.u[i].out);
   if(!ids.length)return toast('先选部队，按 Shift + '+k+' 保存编组');
   choose(ids);return toast('编组 '+k+' · '+ids.length+' 队')
  }
  if(k==='i'&&campus())return action('coverage');
  if(k==='o'&&campus()&&g.air<0)return action('op');
  if(k==='y'&&campus())return action(g.air<0?'defense':'silent');
  if((k==='b'||k==='t'&&g.air!==2)&&g.air>=0)return armDrop();
  if(k>='5'&&k<='7'&&k.length===1)return airPick(+k-5);
  if(k>='1'&&k<='4'&&k.length===1)return choose([groupId(Number(k)-1)],e.shiftKey);
  if(['z','x','c'].includes(k))return pickArmy('zxc'.indexOf(k),e.shiftKey);
  let key={s:'sound',w:'smoke',k:'orient',home:'wide',n:'journal',j:'brigade',l:'plan',p:'pickReserve',d:'formation',b:'deploy',f:'follow',v:'wide',m:'map',' ':'pause',a:'all',g:'breach',q:'move',e:'push',t:'target',h:'hold',r:'return','+':'in','-':'out'}[k];if(key)action(key)
 };
 if(!session)listen(window,'keydown',keydown);
 listen(window,'pointerdown',()=>g.keyboardUI=false,{capture:true});
 listen(window,'keyup',e=>held[e.key.toLowerCase()]=false);
 listen(window,'blur',()=>{g.drag=null;held={}});
 listen(window,'pagehide',()=>{if(g.room&&!disposed)suspendSeat(g.room)});
 let frame=0;
 function tick(now){
   if(disposed)return;
   const dt=clamp((now-last)/1000,.001,.12);last=now;
   if(echo.active){echo.step(dt);if(!session||session.manualFrame)raf=requestAnimationFrame(tick);return}
   if(!g.room&&!g.lab&&g.paused&&busyPlanning()){
    if(channel.active){if(!channel.busy)channel.pump()}
    else{B.pump(live);perf?.plan();sync()}
   }
   if(g.starting&&!g.lab&&!g.editing&&!dialog&&!busyPlanning())action(g.starting);
   if(!g.overview&&!g.room&&!dialog&&!g.editing&&!g.paused&&g.s.win<0){
    const frameStart=performance.now();
    acc=Math.min(acc+dt*g.rate,.05*5);
    let dirty=false;
    // A delayed animation callback must not hold the next render hostage.
    // Retain fixed 50 ms simulation steps and limit catch-up per callback.
    if(channel.active&&!g.lab){
     if(!channel.busy&&acc>=.05){
      const n=Math.min(g.s.rules.pace==='realism'?2:4,Math.floor(acc/.05));
      channel.advance(n);acc-=n*.05
     }
    }else while(acc>=.05&&(!dirty||g.s.rules.pace!=='realism'&&performance.now()-frameStart<9)){
     if(g.lab&&g.breakRun&&g.s.time>=g.breakRun.next){
      const burst=g.breakRun;
      B.fire(g.s,g.s.u[1],g.s.u[5],true);
      burst.next=g.s.time+1.42;
      if(++burst.count===3)g.breakRun=null;
     }
     const start=perf?performance.now():0;
     if(replayPlay){
      while(replayPlay.idx<replayPlay.orders.length&&replayPlay.orders[replayPlay.idx].at<=live.time+1e-6){
       replayEvent(replayPlay.orders[replayPlay.idx++]);
      }
     }
     B.step(g.lab?g.s:live,.05,g.lab?false:g.auto?2:g.team?3:1);acc-=.05;dirty=true;
     if(perf)perf.step(performance.now()-start);
    }
    if(dirty)sync()
   }
   let x=Number(!!held.arrowright)-Number(!!held.arrowleft),z=Number(!!held.arrowup)-Number(!!held.arrowdown);
   if(!g.editing&&(x||z)){f.stopZoom();r.flight=-1;r.follow=-1;r.x+=(-x*Math.cos(r.angle)+z*Math.sin(r.angle))*r.d*dt*.68;r.z+=(x*Math.sin(r.angle)+z*Math.cos(r.angle))*r.d*dt*.68}
   const [x0,z0,x1,z1]=boundsFor(g.s.rules);
   r.x=clamp(r.x,x0+2,x1-2);r.z=clamp(r.z,z0+2,z1-2);
   if(g.s.win>=0&&!dialog&&!g.lab)finish();
   autoSave();tour.frame();present(now,dt);perf?.sample(now);frame++;if(!session||session.manualFrame)raf=requestAnimationFrame(tick)
 }
 reset(config);
 if(url.has('overview')&&g.s.battle)showOverview(url.get('overview')==='sector');
 if(url.has('cinema'))cinema(true);
 if(['high','low'].includes(url.get('quality')))g.quality=url.get('quality');
 const tools={sampleView,resumeSample:s=>{
  if(!url.has('qa')||session||g.room||s.u.some(u=>u.pending))throw Error('sample');
  s.sight=s.sight.map(a=>Uint8Array.from(Object.values(a)));
  echo.reset();live=s;channel.start(replayRec.config,checkpoint(B,s,g.team,true));previous=null;g.s=B.perspective(live,g.team);centerLine(g.s);g.big=false;g.planning=false;g.auto=true;g.paused=false;g.rate=1;acc=0;last=performance.now()
 },stop:()=>cancelAnimationFrame(raf),g,P,B,f,view,action,hud,issue,choose,pickGroup,pickArmy,perf,reset};
 if(url.has('qa')&&!session)window.probe=tools;
 const start=()=>{last=performance.now();if(!session||session.manualFrame)raf=requestAnimationFrame(tick)};
 start.airMaterial=f.airMaterial;
 start.lightingReady=f.lightingReady;
 start.drawOnce=()=>{
  if(g.quality!=='low'&&!view.software)f.prepareInfantry();
  if(!campus())return f.draw(g,.001);
  const state={...r},v=g.s.u[g.team*g.s.rules.size+1];
  // Compile real street geometry first. A remote campus view alone misses
  // foliage, windows and all of the original road and close-up shaders.
  try{Object.assign(r,{x:v.x,z:v.z,flight:-1,follow:v.i,tracking:true,d:14,desired:14,tilt:.22,angle:v.yaw+.48});f.draw(g,.001)}
  finally{Object.assign(r,state)}
 };
 start.frame=tick;start.key=keydown;start.focus=()=>{if(view.commandFocus)view.landscape?.focus(view.commandFocus,view.commandFocus[3])};start.state=()=>({time:g.s.time,team:g.team,planning:g.planning,size:g.s.rules.size,selected:g.selected.length,air:g.s.air?.[g.air]||null,field:g.s.rules.field,mode:g.s.rules.mode,room:g.room?{code:g.room.code,phase:g.room.phase}:null});
 start.dispose=()=>{
  disposed=true;echo.dispose();audio.dispose();channel.dispose();cancelAnimationFrame(raf);clearTimeout(handle);clearTimeout(retry);events.abort();lesson.end();drawHQ.editor.close();
  const ws=socket;socket=null;if(ws?.readyState===1)ws.send(JSON.stringify({type:'leave'}));ws?.close();perf?.dispose();desk.dispose();hoi.dispose();hud.dispose();f.dispose?.();
  if(window.probe===tools)delete window.probe
 };
 return start
}
