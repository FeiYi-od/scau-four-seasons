import {commandBar} from './commandBar13.js';
import {createDirector} from './director.js';
import {frontIds} from './breakthrough.js';
import {missionPanel,warnings} from './floating.js';
import {gridCoord} from './wargame.js';
import './r11.css';
import {expanded,measure,chapters,headcount} from './organization.js';
// PLA Joint Command Center UI & Real-Exercise Overlay (R8)
import {frontFor,isCampus} from './battlefield.js';
import {chain,hasLines} from './fronts.js';
import {equipment as eq} from './sim.js';
import './hoi.css';

import {$,gameSurface} from './dom.js';
import {PROJECTS} from './fieldworks.js';
const pointInstructions={
   patrol:['巡查','指定巡查区'],move:['机动','左键指定位置 · Shift 追加路径'],push:['推进','左键指定推进终点 · Shift 追加路径'],
   target:['指定目标','点击可见的敌方标记'],deploy:['布阵','点击出发区内的空地'],
   drop:['轰炸','左键选落点，可直接点地面'],hunt:['直升机支援','点击可见对手或指定区域'],
   art_he:['炮火急袭','在地图或实景中点击落点'],art_smoke:['远程烟幕','点击烟幕中心'],
   breach:['破障','点击障碍标记'],infil:['渗透','点击当前区域的对方信标']
 };
import {assessment,reliefGroup} from './assessment.js';
import {connected} from './fronts.js';


import {sectorStrip} from './frontStatus13.js';
export function createHOI(g,api){
 let enabled=true;

 const nav=document.createElement('div');nav.id='hoiNav';
 nav.innerHTML='<button id="hoiModeToggle" title="切换旧版微操界面">微操</button>';

 const status=document.createElement('div');status.id='plaStatus';
 status.innerHTML='<span class="sideB" id="plaBlue">蓝方 100% · 0/9</span><span class="phase" id="plaPhase">侦察与火力准备</span><span class="sideR" id="plaRed">红方 100% · 0/9</span>';

 const idBox=$('identity');
 if(idBox){idBox.append(nav);idBox.after(status)}

 const banner=document.createElement('div');banner.id='directorBanner';banner.hidden=true;
 banner.innerHTML='<div class="dTitle" id="dTitle"></div><div class="dText" id="dText"></div>';

 const missionCard=document.createElement('div');missionCard.id='plaMission';
 missionCard.innerHTML='<div class="mTitle" id="mTitle">演习任务</div><div class="mGoal" id="mGoal"></div><div class="mNext" id="mNext"></div><div class="mActions" id="mActions"><button id="mLocate">查看</button><button id="mRelief">临时增援</button></div>';

 const refreshFlags=sectorStrip(missionCard,g,api);
 const feed=document.createElement('div');feed.id='plaFeed';

 $('hud').append(banner,missionCard,feed);
 const bar=commandBar(g,api,$('frontFlags13'),missionCard,feed),deck=bar.deck;
 const director=createDirector(g,api,$('hud'));
 const floating=missionPanel(missionCard,$('hud')),warn=warnings(g,api,$('hud'),gridCoord);

 function setMode(on){
  enabled=!!on;
  const show=enabled&&!g.lab&&!g.cinema&&!g.tutorial;
  gameSurface().classList.toggle('hoi-mode',show);
  deck.hidden=!show;bar.view(show);
  feed.hidden=!show;
  floating.view(g.lab||g.cinema);
  if(g.lab||g.cinema)banner.hidden=true;
  $('hoiModeToggle').textContent=enabled?'微操':'返回指挥台';
 }

 $('hoiModeToggle').onclick=()=>{
  setMode(!enabled);
  api.toast(enabled?'已返回指挥台':'已切换为细粒度微操面板',1600);
 };
 let proposal=null;
 $('mLocate').onclick=()=>{
  if(!proposal)return;
  g.big=false;g.mode='';api.wide(proposal.z.x,proposal.z.z,142)
 };
 $('mRelief').onclick=()=>{
  if(!proposal?.ids.length)return;
  api.choose([...proposal.ids],false);
  api.order('op',{action:'relief',zone:proposal.z.i})
 };
 $('hoiArtHE').onclick=()=>{
  if(!isCampus(g.s.rules))return api.toast('全校演习才可使用配属远程炮兵');
  if((g.s.wg?.heCd||0)>0)return api.toast('155mm 炮兵装填中 · 剩余 '+g.s.wg.heCd+' 秒');
  if(g.mode==='art_he')return api.cancelSupport();
  api.preparePoint('art_he');
 };
 $('hoiArtSmoke').onclick=()=>{
  if(!isCampus(g.s.rules))return api.toast('全校演习才可使用远程烟幕弹幕');
  if((g.s.wg?.smokeCd||0)>0)return api.toast('远程烟幕装填中 · 剩余 '+g.s.wg.smokeCd+' 秒');
  if(g.mode==='art_smoke')return api.cancelSupport();
  api.preparePoint('art_smoke');
 };
 $('hoiStrike').onclick=()=>{
  if(!isCampus(g.s.rules))return api.toast('全校演习才可使用航空打击');
  api.strike();
 };
 $('quickWorks').onclick=api.build;
 const guide=document.createElement('div');guide.id='supportGuide';guide.hidden=true;
 guide.innerHTML='<b></b><span role="status"></span><button id="turnSite">转向 R</button><button id="cancelSupport">取消 Esc</button>';
 $('hud').append(guide);
 $('turnSite').onclick=api.turnSite;$('cancelSupport').onclick=api.cancelSupport;
 function updateSupport(s,visible){
  const mode=g.mode,site=mode==='site',build=site&&PROJECTS[g.blueprint],bad=site&&g.ghost?.why;
  const aim=pointInstructions[mode];
  guide.hidden=!visible||s.win>=0||!(build||aim);
  if(guide.hidden)return;
  const label=build?build.name+' · '+build.cost+' 物资':aim[0];
  const txt=bad||(g.big&&g.selected.length>1&&(mode==='move'||mode==='push')?'左键点击选点，拖动划线 · Shift 追加':build?'点击空地，步兵将前往施工':mode==='breach'?g.big?'点击射程内的障碍标记':'点击路障或外墙 · M 查看射程':aim[1]);
  if(guide.firstChild.textContent!==label)guide.firstChild.textContent=label;
  if(guide.children[1].textContent!==txt)guide.children[1].textContent=txt;
  guide.classList.toggle('bad',!!bad);$('turnSite').hidden=!site
 }
 $('hoiHeli').onclick=()=>{
  if(!isCampus(g.s.rules))return api.toast('全校演习才可使用陆航支援');
  const h=g.s.air.find(a=>a.k<2&&a.hp>0&&!a.evac&&a.ammo);
  if(!h)return api.toast('直升机正在返航或整备');
  if(g.mode==='hunt')return api.cancelSupport();
  api.quickHeli(h.k)
 };

 // Layer 1: Tapered operational arrows
 function drawArrows(c,pt,sc,s){
  if(s.battle||!enabled||g.lab||!hasLines(s.rules))return;
  const t=g.team,now=performance.now()*.001;
  for(let a=0;a<s.rules.armies;a++){
   const units=s.u.filter(u=>u.t===t&&u.army===a&&!u.dead);
   if(!units.length)continue;
   const seq=chain(frontFor(s.rules,a),t);
   const chosen=units.some(u=>g.selected.includes(u.i));
   const advancing=units.some(u=>s.tasks[u.i]?.front!=null||u.path?.length>0);
   const ax=units.reduce((v,u)=>v+u.x,0)/units.length,az=units.reduce((v,u)=>v+u.z,0)/units.length;
   const pts=[pt(ax,az)];
   for(const zi of seq){const z=s.zones[zi];if(z)pts.push(pt(z.x,z.z))}
   if(pts.length<2)continue;
   c.save();
   const baseCol=t===0?'74,149,201':'184,28,34';
   const p0=pts[0],pEnd=pts[pts.length-1],pPrev=pts[pts.length-2];
   const grad=c.createLinearGradient(p0[0],p0[1],pEnd[0],pEnd[1]);
   grad.addColorStop(0,`rgba(${baseCol},${chosen?.14:.06})`);
   grad.addColorStop(1,`rgba(${baseCol},${advancing?(chosen?.58:.38):.22})`);
   c.strokeStyle=grad;c.lineWidth=chosen?15:10;c.lineCap='butt';c.lineJoin='round';
   c.beginPath();c.moveTo(p0[0],p0[1]);for(let k=1;k<pts.length;k++)c.lineTo(pts[k][0],pts[k][1]);c.stroke();
   c.strokeStyle=`rgba(${t===0?'178,224,255':'255,176,178'},${advancing?(chosen?.72:.45):.25})`;
   c.lineWidth=1.4;c.setLineDash([10,10]);c.lineDashOffset=advancing?-now*24:0;
   c.beginPath();c.moveTo(p0[0],p0[1]);for(let k=1;k<pts.length;k++)c.lineTo(pts[k][0],pts[k][1]);c.stroke();
   const ang=Math.atan2(pEnd[1]-pPrev[1],pEnd[0]-pPrev[0]),head=chosen?17:13;
   c.setLineDash([]);c.fillStyle=`rgba(${baseCol},${advancing?.9:.45})`;c.strokeStyle='#efece2cc';c.lineWidth=1.1;
   c.beginPath();
   c.moveTo(pEnd[0],pEnd[1]);
   c.lineTo(pEnd[0]-head*Math.cos(ang-.46),pEnd[1]-head*Math.sin(ang-.46));
   c.lineTo(pEnd[0]-head*.62*Math.cos(ang),pEnd[1]-head*.62*Math.sin(ang));
   c.lineTo(pEnd[0]-head*Math.cos(ang+.46),pEnd[1]-head*Math.sin(ang+.46));
   c.closePath();c.fill();c.stroke();c.restore();
  }
 }

 // Layer 2: Combat Bubbles + Incoming Artillery Zones + Exposed Enemy HQ Signals
 function drawBubbles(c,pt,sc,s,w,h,blocked=[]){
  g.hoiBubblesList=[];
  if(g.lab)return;
  const t=g.team,now=performance.now()*.001;
  // Incoming artillery markers
  for(const b of s.wg?.barrages||[]){
   const [x,y]=pt(b.x,b.z),r=Math.max(12,b.radius*sc);
   const left=Math.max(0,b.impactAt-s.time);
   c.save();
   c.strokeStyle=b.kind==='smoke'?'#d8e2d5cc':'#e04044dd';
   c.fillStyle=b.kind==='smoke'?'rgba(216,226,213,.16)':'rgba(184,28,34,.22)';
   c.lineWidth=2;c.setLineDash([6,4]);
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.stroke();
   c.setLineDash([]);
   c.fillStyle='#fff';c.font='700 11px Consolas,Microsoft YaHei';c.textAlign='center';c.textBaseline='middle';
   c.fillText(b.done?(b.kind==='smoke'?'烟幕展开':'着弹覆盖'):(b.kind==='smoke'?'烟幕 ':'炮击 ')+left.toFixed(1)+'s',x,y);
   c.restore();
  }
  // Exposed enemy HQ signals from Director Intel
  for(const e of s.wg?.exposed||[]){
   const [x,y]=pt(e.x,e.z);
   c.save();
   c.strokeStyle='#e5c573';c.lineWidth=2;
   c.beginPath();c.arc(x,y,14+Math.sin(now*8)*3,0,Math.PI*2);c.stroke();
   c.fillStyle='#b81c22ee';c.fillRect(x-54,y-26,108,16);
   c.fillStyle='#fff';c.font='700 10px Consolas,Microsoft YaHei';c.textAlign='center';c.textBaseline='middle';
   c.fillText(e.label,x,y-18);
   c.restore();
  }
  if(!enabled)return;
  // Combat bubbles
  const fights=[];
  for(const u of s.u){
   if(u.dead||u.hidden||u.engage==null||u.engage<0)continue;
   const foe=s.u[u.engage];
   if(!foe||foe.dead||foe.hidden)continue;
   const mx=(u.x+foe.x)*.5,mz=(u.z+foe.z)*.5;
   let cluster=fights.find(f=>Math.hypot(f.x-mx,f.z-mz)<110);
   if(!cluster){cluster={x:mx,z:mz,us:0,them:0,n:0,seen:new Set()};fights.push(cluster)}
   cluster.x=(cluster.x*cluster.n+mx)/(cluster.n+1);
   cluster.z=(cluster.z*cluster.n+mz)/(cluster.n+1);
   cluster.n++;
   // A visible opponent has no private target in a redacted snapshot.
   // Count each confirmed participant once per cluster from either end of a contact.
   for(const v of [u,foe])if(!cluster.seen.has(v.i)){
    cluster.seen.add(v.i);
    const power=(v.hp/(v.maxHp||eq[v.k].hp))*(1-(v.sup||0)/150);
    if(v.t===t)cluster.us+=power;else cluster.them+=power
   }
  }
  fights.sort((a,b)=>b.n-a.n);
  for(const f of fights){
   const [cx,cy]=pt(f.x,f.z);
   if(cx<0||cx>w||cy<0||cy>h)continue;
   const spot=[[0,0],[-39,0],[39,0],[0,-39],[0,39],[-34,34],[34,-34],[34,34],[-34,-34]]
    .map(([dx,dy])=>[cx+dx,cy+dy]).find(([x,y])=>x>16&&y>16&&x<w-16&&y<h-16&&
     !blocked.some(p=>Math.abs(p.x-x)<p.w+21&&Math.abs(p.y-y)<p.h+21)&&
     !g.hoiBubblesList.some(p=>Math.hypot(p.x-x,p.y-y)<39));
   if(!spot)continue;
   const [x,y]=spot;
   g.hoiBubblesList.push({x,y,wx:f.x,wz:f.z,n:f.n});
   const ratio=Math.round(100*f.us/Math.max(.01,f.us+f.them));
   const col=ratio>=60?'#4da866':ratio>=40?'#c8a24a':'#d62b32';
   c.save();
   c.beginPath();c.arc(x,y,16,0,Math.PI*2);
   c.fillStyle='rgba(24,34,26,.94)';c.fill();
   c.lineWidth=1.5;c.strokeStyle='rgba(239,236,226,.3)';c.stroke();
   c.beginPath();c.arc(x,y,14,-Math.PI/2,-Math.PI/2+Math.PI*2*(ratio/100));
   c.lineWidth=3;c.strokeStyle=col;c.stroke();
   c.fillStyle='#efece2';c.font='700 11px Consolas,monospace';
   c.textAlign='center';c.textBaseline='middle';
   c.fillText(ratio+'%',x,y+.5);
   c.restore();
  }
  director.drawMap(c,pt,sc,w,h,blocked)
 }

 let lastRefresh=0;
 function update(){
  director.update(enabled);
  const show=enabled&&!g.lab&&!g.cinema&&!g.tutorial;
  const visible=!g.lab&&!g.cinema&&!g.tutorial;
  gameSurface().classList.toggle('hoi-mode',show);
  deck.hidden=!show;bar.view(show);
  feed.hidden=!show;
  floating.view(!visible);
  status.hidden=!visible;
  updateSupport(g.s,visible);
  if(!visible){banner.hidden=true;warn(false);return}
  if(performance.now()<lastRefresh)return;
  lastRefresh=performance.now()+120;warn(true);

  const s=g.s,t=g.team,r=s.rules,wg=s.wg,modern=expanded(r),c=chapters[r.chapter];
  $('auto').title=g.auto?'切至手动指挥，保留已下发的命令':s.battle?'系统持续调度，你仍可单独改派分队':'开启自动指挥。手动下令时接管';

  // Real-Exercise Top Situation Strip (Fog-safe Intact% + Zones + Phase)
  const totalWithStock=r.size+(r.stock||0);
  if(status.dataset.seat!==String(t))status.dataset.seat=t;
  const bLeft=Math.max(0,totalWithStock-(s.stats?.[0]?.losses||0)),rLeft=Math.max(0,totalWithStock-(s.stats?.[1]?.losses||0));
  const bPct=Math.min(100,Math.round(100*bLeft/Math.max(1,totalWithStock))),rPct=Math.min(100,Math.round(100*rLeft/Math.max(1,totalWithStock)));
  const current=s.battle?frontIds(s.battle.phase).map(i=>s.zones[i]):s.zones;
  const bZ=current.filter(z=>connected(s,0,z.i)).length,rZ=current.filter(z=>connected(s,1,z.i)).length,totZ=current.length;
  $('plaBlue').textContent='蓝方 齐装 '+bPct+'% · 控点 '+bZ+'/'+totZ;
  $('plaRed').textContent='红方 齐装 '+rPct+'% · 控点 '+rZ+'/'+totZ;
  if(modern){
   const men=measure(s.u.filter(u=>u.t===t)).men;
   $(t?'plaRed':'plaBlue').textContent=(t?'红方':'蓝方')+' '+men+'/'+headcount(r)+' 人 · 控点 '+(t?rZ:bZ);
   $(t?'plaBlue':'plaRed').textContent=(t?'蓝方':'红方')+' 退场 '+(s.stats?.[1-t]?.losses||0)+' 队 · 控点 '+(t?bZ:rZ)
  }
  const meter=$('plaPhase'),tickets=s.battle?.tickets;
  meter.classList.toggle('hasTickets',tickets!=null);
  meter.classList.toggle('lastTickets',tickets!=null&&tickets<=s.battle.capacity*.25);
  meter.title=tickets==null?'':'蓝方每损失 1 人扣 1 票，归零即败。突破补 '+s.battle.bonus+' 票，上限 '+s.battle.capacity+'。';
  if(tickets!=null)meter.style.setProperty('--remaining',(100*tickets/s.battle.capacity)+'%');
  $('plaPhase').textContent=wg?.phase||'实兵对抗中';

  // Red-Header Director Random Event Alert
  const alert=wg?.alert;
  banner.hidden=!alert;
  if(alert){
   $('dTitle').textContent=alert.title;
   $('dText').textContent=alert.text;
  }

  const line=hasLines(r)&&!s.battle,real=line&&r.exercise==='real',ownZ=t===0?bZ:rZ,other=t===0?rLeft:bLeft;
  const clocks=wg?.holdClock||[0,0],me=clocks[t],them=clocks[1-t];
  const target=Math.ceil(r.size*.35)-1;
  $('mTitle').textContent=real?'实兵裁决  /  '+(them?'对方即将获胜':me?'保持控制':'无补员'):r.mode==='eliminate'?'歼灭演习':r.mode==='rotate'?'轮换争夺':'积分争夺';
  missionCard.classList.toggle('urgent',!!them);
  $('mGoal').textContent=real?(me||them?(me?'我方':'对方')+'稳控 7 点 · 还需 '+Math.ceil(20-(me||them))+' 秒':'控点 '+ownZ+'/7 · 保持 20 秒')+'　敌余 '+other+' 队 · ≤'+target+' 胜':
    r.mode==='eliminate'?'对方剩余 '+other+' 队 · 歼灭全部编队':
    (r.mode==='rotate'?'当前 '+s.zones[s.activeZone].name+' · ':'')+'我方 '+Math.floor(s.score[t])+' / '+r.target+' 分';
  const focus=line?assessment(s,t,s.u.filter(u=>u.t!==t&&!u.hidden&&!u.dead&&!u.out)).ranked[0]:null;
  const z=focus?.z,ids=z?reliefGroup(s,t,z.i):[];
  proposal=z?{z,ids}:null;
  $('mActions').hidden=!z||!show||s.win>=0||!!g.mode||g.air>=0;
  $('mLocate').textContent='查看 '+(z?'ABCDEFGHI'[z.i]:'');
  const help=$('mRelief');
  help.disabled=!ids.length;
  help.textContent=ids.length?'增援 '+ids.length+' 队 · 90 秒':'暂无机动力量';
  help.title=ids.length?'派第 '+(s.u[ids[0]].group+1)+' 连可用分队，90 秒后恢复原任务':'保留驻守、交战和已有计划的部队';
  const nextHint=g.mode==='art_he'?'在地图上选择炮火落点':g.mode==='art_smoke'?'在地图上选择烟幕中心':
   g.mode==='drop'?'在地图上选择投弹点':g.mode==='hunt'?'选择地面目标或巡查区域':
   z?'ABCDEFGHI'[z.i]+' · '+z.name+'　'+(focus.danger?'防线告急':focus.high?'限时目标':z.contest?'双方争夺':focus.enemy?'对方控制':focus.held?'巩固阵地':'尚未控制')+' · 友 '+focus.near+' / 可见敌 '+focus.seen:
   g.planning?'选择部队部署，空格开始推演':'单击连队选中，右键地图下令';
  const evs=(s.events||[]).slice(0,3);
  const feedHtml=evs.map(e=>'<p><b>'+String(Math.floor(e.at/60)).padStart(2,'0')+':'+String(Math.floor(e.at%60)).padStart(2,'0')+'</b> '+e.text+'</p>').join('');
  if(feed.innerHTML!==feedHtml)feed.innerHTML=feedHtml;
  if(modern&&real)$('mGoal').textContent='稳控 '+ownZ+'/7 点 · '+(me||them?(them?'对方':'我方')+'还需 '+Math.ceil(20-(me||them))+' 秒':'保持 20 秒')+' · 低于 '+Math.ceil(headcount(r)*.35)+' 人判负';
  $('mNext').textContent=nextHint;
  refreshFlags(s,s.battle?frontIds(s.battle.phase):[]);
  if(s.battle){
   const b=s.battle,ids=frontIds(b.phase),seconds=Math.max(0,Math.ceil(b.deadline-s.time));
   const own=ids.filter(i=>s.zones[i].secured).length;
   $('plaPhase').textContent=(tickets!=null?'蓝方兵力票 '+tickets+'　':'攻防　')+(b.phase+1)+' / 5';
   $('mTitle').textContent=(t?'防守':'进攻')+'　'+ids.map(i=>'ABCDEFGHI'[i]).join('  /  ')+'　剩 '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
   $('mTitle').textContent+='　'+(g.room?'联机':g.planning?'部署':g.auto?'自动协同':'手动指挥');
   if(b.overtimeAt!=null)$('mTitle').textContent+='　终点加时';
   else if(b.carried)$('mTitle').textContent+='　含结转 '+(b.carried%60?b.carried+'秒':b.carried/60+'分');
   const progress=ids.filter(i=>!s.zones[i].secured).map(i=>'ABCDEFGHI'[i]+' '+Math.floor(s.zones[i].held||0)+'/'+r.holdTime+'s').join(' · ');
   $('mGoal').textContent='蓝方稳固 '+own+'/'+ids.length+(progress?'　'+progress:'');
   $('mNext').textContent=b.op?'渗透 '+('ABCDEFGHI'[b.op.zone])+' · '+b.op.state+' '+Math.floor(b.op.progress)+'/8 秒':b.alarm>=0?'警报 · '+('ABCDEFGHI'[b.alarm])+' 信标异常':(t&&b.defence?'累计进场 '+b.arrived+'/'+b.defence[b.phase]+' 人　':'已进场 '+b.arrived+' 人　')+(b.queued?b.queued+' 队待补位':b.waiting?'下批约 '+b.next+' 秒':'后备 '+b.reserves+' 人');
   if(b.ledger&&!b.op&&!(b.alarm>=0)){
    const l=b.ledger;
    const arrival=b.waiting?t&&l.admission===0?'本段已满':b.next?'下批约 '+b.next+' 秒':'等待补位':'';
    $('mNext').textContent='待进 '+l.due+' 人 · 补员池 '+l.reserve+' 人'+(arrival?' · '+arrival:'')
   }
   $('mActions').hidden=true;missionCard.classList.toggle('urgent',seconds<40||b.alarm>=0)
  }
  if(c){
   $('mTitle').textContent='雨过五山　/　'+c.name;
   $('mGoal').textContent=c.goal;
   const job=s.sites?.find(b=>b.team===t&&b.built&&b.anchor==null)||s.zones.some(z=>z.team===t&&z.work?.team===t&&z.work.built&&!z.contest&&!(z.closed>s.time));
   $('mNext').textContent='稳控 '+ownZ+' 点　'+Math.floor(me||0)+' / '+c.seconds+' 秒'+(r.chapter===1?(job?'　工事 ✓':'　需建工事'):'')+'　剩 '+Math.ceil(r.limit-s.time)+' 秒';
  }
  if(show)bar.update(s)
 }

 return {closeBar:bar.closePop,dismissReport:()=>director.close(),reset:()=>{lastRefresh=0;director.close();bar.reset()},dispose:()=>{bar.dispose();guide.remove();floating.stop();director.dispose()},update,drawArrows,drawBubbles,setMode,
  keydown:k=>bar.keydown(k)||director.keydown(k),isEnabled:()=>enabled};
}
