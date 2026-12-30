import {drawObstacles} from './obstacleUI.js';
import {gameReach} from './contact.js';
import {frameCampus} from './zoom.js';
import {advanceMap} from './advanceMap13.js';
import {frontIds,limits} from './breakthrough.js';
import {PROJECTS} from './fieldworks.js';
import {expanded,measure as staffCount,role,headcount,post,chapters} from './organization.js';
import {drawFront} from './drawLine.js';
import {drawChains} from './frontDesk.js';
import {mapAir,coverage,skyLabels,infoAir} from './airHud.js';
import {airNames} from './aviation.js';
import './campusHud.css'
import {sectorsFor} from './battlefield.js'
import {createFog} from './fog.js'
import {taskName} from './directives.js'
import {equipment as eq,call,dist,clamp} from './sim.js'
import {$} from './dom.js';export {$};
import {assetURL} from './assets.js';
export const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(i=>('0'+i).slice(-2)).join(':');
const colors=['#8cddf9','#ff8d7c','#ffda8e'];
const postures={assault:'突击',scout:'侦察',guard:'警戒'};
const modes={breach:'破障',hold:'驻守',move:'机动',push:'推进',target:'锁定',return:'回撤'};
const detachment=['侦察分队','装甲分队','步兵分队','支援分队'],symbol=['侦','装','步','援'];
const unitLabel=u=>call(u)+' '+symbol[u.k];
const num=n=>String(n).padStart(2,'0');
const active=u=>u&&!u.hidden&&!u.out&&!u.dead;
const slots=s=>s.rules?.size??s.u.length/2;
const zonesOf=s=>s.rules?.mode==='eliminate'?[]:s.battle?frontIds(s.battle.phase).map(i=>s.zones[i]):s.zones;
const focusZone=(s,z)=>s.battle?frontIds(s.battle.phase).includes(z.i)&&!z.secured:s.rules?.mode!=='rotate'||s.activeZone===z.i;
const liveGroup=g=>g.lab?0:clamp(g.group||0,0,(g.s.rules.groupsPerWing?g.s.rules.armies*g.s.rules.groupsPerWing:slots(g.s)/4)-1);
const letters='ABCDEFGHI';
const isCampus=s=>s.rules?.field==='campus';
// Names and coordinates from the upstream navigation districts and
// content/campus/locations.json. Labels move in screen space only.
const districts=[
 ['中心区',-485,-138],['华山',-1080,-330],['泰山',952,497],['南区',-256,406],
 ['启林北',1200,-476],['启林南',934,-193],['燕山',-140,-515],['茶山',-199,693],
 ['历史建筑区',-815,46],['嵩山',-147,-106]
];
const localSites=[
 ['第三教学楼',-680,-88],['宁荫湖',-511,-234],['图书馆总馆',-493,-16],
 ['第一教学大楼',-855,-195],['红满堂',-680,115],['信息理学楼',-694,-385]
];
const sites=[...localSites,['华农牌坊',-134,557],['行政楼花径',-491,292],['五号楼',-953,22],
 ['惠泽亭',-822,233],['紫荆桥西',303,489],['工程学院',-1368,-137],['教师发展中心',-112,337],
 ['六一运动场',-249,-605],['第二教学楼',-1168,-183],['第六教学楼',-244,405],['竹园宾馆',-213,247],
 ['泰山七栋',882,537],['芷园食堂',740,430],['三角市',-334,100],['绿榕园',-352,159],
 ['综合训练馆',1314,-372],['启林南桥',1013,-469],['田家炳体育馆',-130,248],
 ['南区游泳馆',-10,502],['紫荆桥东',610,484],['稻香园',1237,-620],
 ['华山 12、13 栋',-1034,-385],['西园',-1106,-438],['西南门',-682,499]
];
const measure=d=>Math.round(d)+' m';
function box(c,x,y,w,h,text,col,bg='#19241bed',size=12){
 c.fillStyle=bg;c.strokeStyle=col;c.lineWidth=1;
 c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,3);c.fill();c.stroke();
 c.fillStyle=col;c.font='bold '+size+'px Microsoft YaHei';c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y)
}
function line(c,p,q,col,w=1){c.beginPath();c.lineWidth=w;c.moveTo(...p);c.lineTo(...q);c.strokeStyle=col;c.stroke()}
function ring(c,x,y,r,col,w=1,fill=''){c.strokeStyle=col;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.lineWidth=w;if(fill){c.fillStyle=fill;c.fill()}c.stroke()}
const glyph={
 air:'M12 2l1.5 7L22 14v2l-8.5-2L13 19l3 2v1l-4-1-4 1v-1l3-2-.5-5L2 16v-2l8.5-5z',
 lobby:'M11 5L4 12l7 7M5 12h15',
 follow:'M2 8V3h5m10 0h5v5m0 8v5h-5M7 21H2v-5M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
 wide:'M2 9l10-6 10 6-10 6zM2 14l10 6 10-6',
 map:'M2 5l7-2 6 3 7-2v15l-7 2-6-3-7 2zM9 3v15m6-12v15',
 lab:'M4 21l6-13V3m4 0v5l6 13H4M8 3h8M8 14h8',
 cinema:'M2 5h20v14H2zM2 9h20M2 15h20',
 move:'M3 21L10 3l3 8 8 3-18 7z',
 push:'M5 17l7-5 7 5M5 11l7-5 7 5',
 target:'M12 8V2M12 22v-6M2 12h6m8 0h6M4 12a8 8 0 1 1 16 0a8 8 0 1 1-16 0',
 defense:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6z M7 13l5-5 5 5 M12 9v8',
 smoke:'M4 16a4 4 0 0 1 1-7.8A5.5 5.5 0 0 1 15.8 7a4.2 4.2 0 0 1 3.7 7.8M6 19h12',
 hold:'M12 2l8 4v6q-1 7-8 10-7-3-8-10V6z',
 return:'M9 5l-6 6 6 6M4 11h11q6 0 6 8',
 all:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM15 18l2 2 5-6',
 breach:'M2 19h20M3 8q10-9 15 10M13 13l5 5 3-7',
 tutorial:'M12 6Q7 3 2 4v14q5-1 10 2 5-3 10-2V4q-5-1-10 2zm0 0v14',
};
const emblem='<svg viewBox="0 0 36 36" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.75" d="M18 1L33 9v17l-15 9-15-9V9z"/><path d="M5 24l7-12 3 5-2 3-1-2-3 6zm7 0L22 7l9 17h-4l-5-10-6 10zm7 0 3-5 3 5z" fill="currentColor"/></svg>';
const icon=id=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+glyph[id]+'"/></svg>';
const vehicle=i=>'<svg viewBox="0 0 44 26" class="unitIcon" fill="currentColor" aria-hidden="true"><path d="'+[
 'M2 18v-8h5V7h15l4 6h9l4 4v2h-4a5 5 0 0 0-10 0H16a5 5 0 0 0-10 0H2zM15 9v4h8l-3-4zM8 9v4h5V9zM7 20a4 4 0 1 1 8 0a4 4 0 1 1-8 0m19 0a4 4 0 1 1 8 0a4 4 0 1 1-8 0M10 6V4h7V2h2v2h8v1h-9v1z',
 'M2 17v-4h27l8 3v1zM7 12l2-5h3V5h6v2h6l3 2h16v1.8H27V12zM5 18h29l-5 5H9zM2 12V9h4v3z',
 'M15 10a7 7 0 1 1 14 0h1v2H14v-2zM17 13h11l-2 4h-8zM11 23v-3l6-3 4 6zm12 0 4-6 6 3v3zM31 14a5 5 0 1 0 1-8l-1 4h6v2h-6zm2 1h4l5 3v3h-7v-2l-4-2zM13 14a5 5 0 1 1-1-8l1 4H7v2h6zm-2 1H7l-5 3v3h7v-2l4-2z',
 'M2 11h26l11 6v1H2zM9 10l2-5h9l5 2h14v1H25v2zM6 21a3 3 0 1 1 6 0a3 3 0 1 1-6 0m8 0a3 3 0 1 1 6 0a3 3 0 1 1-6 0m8 0a3 3 0 1 1 6 0a3 3 0 1 1-6 0m8 0a3 3 0 1 1 6 0a3 3 0 1 1-6 0'
][i]+'" fill-rule="evenodd"/></svg>';
export function ui(g,f,P,B,bytes){
 $('hud').innerHTML=`
  <header>
   <div id="identity"><button id="lobby" title="返回作战准备" aria-label="返回作战准备">${icon('lobby')}<span>备战</span></button><button id="system13" title="存档、读取、光照和画质 · F8">系统</button>${emblem}<div class="brand">五山兵棋</div><div class="muted"><span id="mode">单人 · 蓝方</span></div></div>
   <div class="scores"><div class="score blue"><small>蓝方</small> <b id="blue">000</b><i id="blueProgress"></i></div><div id="chips" class="chips"></div><span id="elimTitle" hidden>击退</span><div class="score red"><b id="red">000</b> <small>红方</small><i id="redProgress"></i></div></div>
   <div id="timebar"><b id="clock" title="剩余时间">04:00</b><button id="pause" title="暂停或继续 · 空格">▶</button><button id="x1">1×</button><button id="x2">2×</button><button id="x4">4×</button><button id="auto" class="primary">自动推演</button><button id="room">联机</button><span id="ping" title="联机往返延迟" hidden></span><button id="sound" title="战场音效开关 · S">音效</button><button id="tutorial" title="新手教程">${icon('tutorial')}<span>教程</span></button><button id="help" title="操作说明">?</button></div>
  </header>
  <div class="tabs">
    <button id="follow" title="近景跟随 · F">${icon('follow')}<span>跟随</span><kbd>F</kbd></button>
    <button id="wide" title="俯瞰 · V">${icon('wide')}<span>俯瞰</span><kbd>V</kbd></button>
    <button id="map" title="态势图 · M">${icon('map')}<span>态势图</span><kbd>M</kbd></button>
    <button id="airToggle" hidden title="空中编队 · 5 / 6 / 7" aria-label="空中编队">${icon('air')}<span>航空</span></button>
    <button id="lab" title="遮挡与破坏测试">${icon('lab')}<span>试验场</span></button>
    <button id="quality" title="切换画质 · 自动 / 精细 / 流畅">自动</button>
    <button id="cinema" title="纯净模式 · Tab" aria-label="纯净模式">${icon('cinema')}</button>
  </div>
  <div id="guideBar" aria-live="polite"></div>
  <div class="panel" id="mission"><strong id="objective"></strong><span id="goal"></span><b id="rotation" hidden></b></div>
  <div id="tac" class="panel"><div class="head"><strong id="tName">战区概览</strong><small id="mapNote">北 ↑</small><button id="coverage" hidden title="显示我方的防空范围 · 空中选点时也标出已发现的对方防空单位大致范围 · I">防空圈</button><button id="expand">展开 ↗</button></div><canvas id="radar"></canvas></div>
  <div id="inspect" class="panel"><div class="head unit-summary"><b id="number"></b><strong id="name"></strong><span id="status"></span><button id="min" aria-controls="details" title="单位详情与事件记录">+</button></div>
   <div id="details" hidden>
    <div class="platform"><div class="stats"><span>战斗力</span><em id="hp"></em></div><div class="meter"><i id="bar"></i></div>
    <div class="stats"><span>速度</span><em id="speed"></em></div><div class="stats"><span>地面高程</span><em id="height"></em></div><div class="stats"><span>剩余路线</span><em id="range"></em></div><div class="stats"><span>交战判定</span><em id="los"></em></div>
    <div class="flex"><button id="safe">停止射击</button><button id="reach">范围圈</button></div></div>
    <div class="log"><div class="head"><strong>事件记录</strong></div><div id="events"></div></div>
   </div>
  </div>
  <div class="panel" id="flightDeck" hidden>
   <div class="airReadout"><b id="airTitle"></b><span id="airStats"></span></div>
   <div class="airButtons">
    ${airNames.map((n,i)=>'<button id="flight'+i+'"><kbd>'+(5+i)+'</kbd>'+n+'</button>').join('')}
    <button id="airRoute">巡查区<kbd>M</kbd></button>
    <button id="airFollow">跟随<kbd>F</kbd></button>
    <button id="silent" hidden title="切换侦察静默和自动对地射击 · Y">自动开火</button><button id="airDrop">投弹 <kbd>B</kbd></button>
    <button id="airHome">返航<kbd>R</kbd></button>
    <button id="ground">地面<kbd>Esc</kbd></button>
   </div>
  </div>
  <div class="panel" id="dock">
   <div class="squadbar">
    <div id="groups"></div>
    <button id="brigade" hidden title="切换当前加强连的连 · J"><span id="brigadeLabel">1连</span><kbd>J</kbd></button>
    <div id="strength"><span id="activeCount" title="当前在场分队 / 本方总编制"></span><span id="reserves" title="剩余补员次数"></span><em id="chosen"></em></div>
    <button id="formation" title="切换队形 D · 自动 / 横列 / 纵列"><i></i><span id="formationName">自动队形</span><kbd>D</kbd></button>
   </div>
   <div class="roster" id="roster"></div><div class="tools" id="tools"></div></div>
  <button id="raidNotice" title="点击定位预警范围" aria-live="polite" hidden></button>
  <div id="nav"><button id="north" title="朝北">N</button><button id="in" title="拉近">+</button><span id="zoom"></span><button id="out" title="拉远">−</button></div>
  <div id="test" class="check" hidden><div class="head"><strong>第三教学楼 · 弹道试验</strong></div>
   <div class="flex"><button id="wall">隔楼</button><button id="street">同路</button><button id="demoBreak">破坏演示</button></div>
   <p id="testResult"></p><div class="flex"><button id="shoot" class="primary">试射</button><button id="leaveLab">返回对局</button></div>
  </div>
  <div class="hint" id="hint"></div><div id="toast" hidden></div><div id="modal" hidden></div>`;
 $('chips').innerHTML=Array.from(letters,(letter,i)=>'<button '+(i>=g.s.zones.length?'hidden ':'')+'title="定位到'+(g.s.zones[i]?.name||letter)+'"><b>'+letter+'</b></button>').join('');
 $('groups').innerHTML=[1,2,3].map((n,i)=>'<button title="选择第'+n+'加强连 · '+'ZXC'[i]+'　Shift 加选"><kbd>'+'ZXC'[i]+'</kbd><strong>第'+n+'<span>加强</span>连</strong><i></i></button>').join('');
 $('roster').innerHTML=eq.map((e,i)=>'<button title="单击选中，双击跟随 · '+(i+1)+'"><b>0'+(i+1)+'</b>'+vehicle(i)+'<span>'+detachment[i]+'</span><small></small><div class="meter"><i></i></div></button>').join('');
 $('tools').innerHTML=[['all','全军','A'],['push','进攻','E'],['hold','固守','H'],['smoke','烟雾','W'],['defense','防空','Y'],['move','机动','Q',true],['target','锁定','T',true],['breach','破障','G',true],['return','回撤','R',true]].map(([id,n,k,adv])=>'<button id="'+id+'"'+(adv?' class="advTool"':'')+' title="'+(id==='breach'?'对地射击':id==='smoke'?'施放烟幕遮断直瞄':n)+' · '+k+'">'+icon(id)+n+'<kbd>'+k+'</kbd></button>').join('');
 $('inspect').querySelector('.unit-summary').addEventListener('click',e=>{if(e.target!==$('min'))$('min').click()});
 const map=new Image();map.src=assetURL('radar.webp');
 const frontCanvas=document.createElement('canvas');frontCanvas.width=64;frontCanvas.height=40;
 const frontCtx=frontCanvas.getContext('2d');
 let frontStamp=-1;
 function drawFrontline(c,pt,sc,s){
  const now=performance.now();
  if(now-frontStamp>260){
   frontStamp=now;
   const W=64,H=40,img=frontCtx.createImageData(W,H),d=img.data;
   const seeds=[];
   for(const z of zonesOf(s)||[])if(z.team===0||z.team===1)seeds.push([z.x,z.z,z.team? -1:1,190000]);
   for(const u of s.u||[])if(active(u))seeds.push([u.x,u.z,u.t? -0.55:0.55,68000]);
   const field=new Float32Array(W*H);
   if(seeds.length){
    for(let y=0;y<H;y++){
     const wz=-1152+(y+0.5)/H*1984;
     for(let x=0;x<W;x++){
      const wx=-1600+(x+0.5)/W*3200;
      let v=0;
      for(let k=0;k<seeds.length;k++){
       const [sx,sz,w0,r2]=seeds[k],dx=wx-sx,dz=wz-sz,d2=dx*dx+dz*dz;
       if(d2<r2*3.5)v+=w0*Math.exp(-d2/r2);
      }
      field[y*W+x]=v;
     }
    }
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const idx=y*W+x,v=field[idx],av=Math.abs(v);
     if(av<0.18)continue;
     const o=idx*4;
     if(v>0){d[o]=42;d[o+1]=136;d[o+2]=188;d[o+3]=Math.min(44,Math.round(av*28))}
     else{d[o]=188;d[o+1]=62;d[o+2]=52;d[o+3]=Math.min(44,Math.round(av*28))}
    }
   }
   frontCtx.putImageData(img,0,0);
  }
  const [x0,y0]=pt(-1600,-1152);
  c.save();c.imageSmoothingEnabled=true;
  c.drawImage(frontCanvas,x0,y0,3200*sc,1984*sc);
  c.restore();
 }
 let bitmap,closed=false;
 // Decode once at full resolution while the field loads. The radar samples
 // just its own world rectangle even at high zoom.
 if(typeof createImageBitmap==='function')map.decode().then(()=>createImageBitmap(map)).then(img=>{
  if(closed)img.close();else bitmap=img
 }).catch(()=>{});
 const canvas=$('overlay'),radar=$('radar'),pen=canvas.getContext('2d'),mc=radar.getContext('2d');
 let lens={x:-601,z:-128,scale:1},pins=[],mapPins=[],next=0,lastLog='',hoverMap=null;
 radar.addEventListener('pointermove',e=>{const r=radar.getBoundingClientRect();hoverMap=[e.clientX-r.left,e.clientY-r.top]});
 radar.addEventListener('pointerleave',()=>{hoverMap=null});
 const GRID_COLS='ABCDEFGHIJKLMNOP';
 function gridSpec(bounds,full){
  const [minX,minZ,maxX,maxZ]=bounds,cols=full?16:12,rows=10;
  return {minX,minZ,maxX,maxZ,cols,rows,cw:(maxX-minX)/cols,ch:(maxZ-minZ)/rows};
 }
 function drawGridLines(c,pt,sc,bounds,full,big){
  const {minX,minZ,maxX,maxZ,cols,rows,cw,ch}=gridSpec(bounds,full);
  const cellPx=cw*sc;
  c.save();
  if(big&&cellPx>=88){
   c.strokeStyle='rgba(123,183,206,0.14)';c.lineWidth=1;c.setLineDash([3,5]);
   for(let i=0;i<cols;i++){const x=minX+(i+0.5)*cw;const [px,py0]=pt(x,minZ),[,py1]=pt(x,maxZ);c.beginPath();c.moveTo(px,py0);c.lineTo(px,py1);c.stroke()}
   for(let j=0;j<rows;j++){const z=minZ+(j+0.5)*ch;const [px0,py]=pt(minX,z),[px1]=pt(maxX,z);c.beginPath();c.moveTo(px0,py);c.lineTo(px1,py);c.stroke()}
   c.setLineDash([]);
  }
  c.strokeStyle=big?'rgba(147,197,217,0.24)':'rgba(147,197,217,0.16)';c.lineWidth=1;
  for(let i=0;i<=cols;i++){const x=minX+i*cw;const [px,py0]=pt(x,minZ),[,py1]=pt(x,maxZ);c.beginPath();c.moveTo(px,py0);c.lineTo(px,py1);c.stroke()}
  for(let j=0;j<=rows;j++){const z=minZ+j*ch;const [px0,py]=pt(minX,z),[px1]=pt(maxX,z);c.beginPath();c.moveTo(px0,py);c.lineTo(px1,py);c.stroke()}
  if(big){
   let hCol=-1,hRow=-1;
   if(hoverMap){
    const wx=lens.x+(hoverMap[0]-c.canvas.clientWidth*0.5)/sc;
    const wz=lens.z+(hoverMap[1]-c.canvas.clientHeight*0.5)/sc;
    if(wx>=minX&&wx<=maxX&&wz>=minZ&&wz<=maxZ){
     hCol=Math.min(cols-1,Math.floor((wx-minX)/cw));
     hRow=Math.min(rows-1,Math.floor((wz-minZ)/ch));
    }
   }
   c.font='700 9px Consolas,monospace';c.textAlign='left';c.textBaseline='top';
   for(let j=0;j<rows;j++){
    for(let i=0;i<cols;i++){
     const [x0,y0]=pt(minX+i*cw,minZ+j*ch),[x1,y1]=pt(minX+(i+1)*cw,minZ+(j+1)*ch);
     if(i===hCol&&j===hRow){
      c.fillStyle='rgba(147,197,217,0.10)';c.fillRect(x0,y0,x1-x0,y1-y0);
      c.strokeStyle='rgba(147,197,217,0.82)';c.lineWidth=1.5;c.strokeRect(x0+0.5,y0+0.5,x1-x0-1,y1-y0-1);
      c.lineWidth=1;
     }
     if(x1-x0>=42&&y1-y0>=30){
      c.fillStyle=i===hCol&&j===hRow?'rgba(147,197,217,0.92)':'rgba(147,197,217,0.26)';
      c.fillText(GRID_COLS[i]+(j+1),x0+4,y0+3);
     }
    }
   }
  }
  c.restore();
 }
 function drawGridRulers(c,pt,sc,bounds,full,w,h){
  const {minX,minZ,maxX,maxZ,cols,rows,cw,ch}=gridSpec(bounds,full);
  const [mx0,my0]=pt(minX,minZ),[mx1,my1]=pt(maxX,maxZ);
  const barH=20,barW=22;
  const topY=Math.max(0,my0-barH);
  const leftX=Math.max(0,mx0-barW);
  let hCol=-1,hRow=-1,subKey='';
  if(hoverMap){
   const wx=lens.x+(hoverMap[0]-w*0.5)/sc,wz=lens.z+(hoverMap[1]-h*0.5)/sc;
   if(wx>=minX&&wx<=maxX&&wz>=minZ&&wz<=maxZ){
    const fx=(wx-minX)/cw,fz=(wz-minZ)/ch;
    hCol=Math.min(cols-1,Math.floor(fx));
    hRow=Math.min(rows-1,Math.floor(fz));
    const qx=fx-hCol<0.5?0:1,qz=fz-hRow<0.5?0:1;
    subKey='-'+(qz*2+qx+1);
   }
  }
  c.save();
  const rx0=Math.max(leftX+barW,mx0),rx1=Math.min(w,mx1);
  if(rx1>rx0){
   c.fillStyle='rgba(13,31,42,0.94)';c.fillRect(rx0,topY,rx1-rx0,barH);
   c.strokeStyle='rgba(123,183,206,0.68)';c.lineWidth=1;c.strokeRect(rx0+0.5,topY+0.5,rx1-rx0-1,barH-1);
   c.font='700 11px Consolas,"Microsoft YaHei",monospace';c.textAlign='center';c.textBaseline='middle';
   for(let i=0;i<cols;i++){
    const [x0]=pt(minX+i*cw,minZ),[x1]=pt(minX+(i+1)*cw,minZ);
    const cx=(x0+x1)*0.5;
    if(x0>rx0&&x0<rx1){c.beginPath();c.moveTo(x0,topY);c.lineTo(x0,topY+barH);c.stroke()}
    if(cx>rx0+6&&cx<rx1-6){
     if(i===hCol){
      c.fillStyle='#265760';c.fillRect(Math.max(rx0+1,x0+1),topY+1,Math.min(rx1-1,x1-1)-Math.max(rx0+1,x0+1),barH-2);
      c.fillStyle='#ffffff';
     }else c.fillStyle='#afd2e3';
     c.fillText(GRID_COLS[i],cx,topY+barH*0.5+0.5);
    }
   }
  }
  const ry0=Math.max(topY+barH,my0),ry1=Math.min(h,my1);
  if(ry1>ry0){
   c.fillStyle='rgba(13,31,42,0.94)';c.fillRect(leftX,ry0,barW,ry1-ry0);
   c.strokeStyle='rgba(123,183,206,0.68)';c.lineWidth=1;c.strokeRect(leftX+0.5,ry0+0.5,barW-1,ry1-ry0-1);
   c.font='700 11px Consolas,"Microsoft YaHei",monospace';c.textAlign='center';c.textBaseline='middle';
   for(let j=0;j<rows;j++){
    const [,y0]=pt(minX,minZ+j*ch),[,y1]=pt(minX,minZ+(j+1)*ch);
    const cy=(y0+y1)*0.5;
    if(y0>ry0&&y0<ry1){c.beginPath();c.moveTo(leftX,y0);c.lineTo(leftX+barW,y0);c.stroke()}
    if(cy>ry0+6&&cy<ry1-6){
     if(j===hRow){
      c.fillStyle='#265760';c.fillRect(leftX+1,Math.max(ry0+1,y0+1),barW-2,Math.min(ry1-1,y1-1)-Math.max(ry0+1,y0+1));
      c.fillStyle='#ffffff';
     }else c.fillStyle='#afd2e3';
     c.fillText(String(j+1),leftX+barW*0.5,cy+0.5);
    }
   }
  }
  c.fillStyle='#152e3c';c.fillRect(leftX,topY,barW,barH);
  c.strokeStyle='rgba(123,183,206,0.82)';c.strokeRect(leftX+0.5,topY+0.5,barW-1,barH-1);
  c.fillStyle='#afd2e3';c.font='700 10px Consolas,monospace';c.textAlign='center';c.textBaseline='middle';
  c.fillText('格',leftX+barW*0.5,topY+barH*0.5+0.5);
  const coordText=hCol>=0&&hRow>=0?`坐标 ${GRID_COLS[hCol]}${hRow+1}${subKey} · ${Math.round(cw)}m/格`:`网格 A-${GRID_COLS[cols-1]} / 1-${rows} · ${Math.round(cw)}m/格`;
  const compact=w<600;
  const text=compact?(hCol>=0?GRID_COLS[hCol]+(hRow+1)+subKey+' · ':'')+Math.round(cw)+'m/格':coordText;
  const bw=compact?(hCol>=0?107:69):172,bh=22,bx=w-bw-(compact?7:12),by=h-bh-10;
  c.fillStyle='rgba(13,31,42,0.92)';c.fillRect(bx,by,bw,bh);
  c.strokeStyle=hCol>=0?'#afd2e3':'rgba(123,183,206,0.55)';c.strokeRect(bx+0.5,by+0.5,bw-1,bh-1);
  c.fillStyle=hCol>=0?'#f5efd8':'#c8d4c5';c.font='700 11px Consolas,"Microsoft YaHei",monospace';
  c.textAlign='center';c.textBaseline='middle';c.fillText(text,bx+bw*0.5,by+bh*0.5+0.5);
  c.restore();
 }
 function drawMapBattle(c,pt,sc,s,bounds,full,w,h){
  c.save();
  // 1. Charred wrecks (destroyed vehicles) on the tactical map
  for(const wk of s.wrecks||[]){
   const [x,y]=pt(wk.x,wk.z);
   if(x<-10||x>w+10||y<-10||y>h+10)continue;
   c.strokeStyle='rgba(40,20,16,0.9)';c.lineWidth=2.6;
   c.beginPath();c.moveTo(x-3.5,y-3.5);c.lineTo(x+3.5,y+3.5);c.moveTo(x+3.5,y-3.5);c.lineTo(x-3.5,y+3.5);c.stroke();
   c.strokeStyle=wk.t?'rgba(210,80,72,0.72)':'rgba(120,160,185,0.72)';c.lineWidth=1.2;
   c.beginPath();c.moveTo(x-3,y-3);c.lineTo(x+3,y+3);c.moveTo(x+3,y-3);c.lineTo(x-3,y+3);c.stroke();
  }
  // 2. Active tactical smoke clouds (visual LOS blockers)
  for(const sm of s.smokes||[]){
   if(sm.until<=s.time)continue;
   const [x,y]=pt(sm.x,sm.z),r=Math.max(5,(sm.r||11)*sc);
   if(x<-r||x>w+r||y<-r||y>h+r)continue;
   const fade=Math.min(1,(sm.until-s.time)/2.5);
   c.fillStyle=`rgba(214,222,212,${(0.32*fade).toFixed(2)})`;
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
   c.strokeStyle=`rgba(235,240,232,${(0.52*fade).toFixed(2)})`;c.lineWidth=1;c.setLineDash([3,3]);
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();c.setLineDash([]);
  }
  // 3. Live ballistic tracer streaks & impact blast rings
  for(const fx of s.fx||[]){
   const age=s.time-fx.t;
   if(age<0||age>fx.duration+0.9)continue;
   if(fx.a&&fx.b&&!fx.done){
    const frac=Math.min(1,age/Math.max(0.02,fx.duration));
    const [x0,y0]=pt(fx.a[0],fx.a[2]),[x1,y1]=pt(fx.b[0],fx.b[2]);
    const hx=x0+(x1-x0)*frac,hy=y0+(y1-y0)*frac;
    const tx=x0+(x1-x0)*Math.max(0,frac-0.38),ty=y0+(y1-y0)*Math.max(0,frac-0.38);
    c.strokeStyle=fx.raid?'#ff6b4a':'#ffd278';c.lineWidth=fx.raid?2.4:1.6;
    c.beginPath();c.moveTo(tx,ty);c.lineTo(hx,hy);c.stroke();
   }
   if(fx.done&&fx.b){
    const bAge=s.time-(fx.t+fx.duration);
    if(bAge>=0&&bAge<0.85){
     const [bx,by]=pt(fx.b[0],fx.b[2]),k=bAge/0.85;
     const maxR=fx.raid?Math.max(16,18*sc):fx.blast?Math.max(10,11*sc):5;
     c.strokeStyle=`rgba(255,${fx.raid?110:180},70,${(1-k).toFixed(2)})`;c.lineWidth=fx.raid?2.2:1.4;
     c.beginPath();c.arc(bx,by,2+k*maxR,0,Math.PI*2);c.stroke();
     if(k<0.35){
      c.fillStyle=`rgba(255,235,165,${(0.7*(1-k/0.35)).toFixed(2)})`;
      c.beginPath();c.arc(bx,by,fx.raid?5.5:3,0,Math.PI*2);c.fill();
     }
    }
   }
  }
  // 4. Live Artillery / Remote Smoke Targeting Reticle (before click!)
  if((g.mode==='art_he'||g.mode==='art_smoke')&&hoverMap){
   const [hx,hy]=hoverMap;
   const wx=lens.x+(hx-w*0.5)/sc,wz=lens.z+(hy-h*0.5)/sc;
   const isSmoke=g.mode==='art_smoke';
   const rad=Math.max(14,(isSmoke?22:28)*sc);
   const observed=s.u.some(u=>u.t===g.team&&!u.dead&&!u.out&&Math.hypot(u.x-wx,u.z-wz)<=u.vision*1.05);
   const col=isSmoke?'#e6e2d5':'#ff4d4f';
   c.fillStyle=isSmoke?'rgba(230,226,213,0.14)':'rgba(184,28,34,0.18)';
   c.beginPath();c.arc(hx,hy,rad,0,Math.PI*2);c.fill();
   c.strokeStyle=col;c.lineWidth=1.8;c.setLineDash([6,4]);
   c.beginPath();c.arc(hx,hy,rad,0,Math.PI*2);c.stroke();c.setLineDash([]);
   c.beginPath();c.moveTo(hx-10,hy);c.lineTo(hx+10,hy);c.moveTo(hx,hy-10);c.lineTo(hx,hy+10);c.stroke();
   const {minX,minZ,maxX,maxZ,cols,rows,cw,ch}=gridSpec(bounds,full);
   let gc='';
   if(wx>=minX&&wx<=maxX&&wz>=minZ&&wz<=maxZ){
    const fx=(wx-minX)/cw,fz=(wz-minZ)/ch,ci=Math.min(cols-1,Math.floor(fx)),ri=Math.min(rows-1,Math.floor(fz));
    gc=`${GRID_COLS[ci]}${ri+1}-${(fz-ri<0.5?0:1)*2+(fx-ci<0.5?0:1)+1} 格 · `;
   }
   const tag=gc+(isSmoke?'远程烟幕 22m':observed?'155mm 侦察校射（高精度）':'155mm 概略射击');
   box(c,clamp(hx,105,w-105),Math.max(34,hy-rad-14),Math.max(165,tag.length*9.5),20,tag,observed&&!isSmoke?'#74e08a':col,'rgba(20,28,22,0.95)',11);
  }
  c.restore();
 }
 function drawMapHoverUnit(c,pt,sc,s,w,h){
  if(!hoverMap||['site','drop','hunt','art_he','art_smoke'].includes(g.mode))return;
  const [hx,hy]=hoverMap;
  let best=null,bestD=18;
  for(const u of s.u){
   if(!active(u))continue;
   const [ux,uy]=pt(u.x,u.z),d=Math.hypot(ux-hx,uy-hy);
   if(d<bestD){bestD=d;best={u,ux,uy}}
  }
  if(!best)return;
  const {u,ux,uy}=best,e=eq[u.k],maxHp=u.maxHp||e.hp;
  const hpPct=Math.round(100*u.hp/maxHp),morPct=Math.max(0,100-Math.round(u.sup||0));
  c.save();
  // Weapon firing range ring
  c.strokeStyle=u.t===g.team?'rgba(229,197,115,0.52)':'rgba(235,88,82,0.52)';
  c.lineWidth=1.2;c.setLineDash([5,4]);
  c.beginPath();c.arc(ux,uy,e.range*sc,0,Math.PI*2);c.stroke();c.setLineDash([]);
  // Crisp military inspector tooltip
  const star=u.vet>=2?' ★★':u.vet>=1?' ★':'';
  const line1=`${unitLabel(u)}${star} · 射程 ${e.range}m`;
  const line2=`${u.people!=null?u.people+' 人 · ':''}状态 ${hpPct}% · 士气 ${morPct}%${u.kills?' · 战果 '+u.kills:''}`;
  const tw=178,th=38,tx=clamp(ux+14,28,w-tw-12),ty=clamp(uy-48,26,h-th-36);
  c.fillStyle='rgba(20,30,22,0.95)';c.fillRect(tx,ty,tw,th);
  c.strokeStyle=u.t===g.team?'#e5c573':'#e05257';c.lineWidth=1.2;c.strokeRect(tx+0.5,ty+0.5,tw-1,th-1);
  c.fillStyle=u.t===g.team?'#4a95c9':'#d62b32';c.fillRect(tx,ty,3,th);
  c.fillStyle='#f4f0e4';c.font='700 11px "Microsoft YaHei",sans-serif';c.textAlign='left';c.textBaseline='top';
  c.fillText(line1,tx+9,ty+6);
  c.fillStyle='#c2cbbd';c.font='10.5px Consolas,"Microsoft YaHei",sans-serif';
  c.fillText(line2,tx+9,ty+21);
  c.restore();
 }
 function ctx(canvas,c){
   let w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,devicePixelRatio);
   if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)}
   c.setTransform(r,0,0,r,0,0);c.clearRect(0,0,w,h);return [w,h]
 }
 function paths(c,project,small){
  // Focus the order preview on the selection. Other armies retain a fine line on the map.
  const team=!small&&g.team===0?'#d4b668':colors[g.team],mini=small&&!g.big,full=isCampus(g.s);
  const mass=!!g.s.battle&&g.s.u.filter(active).length>36;
  const aggregate=full&&(small&&lens.scale<.7||mass&&g.selected.length>8);
  const plotted=new Set();
  for(let u of g.s.u)if(u.t===g.team&&active(u)&&u.path?.length){
   const chosen=g.selected.includes(u.i);
   if(mass&&!chosen)continue;
   if(full&&!small&&dist(u,f.rig)>Math.max(130,f.rig.d*1.32))continue;
   if(aggregate){
    const end=u.path.at(-1);
    const key=mass?u.army+'-'+(g.s.tasks[u.i]?.zone??'move'):[u.army,chosen,Math.round(end[0]/60),Math.round(end[1]/60)].join('/');
    if(plotted.has(key))continue;
    plotted.add(key)
   }
   if(!small&&!chosen&&f.rig.d<105)continue;
   let prev=project(u.x,u.z),first=true;
   c.setLineDash(chosen?[6,4]:[3,5]);
   for(let j=0;j<u.path.length;j++){
    const [x,z]=u.path[j];
    if(full&&!small&&Math.hypot(x-f.rig.x,z-f.rig.z)>Math.max(160,f.rig.d*1.55)){prev=null;continue}
    const q=project(x,z);
    if(aggregate&&prev&&q&&j<u.path.length-1&&Math.hypot(q[0]-prev[0],q[1]-prev[1])<4)continue;
    if(q&&prev){
     if(!mini&&chosen)line(c,prev,q,'#1f2e229e',3.8);
     line(c,prev,q,chosen?team:team+'b2',chosen?(mini?1.3:2.25):1.3);
     if(first&&chosen&&!mini){
      const dx=q[0]-prev[0],dy=q[1]-prev[1],d=Math.hypot(dx,dy);
      if(d>44){
       const a=prev[0]+dx*.5,b=prev[1]+dy*.5;
       c.setLineDash([]);
       for(let s of [-1,1])line(c,[a,b],[a-(dx*6+s*dy*3)/d,b-(dy*6-s*dx*3)/d],team,1.7);
       c.setLineDash([6,4]);first=false
      }
     }
    }
    prev=q;
   }
   c.setLineDash([]);
   if(chosen&&!mini&&prev)ring(c,...prev,4,team,1.5,'#1d2b20')
  }
 }
 const shade=document.createElement('canvas'),fog=shade.getContext('2d');
 const visibility=createFog(P,eq,bytes);
 function resetRadar(){
  visibility.reset();mapPins=[];pins=[];next=-1;
  mc.clearRect(0,0,radar.width,radar.height);pen.clearRect(0,0,canvas.width,canvas.height)
 }
 function dimMap(w,h,pt,big){
  if(g.lab)return;
  const party=g.s.u.filter(u=>u.t===g.team&&active(u));
  const fans=visibility.update(g,party);
  const r=big?.5:1;
  if(shade.width!==Math.ceil(r*w)||shade.height!==Math.ceil(r*h)){shade.width=Math.ceil(r*w);shade.height=Math.ceil(r*h)}
  fog.setTransform(r,0,0,r,0,0);fog.globalCompositeOperation='source-over';fog.fillStyle='#121913';fog.fillRect(0,0,w+2,h+2);
  fog.globalCompositeOperation='destination-out';
  for(const u of party){
   const fan=fans.get(u.i)?.fan;
   if(fan){
    fog.beginPath();
    for(let i=0;i<fan.length;i+=2)fog.lineTo(...pt(fan[i],fan[i+1]));
    fog.closePath();fog.fill()
   }
   fog.beginPath();fog.arc(...pt(u.x,u.z),Math.max(4,lens.scale*3),0,Math.PI*2);fog.fill()
  }
  // The halo is indicative. Only server-tested contacts get markers.
  fog.globalAlpha=.64;
  for(const a of g.s.air||[])if(a.mode!=='ready'&&a.mode!=='down'){
   fog.beginPath();fog.arc(...pt(a.x,a.z),lens.scale*a.scan,0,Math.PI*2);fog.fill()
  }
  fog.globalAlpha=1;
  mc.globalAlpha=isCampus(g.s)?big?.42:.3:.6;mc.drawImage(shade,0,0,w,h);mc.globalAlpha=1
 }
 let previousMapWidth=0,previousMapHeight=0;
 function overview(){
  let [w,h]=ctx(radar,mc);if(!w||!h)return;
  let big=g.big;
  const mass=slots(g.s)>4,large=slots(g.s)>12,full=isCampus(g.s),radius=g.s.rules.radius??20;
  if(full){
   const base=Math.min((w-64)/3200,(h-58)/1984);
   const resized=big&&previousMapWidth&&(previousMapWidth!==w||previousMapHeight!==h);
   if(big){previousMapWidth=w;previousMapHeight=h}
   if(big&&(g.frameMap13||resized)&&base>0){
    // Keep the active sector inside the short viewport after an orientation change.
    if(h<280&&w>h*2&&g.mz>=2&&g.mz<5.6)g.mz=Math.min(5.6,Math.max(g.mz,(w-50)/(base*1750)));
    if(!g.frameMap13)g.frameMap13={};
    // One-time framing leaves manual pans, flag centering and zoom anchors alone.
    frameCampus(g,w,h)
    if(g.frameMap13.anchor)g.frameMap13.anchor.splice(0,3,g.mx,g.mz0,g.mz);
    g.frameMap13=null
   }
   lens.scale=big?base*(g.mz||1):Math.min((w-2)/3200,(h-2)/1984);
   lens.x=big?g.mx:0;lens.z=big?g.mz0:-160
  }else{
   lens.scale=big?Math.min((w-64)/(mass?404:385),(h-58)/(mass?258:235))*g.mz:Math.min(w/(mass?366:300),h/(mass?248:190));
   lens.x=big?g.mx+(w<570&&g.planning?(g.team?42:-42):0):-600;lens.z=big?g.mz0:-130
  }
  if(!big&&g.s.battle){
   const [x0,z0,x1,z1]=limits(g.team,g.s.battle.phase);
   lens.x=(x0+x1)*.5;lens.z=(z0+z1)*.5;lens.scale=Math.min(w/(x1-x0),h/(z1-z0))
  }
  const sc=lens.scale,pt=(x,z)=>[w*.5+(x-lens.x)*sc,h*.5+(z-lens.z)*sc];
  const massMap=big&&!!g.s.battle&&sc<4.5&&g.s.u.filter(active).length>36;
  const farMap=full&&(sc<.64||massMap),compact=full&&(w<570||h<335);
  const bounds=full?[-1600,-1152,1600,832]:[-880,-470,-160,180];
  const [minX,minZ,maxX,maxZ]=bounds,[ox,oy]=pt(minX,minZ);
  const reserved=[],contacts=[],objectivePins=[],labels=[],named=new Set();
  const free=(x,y,dx,dy)=>x>dx+2&&x<w-dx-2&&y>dy+1&&y<h-dy-1&&
    !reserved.some(q=>Math.abs(q.x-x)<q.w+dx+2&&Math.abs(q.y-y)<q.h+dy+1);
  const reserve=(x,y,dx,dy)=>reserved.push({x,y,w:dx,h:dy});
  mapPins=[];
  mc.fillStyle=full?'#101b14':'#1a261c';mc.fillRect(0,0,w,h);
  if(map.naturalWidth){
   const [x,y]=pt(-1600,-1152),sx=Math.max(0,-x/sc),sy=Math.max(0,-y/sc);
   const dx=Math.min(3200,(w-x)/sc)-sx,dy=Math.min(1984,(h-y)/sc)-sy;
   // The source albedo is 4000×2480 pixels while its footprint is 3200×1984 m.
   const kx=map.naturalWidth/3200,ky=map.naturalHeight/1984;
   mc.globalAlpha=full?.85:big?.68:.82;
   if(dx>0&&dy>0)mc.drawImage(bitmap||map,sx*kx,sy*ky,dx*kx,dy*ky,x+sx*sc,y+sy*sc,dx*sc,dy*sc);
   mc.globalAlpha=1
  }
  dimMap(w,h,pt,big);
  if(full&&big){mc.fillStyle='rgba(14,30,19,.09)';mc.fillRect(0,0,w,h)}
  if(full&&big&&g.s.rules?.mode==='control')drawFrontline(mc,pt,sc,g.s);
  if(full&&sc<1.4)drawChains(mc,pt,g.s,!big);
  if(big&&g.hoiArrows)g.hoiArrows(mc,pt,sc,g.s);
  drawGridLines(mc,pt,sc,bounds,full,big);
  if(big){
   mc.lineWidth=1.4;mc.strokeStyle='#ddc47294';mc.strokeRect(ox,oy,(maxX-minX)*sc,(maxZ-minZ)*sc);
   if(!g.showcase)reserve(w/2,h-17,Math.min(w/2,181),16);
   if(g.reach)for(let u of g.s.u)if(active(u)&&g.selected.includes(u.i))ring(mc,...pt(u.x,u.z),gameReach(g.s,u,eq)*sc,colors[u.t],1,'#c8a24a18')
  }
  if(g.s.battle&&big&&sc<1.85){
   advanceMap(mc,pt,g.s.battle.phase,compact?.72:1.05,Math.min(1,(1.85-sc)*.95))
  }
  if((big||full)&&g.planning&&!g.lab){
   const areas=sectorsFor(g.s.rules,g.team),tint=colors[g.team];
   areas.forEach(([x0,z0,x1,z1],k)=>{
    const [left,top]=pt(x0,z0),w0=(x1-x0)*sc,h0=(z1-z0)*sc;
    if(left>w||left+w0<0||top>h||top+h0<0)return;
    const emphasis=g.mode==='deploy';
    mc.save();
    mc.fillStyle=tint+(emphasis?'32':'17');mc.fillRect(left,top,w0,h0);
    mc.lineWidth=big?(emphasis?2.4:1.3):1;mc.strokeStyle=tint+(emphasis?'ff':'bd');
    if(big&&!emphasis)mc.setLineDash([7,4]);
    mc.strokeRect(left,top,w0,h0);mc.restore();
    if(big&&(!compact||!full||emphasis||sc>.4)){
     const text=areas.length>1?'部署区 '+(k+1):g.team?'红方部署区':'蓝方部署区',width=areas.length>1?55:78;
     const ax=clamp(left+w0/2,width/2+4,w-width/2-4),ay=top<21?top+h0+10:top-10;
     if(free(ax,ay,width/2,8)){
      box(mc,ax,ay,width,16,text,tint,'#1b271ede',10);
      reserve(ax,ay,width/2,8)
     }
    }
   })
  }
  paths(mc,pt,true);
  for(const m of g.s.smokes||[])if(m.until>g.s.time){
   const [x,y]=pt(m.x,m.z),rr=Math.max(4,m.r*sc);
   ring(mc,x,y,rr,'#dce9f088',1.2,'#dce9f038');
  }
  for(const u of g.s.u)if(active(u)&&(!g.lab||u.i===1||u.i===5)){
    const [x,y]=pt(u.x,u.z);
    if(x>=0&&x<=w&&y>=0&&y<=h)contacts.push({x,y,i:u.i,r:farMap?4:6})
  }
  if(full)coverage(mc,g,pt,sc);
  const rally=g.s.rules.mode==='eliminate';
  const ops=big&&!g.lab?g.selected.map(i=>[g.s.plans?.[i],g.s.tasks[i]]).filter(([p])=>p):[];
  const objectives=g.lab?[]:(big?g.s.zones:zonesOf(g.s));
  const overviewScale=full&&big&&sc<.15;
  const badge=overviewScale?Math.max(10,Math.min(15,sc*138)):big?compact?16:22:full?9:15;
  if(full&&big){
   // Text and order hitboxes must stay clear of the rulers and message strip.
   const gx=Math.max(0,ox-22),gy=Math.max(0,oy-20);
   reserve(gx+11,h*.5,11,h*.5);reserve(w*.5,gy+10,w*.5,10);
   reserve(w-94,h-21,91,14);
   if(w>620)reserve(91,h-(g.hoiMode?.()&&h>300?64:19),64,16)
  }
  for(const z of objectives){
    const [x,y]=pt(z.x,z.z);
    if(x<-badge||x>w+badge||y<-badge||y>h+badge)continue;
    reserve(x,y,badge/2+2,badge/2+2);
    if(big)objectivePins.push({x,y,z,w:badge/2+2,h:badge/2+2})
  }
  for(const z of objectives){
   const [x,y]=pt(z.x,z.z),on=!rally&&focusZone(g.s,z),col=on?colors[z.team<0?2:z.team]:z.secured?'#75d3f3':'#b2bfca';
   const focused=g.s.activeZone===z.i;
   if(on){
    const r=Math.max(full&&big?badge*.63:0,radius*sc);
    ring(mc,x,y,r,col,focused?2:1,col+'1c');
    if(focused)ring(mc,x,y,r+3,col+'70',1)
   }
   if(x<-badge||x>w+badge||y<-badge||y>h+badge)continue;
    const inactive=g.s.battle&&!on,sz=inactive?Math.max(10,badge-4):badge;
    box(mc,x,y,sz,sz,letters[z.i],col,on?'#172919':'#17251dd9',big?overviewScale?9:compact?11:inactive?12:13:full?8:10);
   if(big&&z.work&&!overviewScale){
    const a=z.work;
    box(mc,x,y+badge*.5+11,42,15,PROJECTS[a.kind].name.slice(0,2)+(a.built?'':a.paused?'停':'建'),col,'#122019',10)
   }
   const now=ops.filter(([,task])=>task?.zone===z.i);
   const next=ops.some(([p])=>p.phase===1&&p.second.kind!=='focus'&&p.second.zone===z.i);
   const stage=now.length?next?'Ⅰ → Ⅱ':now.every(([p])=>p.phase===2)?'Ⅱ 当前':now.every(([p])=>p.phase===1)?'Ⅰ 当前':'当前':next?'Ⅱ 后续':'';
   if(!big||overviewScale)continue;
   if(full&&(focused||stage||!compact||sc>.45)||!full&&stage&&w>=520){
    const prefix=z.secured?'✓ ':inactive&&!compact&&Math.floor(z.i/2)===g.s.battle.phase+1&&sc>.55?'下段 · ':'';
    const name=prefix+(full?z.name:'')+(full&&stage?'  ':'')+stage;
    const dx=Math.ceil(name.length*5.6)+6,off=dx+badge/2+4;
    const accent=stage?now.length?colors[g.team]:'#f8d58a':col;
    const spot=[[x+off,y],[x-off,y],[x,y-24],[x,y+24]].find(([a,b])=>
      free(a,b,dx,10)&&!contacts.some(p=>Math.abs(p.x-a)<dx+3&&Math.abs(p.y-b)<12));
    if(spot){
      const [a,b]=spot;
      reserve(a,b,dx,10);
      named.add(z.name);
      box(mc,a,b,dx*2,18,name,accent,'#101e16ef',11);
      objectivePins.push({x:a,y:b,z,w:dx,h:9})
    }
   }
  }
  // At campus scale merge nearby friendly contacts by army. Opposing contacts
  // have no aggregated strength counter. Only visible units ever enter this list.
  if(big){
   const phone=w<570&&large;
   const groups=[];
   for(const p of contacts){
    const u=g.s.u[p.i],army=u.army??Math.floor(u.group/(g.s.rules.brigades||1));
    const singled=massMap&&g.selected.length<=6&&g.selected.includes(u.i);
    if(massMap&&u.t!==g.team)continue;
    const nearby=!singled&&farMap&&u.t===g.team&&groups.find(q=>q.own&&!q.singled&&q.army===army&&Math.hypot(q.x-p.x,q.y-p.y)<(massMap?92:compact?30:46));
    if(!nearby){
      groups.push({...p,army,singled,own:u.t===g.team,members:[u.i],worldX:u.x,worldZ:u.z});
      continue
    }
    nearby.members.push(u.i);
    const n=nearby.members.length;
    nearby.x+=(p.x-nearby.x)/n;nearby.y+=(p.y-nearby.y)/n;
    nearby.worldX+=(u.x-nearby.worldX)/n;nearby.worldZ+=(u.z-nearby.worldZ)/n
   }
   groups.sort((a,b)=>Number(b.singled)-Number(a.singled)||b.members.length-a.members.length||a.y-b.y||a.x-b.x);
   for(const p of groups){
    if(overviewScale)break;
    const {x,y,i,members}=p,u=g.s.u[i],cluster=members.length>1;
    const half=cluster?compact?21:27:phone?14:w<670||large?19:24;
    if(massMap&&(labels.length>=12||!cluster&&!p.singled))continue;
    if(farMap&&!p.singled&&!cluster&&labels.some(a=>Math.hypot(a.x-x,a.y-y)<27))continue;
    let best=Infinity,px=x,py=y;
    const max=massMap?70:farMap?cluster?45:14:large?180:100;
    for(let j=0;j<max;j++){
      const r=18+Math.floor(j/10)*16,dir=(j%10+.33*Math.floor(j/10))*PI/5;
      const X=clamp(x+Math.sin(dir)*r,half+2,w-half-2),Y=clamp(y-Math.cos(dir)*r,12,h-12);
      let cost=r+(j%10)*.12;
      for(const q of reserved)if(Math.abs(q.x-X)<half+q.w+3&&Math.abs(q.y-Y)<q.h+13)cost+=1000;
      if(cost>=best)continue;
      for(const q of contacts)if(Math.abs(q.x-X)<half+4&&Math.abs(q.y-Y)<14)cost+=82;
      if(cost<best){px=X;py=Y;best=cost}
      if(best<=r+1.2)break
    }
    if(best>900)continue;
    const label={x:px,y:py,i,w:half,h:10};
    if(cluster)Object.assign(label,{army:p.army,cluster:true,members,worldX:p.worldX,worldZ:p.worldZ});
    reserved.push(label);labels.push(label);
    line(mc,[x,y],[px,py],colors[u.t]+'c5',1.2)
   }
   const features=overviewScale?[]:full?sc<.55?districts:[...districts,...sites]:localSites;
   for(const [name,x,z] of features){
    if(full&&named.has(name))continue;
    const [X,Y]=pt(x,z),area=full&&districts.some(d=>d[0]===name);
    const size=compact?10:area?13:12,dx=Math.ceil(name.length*size/2)+4;
    if(X<dx||X>w-dx||Y<10||Y>h-10)continue;
    const shifts=area?[0,-18,18,-36,36]:[0,-13,13];
    const dy=shifts.find(t=>free(X,Y+t,dx,8)&&!contacts.some(p=>Math.abs(p.x-X)<dx+2&&Math.abs(p.y-Y-t)<11));
    if(dy===undefined)continue;
    reserve(X,Y+dy,dx,8);
    mc.save();mc.font='600 '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    mc.textAlign='center';mc.textBaseline='middle';mc.lineJoin='round';
    mc.strokeStyle='#131c15cc';mc.lineWidth=3;mc.strokeText(name,X,Y+dy);
    mc.fillStyle=area?'#e5c573':'#e2ece6';mc.fillText(name,X,Y+dy);mc.restore()
   }
  }
  for(const {x,y,i} of contacts){
   const u=g.s.u[i],selected=g.selected.includes(i),col=colors[u.t];
   const sz=massMap?2.8:farMap?big?3.2:2.1:big?4.4:3.2;
   mc.save();
   if(selected&&(!massMap||g.selected.length<=8)){mc.strokeStyle='#f5efd8';mc.lineWidth=1.3;mc.beginPath();mc.arc(x,y,sz+2.6,0,Math.PI*2);mc.stroke()}
   mc.fillStyle=col;mc.strokeStyle='#141d16';mc.lineWidth=1;
   if(u.k===1){
    // Main Battle Tank: armored square counter
    mc.fillRect(x-sz,y-sz*.8,sz*2,sz*1.6);mc.strokeRect(x-sz,y-sz*.8,sz*2,sz*1.6);
   }else if(u.k===0){
    // Recon: diamond counter
    mc.beginPath();mc.moveTo(x,y-sz*1.15);mc.lineTo(x+sz*1.15,y);mc.lineTo(x,y+sz*1.15);mc.lineTo(x-sz*1.15,y);mc.closePath();mc.fill();mc.stroke();
   }else if(u.k===3){
    // Support / AA: upward triangle counter
    mc.beginPath();mc.moveTo(x,y-sz*1.15);mc.lineTo(x+sz*1.1,y+sz*.95);mc.lineTo(x-sz*1.1,y+sz*.95);mc.closePath();mc.fill();mc.stroke();
   }else{
    // Infantry: circle counter
    mc.beginPath();mc.arc(x,y,sz*.92,0,Math.PI*2);mc.fill();mc.stroke();
   }
   mc.restore();
  }
  for(const p of labels){
   const u=g.s.u[p.i],chosen=p.cluster?p.members.some(i=>g.selected.includes(i)):g.selected.includes(p.i);
   const name=p.cluster?(p.army+1)+(g.s.rules.pace==='realism'?'营 ×':'连 ×')+p.members.length:p.w===14?call(u).slice(1):p.w<=19?call(u):unitLabel(u);
   box(mc,p.x,p.y,p.w*2,p.h*2,name,chosen?'#fff':colors[u.t],chosen?u.t?'#843d33':'#126268':'#17251cef',11)
  }
  if(big)drawMapBattle(mc,pt,sc,g.s,bounds,full,w,h);
  if(big&&g.s.battle)for(const z of g.s.zones)if(focusZone(g.s,z)){
   const [x,y]=pt(z.x,z.z);ring(mc,x,y,clamp(sc*96,6.4,21),'#ffe19d',overviewScale?1.2:2);
   if(g.mode==='infil')box(mc,x,y-34,48,17,z.team===g.team?'己方':'接入','#ffe19d','#1d2b21',11)
  }
  if(big&&g.s.sites)for(const b of g.s.sites){
   const [x,y]=pt(b.x,b.z);
   box(mc,x,y,Math.max(13,sc*b.dx*2),Math.max(13,sc*b.dz*2),b.built?({aid:'+',cover:'▰',tower:'塔',stop:'障',sand:'墙',nest:'机'})[b.kind]:'⋯',colors[b.team],'#122019',10)
  }
  if(big&&g.mode==='site'&&g.ghost){
   const b=g.ghost,[x,y]=pt(b.x,b.z),k=b.why?'#ff8877':'#a2f3c2';
   box(mc,x,y,Math.max(3,sc*b.dx*2),Math.max(3,sc*b.dz*2),'',k,k+'44',10);
   box(mc,x,y-29,145,24,b.why||'可施工 · R 转向',k,'#15261cef',12)
  }
  mapAir(mc,g,pt,sc,radar,lens,w,h);
  if(g.hoiBubbles&&big)g.hoiBubbles(mc,pt,sc,g.s,w,h,[...objectivePins,...labels]);
  if(big&&!drawObstacles(mc,g,pt,sc,w,h,hoverMap)&&g.mode!=='breach')drawMapHoverUnit(mc,pt,sc,g.s,w,h);
  if(big&&g.s.battle)for(const {x,y,z} of objectivePins){
   if(!focusZone(g.s,z))continue;
   const center=pt(z.x,z.z);if(x!==center[0]||y!==center[1])continue;
   box(mc,x,y,badge,badge,letters[z.i],colors[z.team<0?2:z.team],'#17271b',overviewScale?9:compact?11:14)
  }
  if(big)for(const a of g.s.air||[])if(a.mode!=='down'){
   const [x,y]=pt(a.x,a.z);mapPins.push({x,y,plane:a.k,w:11,h:11})
  }
  if(big)mapPins.push(...labels,...objectivePins,...contacts);
  let {x,z,angle}=f.rig,o=pt(x,z);if(!big){
   const r=full?14:27;
   mc.beginPath();mc.moveTo(...o);mc.arc(...o,r,PI/2-angle-.65,PI/2-angle+.65);mc.closePath();mc.fillStyle='#fffacd30';mc.fill();mc.strokeStyle='#fff4c4';mc.stroke();
   ring(mc,...o,full?3.5:6,'#fff',1.1)
  }else{
   const help=g.mode==='drop'?w<480?'点地图投弹 · 再按 B 取消':'点击投弹 · Shift 留图 · M 三维 · Esc 取消':g.mode==='hunt'?'点击对手或地面支援 · Esc 取消':g.air>=0?'右键改派巡查区 · F 跟随 · R 返航':g.mode==='deploy'?'点己方部署区内可通行的路面　·　Esc 取消':farMap?w<480?'点军标选中 · 拖动平移':'右键拖出阵线 · 左键平移 · 滚轮缩放':w<570?'点选单位 · 先选机动或推进，再点地图':g.planning?'Shift 加选或框选 · A 全选 · 单选后按 B 布阵':'Shift 加选或框选 · 右键机动 · 拖动平移';
   if(!g.showcase&&!g.hoiMode?.())box(mc,w/2,h-19,Math.min(w-10,farMap?288:360),24,help,'#e5e0d0','#19251cee',11);
   if(w>620){
     const lineY=h-(g.hoiMode?.()&&h>300?59:14);
     const span=[10,25,50,100,200,500,1000].find(v=>v*sc>=42)||1000;
     line(mc,[32,lineY],[32+sc*span,lineY],'#e3eff5',2);
     for(const x of [32,32+sc*span])line(mc,[x,lineY],[x,lineY-5],'#e3eff5');
     mc.fillStyle='#ffffff';mc.font='12px Consolas';mc.textAlign='left';mc.fillText(span+' m',32,lineY-11)
   }
   const drag=g.drag;
   if(drag?.line)drawFront(mc,P,g,pt,drag);
   if(drag?.box&&drag.map&&Math.hypot(drag.dx,drag.dy)>=5){
    const rect=radar.getBoundingClientRect(),x0=drag.x-rect.left,y0=drag.y-rect.top;
    const col=colors[g.team];
    mc.save();mc.fillStyle=col+'2b';mc.strokeStyle=col;mc.lineWidth=1.5;
    mc.fillRect(x0,y0,drag.dx,drag.dy);mc.strokeRect(x0,y0,drag.dx,drag.dy);mc.restore()
   }
   if(g.mapPing){
    const age=(performance.now()-g.mapPing.at)/1000;
    if(age>1.6)g.mapPing=null;
    else{
     const [px,py]=pt(g.mapPing.x,g.mapPing.z),t=age/1.6,rad=8+t*26,col=g.mapPing.kind==='he'?'#ff5c5c':g.mapPing.kind==='smoke'?'#e6e2d5':'#e5c573';
     mc.save();mc.globalAlpha=1-t;mc.strokeStyle=col;mc.lineWidth=2;
     mc.beginPath();mc.arc(px,py,rad,0,Math.PI*2);mc.stroke();
     mc.beginPath();mc.moveTo(px-10,py);mc.lineTo(px+10,py);mc.moveTo(px,py-10);mc.lineTo(px,py+10);mc.stroke();
     mc.restore();
    }
   }
   drawGridRulers(mc,pt,sc,bounds,full,w,h);
  }
 }
 function field(){
  let [w,h]=ctx(canvas,pen),d=f.rig.d,far=d>30;
  pins=[];if(g.big)return;
  skyLabels(pen,g,f,P);if(f.rig.flight>=0)return;
  const campus=isCampus(g.s),range=Math.max(144,d*1.38);
  const near=u=>!campus||dist(u,f.rig)<range;
  const proj=(x,z,add=.5)=>f.project(x,f.groundHeight(x,z)+add,z);
  for(const b of g.s.wg?.barrages||[]){
   if(b.kind!=='he'||b.done)continue;
   const ink=b.t===g.team?'#f4c969':'#ff735a';
   let last;
   for(let j=0;j<=40;j++){
    const a=j*Math.PI/20,p=proj(b.x+b.radius*Math.cos(a),b.z+b.radius*Math.sin(a),.45);
    if(p&&last)line(pen,last,p,ink,2);last=p
   }
   const p=proj(b.x,b.z,2);if(p)box(pen,p[0],p[1],128,22,(b.t===g.team?'己方':'来袭')+' · 155　'+Math.max(0,b.impactAt-g.s.time).toFixed(1)+' s',ink,'#231b18ec',11)
  }
  if(campus&&d>840)drawChains(pen,proj,g.s);
  if(far||g.lab)paths(pen,proj,false);
  let me=g.s.u[g.selected[0]];
  if(g.reach&&active(me)&&near(me)){
    let last=null,r=gameReach(g.s,me,eq);
    for(let i=0;i<=90;i++){let t=i*PI/45,p=proj(me.x+Math.cos(t)*r,me.z+Math.sin(t)*r);if(last&&p)line(pen,last,p,colors[me.t]+'bd',1.3);last=p}
  }
  if(g.commandView&&g.planning&&!g.lab)for(const [x0,z0,x1,z1] of sectorsFor(g.s.rules,g.team)){
   if(campus&&(x0>f.rig.x+range||x1<f.rig.x-range||z0>f.rig.z+range||z1<f.rig.z-range))continue;
   const corners=[[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]];
   pen.save();pen.setLineDash([8,5]);let last;
   for(let i=1;i<corners.length;i++)for(let j=0;j<=18;j++){
     const a=corners[i-1],b=corners[i],q=proj(a[0]+(b[0]-a[0])*j/18,a[1]+(b[1]-a[1])*j/18);
     if(q&&last)line(pen,last,q,colors[g.team]+'cc',1.6);last=q
   }
   pen.restore()
  }
  const mass=!!g.s.battle&&!g.lab&&g.s.u.filter(u=>active(u)&&near(u)).length>24;
  const rally=far&&g.s.rules.mode==='eliminate',global=campus&&(d>470||mass&&d>145&&g.mode!=='site'&&g.selected.length!==1);
  if(!g.lab)for(let z of rally?g.s.zones:zonesOf(g.s)){
    if(!focusZone(g.s,z)||!near(z))continue;
    let p=proj(z.x,z.z,far?4:3);
    if(!p||p[1]<85||dist(z,f.rig)>Math.max(115,d*1.1))continue;
    let [x,y]=p,col=colors[z.team<0?2:z.team];
    if(!far&&dist(z,f.rig)<12)continue;
    // Near the road keep objectives to a single letter, saving scenery for the player.
    if(!far&&!z.contest){
     pen.save();pen.translate(x,y-12);pen.rotate(PI/4);
     pen.strokeStyle=col;pen.lineWidth=1.3;pen.fillStyle='#1a241cde';pen.fillRect(-8,-8,16,16);pen.strokeRect(-8,-8,16,16);pen.restore();
     pen.fillStyle=col;pen.font='bold 11px Arial';pen.textBaseline='middle';pen.textAlign='center';pen.fillText(letters[z.i],x,y-11);
    }else{
     box(pen,x,y-12,global&&z.i===7?22:84,21,letters[z.i]+(global&&z.i===7?'':'  '+(rally?'集结点':z.contest?'争夺中':z.name)),col,'#18221ae8',11);
    }
    if(z.bar){let a=far||z.contest?38:10;line(pen,[x-a,y+2],[x-a+2*a*Math.abs(z.bar),y+2],colors[z.bar>0?0:1],2)}
    pins.push({x,y:y-12,z})
  }
  if(g.lab&&g.case==='demoBreak'&&!far)return;
  if(active(me)&&near(me)&&(g.lab||me.lock>=0)){
   let foe=g.s.u[g.lab?5:me.lock];
   if(active(foe)&&near(foe)){
    let {start,end,hit,arc=0}=B.trace(me,foe,g.s),prev=f.project(...start);
    const col=hit?'#ffb776':'#74c98b';
    for(let j=1;j<=18;j++){
     const t=j/18,p=start.map((v,i)=>v+(end[i]-v)*t);
     p[1]+=4*arc*t*(1-t);
     const next=f.project(...p);if(prev&&next)line(pen,prev,next,col,g.lab?2.2:1.3);prev=next
    }
    if(prev){
     ring(pen,...prev,5,col,1.6,'#172919');
     if(g.lab)box(pen,clamp(prev[0]+52,45,w-45),prev[1]-16,76,21,hit?'弹道受阻':'弹道畅通',col)
    }
   }
  }
  const crowded=far&&g.s.u.filter(u=>active(u)&&near(u)).length>23;
  if(global){
   const groups=new Map(),marks=pins.filter(q=>q.z);
   for(const u of g.s.u)if(active(u)&&near(u)){
    const p=proj(u.x,u.z,3);if(!p||p[0]<-10||p[0]>w+10||p[1]<40||p[1]>h)continue;
    if(!marks.some(q=>Math.abs(q.x-p[0])<47&&Math.abs(q.y-p[1])<16))ring(pen,...p,g.selected.includes(u.i)?4:3,colors[u.t],1.4,'#18241a');
    pins.push({x:p[0],y:p[1],i:u.i,px:p[0],py:p[1],dot:true});
    if(u.t!==g.team)continue;
    const list=groups.get(u.army)||[];list.push([u,p]);groups.set(u.army,list)
   }
   for(const [army,list] of groups){
    const [unit,p]=list[0];let x=clamp(p[0],g.commandView?306:40,w-41),y=clamp(p[1]-29,110,h-146);
    if(Math.abs(p[0]-x)>220)continue;
    for(let j=0;j<5&&pins.some(q=>!q.dot&&Math.abs(q.x-x)<75&&Math.abs(q.y-y)<25);j++)y+=25;
    line(pen,p,[x,y+10],colors[g.team],1.3);box(pen,x,y,76,21,'第 '+(army+1)+(g.s.rules.pace==='realism'?' 营  ·  ':' 连  ·  ')+list.length,colors[g.team],'#18241aee');
    pins.unshift({x,y,i:unit.i,army,cluster:true,px:p[0],py:p[1],worldX:unit.x,worldZ:unit.z,members:list.map(([u])=>u.i)})
   }
   return
  }
  for(let u of g.s.u)if(active(u)&&(!g.lab||u.i===1||u.i===5)){
   if(!near(u))continue;
   let p=proj(u.x,u.z,eq[u.k].barrel+.48);if(!p)continue;
   let [x,y]=p,sel=g.selected.includes(u.i),col=colors[u.t];
   if(y<49||y>h+50||!far&&x>w*.29&&x<w*.74&&y>h-135||x< -30||x>w+30)continue;
   if(!far&&dist(u,f.rig)>Math.max(88,me?.vision||0)&&u.t===g.team)continue;
   // In street view an overhead tag should not reveal a unit behind a
   // building. The commander and overview map retain all team reports.
   if(!far&&!g.lab&&u.i!==f.rig.follow&&f.camera){
    const eye=f.camera.position;
    if(P.hit(eye.x,eye.y,eye.z,u.x,P.height(u.x,u.z)+eq[u.k].aim,u.z,g.s.damage))continue
   }
   const body=proj(u.x,u.z,eq[u.k].aim*.83)||p;
   if(mass&&u.i!==f.rig.follow&&(!sel||g.selected.length>6)||!mass&&crowded&&(!sel||g.selected.length>8)&&u.engage<0&&!u.jobSite&&!u.infil){
    if(!pins.some(q=>q.z&&Math.abs(q.x-body[0])<46&&Math.abs(q.y-body[1])<15))ring(pen,...body,sel?4:2.3,sel?'#e5c573':col,1.1,'#15262288');
    pins.push({x:body[0],y:body[1],i:u.i,px:body[0],py:body[1],dot:true});continue
   }
   if(!far&&!g.lab&&u.i===f.rig.follow&&sel){
    pins.push({x:body[0],y:body[1],i:u.i,px:x,py:y});continue
   }
   let a=x,b=y-(far?17:15),l=far?48:40;
   for(let j=0;j<35;j++){
    a=clamp(x+(j%2?-1:1)*Math.ceil((j%5)/2)*53,g.commandView?292:25,w-25);
    b=clamp(y-(far?17:15)-Math.ceil(Math.floor(j/5)/2)*(Math.floor(j/5)%2?25:-25),a<468||a>w-230||Math.abs(a-w*.5)<146?108:62,h-14);
    if(!pins.some(q=>!q.dot&&Math.abs(q.x-a)<(q.z&&far?75:62)&&Math.abs(q.y-b)<23))break
   }
   line(pen,[x,y],[a,b+(b<y?10:-10)],sel?'#e5c573':col,1.1);
   const star=u.vet>=2?' ★★':u.vet>=1?' ★':'';
   const maxHp=u.maxHp||eq[u.k].hp,hpFrac=clamp(u.hp/maxHp,0,1);
   const bw=l+(star?14:6),bh=20;
   pen.save();
   pen.fillStyle=sel?'rgba(32,48,36,0.95)':'rgba(20,29,22,0.90)';
   pen.fillRect(a-bw/2,b-bh/2,bw,bh);
   pen.strokeStyle=sel?'#e5c573':'rgba(74,98,79,0.85)';pen.lineWidth=sel?1.3:1;
   pen.strokeRect(a-bw/2+0.5,b-bh/2+0.5,bw-1,bh-1);
   pen.fillStyle=col;pen.fillRect(a-bw/2,b-bh/2,3,bh);
   pen.fillStyle=sel?'#ffffff':'#efece2';pen.font='700 10.5px "Microsoft YaHei",sans-serif';
   pen.textAlign='center';pen.textBaseline='middle';
   pen.fillText((far?unitLabel(u):call(u))+star,a+1.5,b-1.5);
   const hpCol=hpFrac>0.6?'#52b86d':hpFrac>0.3?'#e5c573':'#e0484c';
   pen.fillStyle='rgba(0,0,0,0.55)';pen.fillRect(a-bw/2+3,b+bh/2-3.5,bw-4,2.5);
   pen.fillStyle=hpCol;pen.fillRect(a-bw/2+3,b+bh/2-3.5,(bw-4)*hpFrac,2.5);
   if(u.sup>=25){
    pen.fillStyle='#f09c42';pen.fillRect(a-bw/2+3,b+bh/2-1,(bw-4)*Math.min(1,u.sup/100),1.5);
   }
   pen.restore();
   if(u.sup>=55&&(!mass||sel))box(pen,a,b-16,32,13,'压制','#ffd875','#3b2509e6',9);
   pins.push({x:a,y:b,i:u.i,px:body[0],py:body[1]})
  }
  if(g.s.sites)for(const b of g.s.sites){
   const p=proj(b.x,b.z,b.h+.9);
   if(!p||f.rig.d>200&&!b.built)continue;
   if(f.rig.d<160||b.team===g.team&&!b.built)box(pen,p[0],p[1]-6,92,18,PROJECTS[b.kind].name+' '+(b.built?b.hp:b.state||'施工'),colors[b.team],'#13201cde',11)
  }
  if(g.mode==='site'&&g.ghost){
   const b=g.ghost,d=b.why?'#ff9985':'#a2f3c2',p=proj(b.x,b.z,1.6);
   const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,c])=>proj(b.x+a*b.dx,b.z+c*b.dz,.15));
   if(pts.every(Boolean)){pen.beginPath();for(const v of pts)pen.lineTo(...v);pen.closePath();pen.fillStyle=d+'50';pen.fill();pen.strokeStyle=d;pen.lineWidth=2;pen.stroke()}
   if(p)box(pen,p[0],p[1]-24,155,20,b.why||'可施工 · R 转向',d,'#142218ee',12)
  }
  const tagMap={rear:['穿甲','#ff9870'],flank:['侧击','#ffd269'],ambush:['伏击','#ffae70'],cover:['掩体','#9be3c2'],encircle:['合围','#ff6e6e'],suppress:['压制','#ffd875']};
  for(const h of g.s.fx||[]){
   if(!h.done||!h.tag||!h.b)continue;
   const age=g.s.time-(h.t+h.duration);
   if(age<0||age>1.25)continue;
   const info=tagMap[h.tag];if(!info)continue;
   const p=f.project(h.b[0],h.b[1]+1.5+age*2.2,h.b[2]);if(!p)continue;
   pen.save();pen.globalAlpha=clamp(1-age/1.25,0,1);
   box(pen,p[0],p[1],h.dmg?54:36,16,info[0]+(h.dmg?' -'+h.dmg:''),info[1],'#19241beb',10);
   pen.restore();
  }
  if(g.drag?.box&&!g.drag.map){let q=g.drag;pen.fillStyle=colors[g.team]+'28';pen.strokeStyle=colors[g.team];pen.fillRect(q.x,q.y,q.dx,q.dy);pen.strokeRect(q.x,q.y,q.dx,q.dy)}
 }
 function info(){
  const {s,team,selected,lab,room}=g,size=slots(s),group=liveGroup(g);
  const own=s.u.slice(team*size,(team+1)*size),focus=own.filter(u=>u.group===group);
  const picked=own.filter(a=>active(a)&&selected.includes(a.i));
  const primary=s.u[selected[0]];
  const u=primary?.t===team&&active(primary)?primary:picked[0]||focus.find(active)||focus[0],e=eq[u.k];
  const rules=s.rules||{},rotate=rules.mode==='rotate',elim=rules.mode==='eliminate',goal=elim?size:(rules.target||(rotate?90:150));
  const perArmy=rules.groupsPerWing??rules.brigades??(size>12?2:1),armies=rules.armies??size/(4*perArmy),army=Math.floor(group/perArmy);
  const remaining=Math.max(0,Math.ceil((s.battle?.deadline||rules.limit||240)-s.time-1e-7));
  const planning=!lab&&(room?room.phase==='planning':!!g.planning);
  const ready=planning&&!!room?.prepared?.[team],opponentReady=planning&&!!room?.prepared?.[1-team];
  const txt=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v};
  const put=(node,v)=>{if(node.textContent!==String(v))node.textContent=v};
  txt('quality',({auto:'自动',high:'精细',low:'流畅'})[g.quality]||'自动');
  $('number').style.color=colors[team];
  $('dock').classList.toggle('redCommand',team===1);
  $('mode').classList.toggle('redCommand',team===1);
  $('min').setAttribute('aria-expanded',String(!$('details').hidden));
  txt('number',call(u));txt('name',e.name);txt('clock',fmt(lab?s.time:remaining));
  $('clock').classList.toggle('urgent',!lab&&remaining<=30);
  $('clock').title=lab?'试验时长':s.battle?'本区剩余时间 · 基础 '+rules.sectorTime/60+' 分钟'+(s.battle.carried?'，本区已结转 '+s.battle.carried+' 秒':''):'剩余时间';
  txt('speed',Math.round(u.v*3.6)+' km/h');txt('height',P.height(u.x,u.z).toFixed(1)+' m');
  const maxHp=u.maxHp||e.hp;
  txt('hp',Math.ceil(u.hp)+' / '+maxHp);$('bar').style.width=(Math.min(1,u.hp/maxHp)*100)+'%';
  txt('range',measure((u.path||[]).reduce((v,p,i,a)=>v+Math.hypot(p[0]-(i?a[i-1][0]:u.x),p[1]-(i?a[i-1][1]:u.z)),0)));
  const foe=s.u[lab?5:u.lock>=0?u.lock:u.engage];
  txt('los',u.aa&&!u.safe&&u.stance!=='scout'?'专职防空':u.stance==='scout'?'侦察静默':active(foe)&&active(u)?(B.trace(u,foe,s).hit?'实体阻挡':dist(u,foe)>e.range?'超出范围':'弹道畅通'):u.safe?'禁止射击':'自主交战');
  txt('status',u.out?'已淘汰':u.dead?(u.heldBack?'梯队待命':u.entry&&!u.second?'等待入场':'等待补员'):u.sup>=50?'遭到压制':u.routeFailed?(u.replanning?'重选路线':'路线受阻'):u.contact>=0?'侦察接触':u.pending?'规划中':u.regroup?'集结中':u.engage>=0?'正在交战':u.wait>.35?'等待通路':modes[u.mode]||'待命');txt('safe',lab?'验证模式':u.stance==='scout'?'侦察静默':u.safe?'允许射击':'停止射击');
  txt('sound',g.muted?'静音':'音效');$('sound').classList.toggle('active',!g.muted);
  const mode=lab?'试验场':planning?ready?'已准备':'部署中':room?room.phase==='waiting'?'等待加入':room.phase==='paused'?'已暂停':team?'红方指挥':'蓝方指挥':g.auto?'自动推演':g.paused?'已暂停':'总指挥';
  txt('mode',mode);
  txt('room',room?room.code:'联机');
  $('ping').hidden=!room;
  if(room){
   const latency=Number.isFinite(g.ping)&&g.ping>=0?Math.round(g.ping):null;
   txt('ping',latency===null?'— ms':latency+' ms');
   $('ping').classList.toggle('slow',latency>=150)
  }
  txt('pause',planning?room?ready?'取消准备':'确认部署':'开战':g.paused?'继续':'暂停');
  $('pause').classList.toggle('primary',planning||(!room&&g.paused));
  $('pause').classList.toggle('prepared',ready);
  const guide=$('guideBar');
  if(guide){
   const stage=lab?'试验场：点右侧「隔楼 / 同路」后点「试射」':
    g.air>=0?'航空模式：右键地图巡查 · B 选目标 · Esc 返回地面':
    planning?'战前部署：① 左键选左侧加强连（或按 U 全军展开）→ ② 右键地图指派目标 → ③ 点「开战」':
    !selected.length?'左键点击左侧加强连或地图部队图标选中部队':
    '已选 '+picked.length+' 队 · 右键空地=机动 ｜ 右键拖动=拉战线 ｜ 右键据点=夺控 ｜ W 烟幕 ｜ F 跟随';
   if(guide.textContent!==stage)guide.textContent=stage;
   guide.hidden=g.cinema;
  }
  $('pause').title=room?planning?'双方就绪后开始推演':'联机中由主机同步计时':planning?'部署结束，开始推演 · 空格':'暂停或继续 · 空格';
  txt('auto',g.hoiMode?.()?'自动协同':(g.auto?(team?'接管红方':'接管蓝方'):'自动推演'));
  $('auto').classList.toggle('primary',g.auto);
  txt('zoom',measure(f.rig.d));txt('expand',g.big?'收起 ↙':'展开 ↗');
  const campus=isCampus(s);
  const plane=campus&&!lab&&s.air?.[g.air];
  infoAir(g,P,txt,plane,campus,picked);
  $('airFollow').classList.toggle('active',f.rig.flight>=0&&!g.big);
  $('hud').classList.toggle('campusField',campus);
  txt('tName',s.battle?'突破战 · 第 '+(s.battle.phase+1)+' 段':campus?g.big?'全校态势':'全校概览':g.big?'作战态势　/　五山校区':'战区概览');
  txt('mapNote',campus&&g.big?Math.max(1,g.mz).toFixed(1)+'×　北 ↑':'北 ↑');
  $('mission').hidden=lab;$('chips').hidden=elim;$('elimTitle').hidden=!elim;
  const current=s.activeZone??0,zone=s.zones[current],period=rules.rotation||45,tick=period-(Math.floor(s.time+1e-7)%period);
  txt('objective',s.battle?'向东突破 · '+(g.team?'防守':'进攻'):elim?'歼灭战':rotate?'争夺 '+letters[current]+' · '+(zone?.name||'据点'):campus?'争夺全校 '+s.zones.length+' 处据点':'争夺三处据点');
  txt('goal',s.battle?'向东突破 · 第 '+(s.battle.phase+1)+' 区':chapters[rules.chapter]?.goal||(elim?'击退 '+size+' 队 · 无补员':campus&&!rotate&&rules.exercise==='real'?'稳控 7 点 20 秒或敌齐装低于 35%':'先得 '+goal+' 分'));
  $('rotation').hidden=!rotate;
  if(rotate){
   txt('rotation',tick>=remaining?'最后轮次':tick+' 秒后转 '+letters[(current+1)%s.zones.length]);
   $('rotation').classList.toggle('urgent',tick<10&&tick<remaining)
  }
  for(let t=0;t<2;t++){
    const score=Math.floor((elim?s.kills:s.score)[t]),key=t?'red':'blue';
    txt(key,String(score).padStart(elim?2:3,'0'));
    $(key+'Progress').style.transform='scaleX('+clamp(score/goal,0,1)+')'
  }
  for(let i=0;i<letters.length;i++)$('chips').children[i].hidden=i>=s.zones.length||!!s.battle&&!frontIds(s.battle.phase).includes(i);
  s.zones.forEach((z,i)=>{
    const b=$('chips').children[i],on=focusZone(s,z),col=colors[z.team<0?2:z.team];
    b.style.color=col;b.style.borderColor=col;b.classList.toggle('off',!on);
    b.classList.toggle('focus',on&&rotate);
    b.classList.toggle('contested',!!z.contest);
    b.classList.toggle('raided',z.closed>s.time||s.raids?.some(h=>h.zone===z.i&&!h.done));
    b.style.setProperty('--claim',Math.round(Math.abs(z.bar||0)*100)+'%');
    b.title=z.name+(rotate?on?' · 当前计分':' · 等待轮换':'')+(z.contest?' · 争夺中':'')
  });
  for(let i=0;i<3;i++){
   const b=$('groups').children[i];
   b.hidden=i>=armies;if(b.hidden)continue;
   const troops=own.filter(a=>(a.army??Math.floor(a.group/perArmy))===i),count=troops.filter(active).length,n=troops.filter(a=>active(a)&&selected.includes(a.i)).length;
   b.classList.toggle('active',i===army);b.classList.toggle('picked',n>0);
   b.classList.toggle('lost',!count);b.setAttribute('aria-pressed',String(i===army));
   b.querySelector('strong').textContent='第'+(i+1)+(rules.pace==='realism'?'加强营':'加强连');
   b.title='第'+(i+1)+(rules.pace==='realism'?'加强营 · ':'加强连 · ')+'ZXC'[i]+' · 在场 '+count+' / '+troops.length+' · Shift 加选';
   b.querySelector('i').style.setProperty('--fill',100*count/Math.max(1,troops.length)+'%')
  }
  $('brigade').hidden=perArmy<2;
  const brigade=group%perArmy+1;
  txt('brigadeLabel',expanded(rules)?brigade===perArmy?'配属':rules.pace==='realism'?(Math.floor((brigade-1)/4)+1)+'连'+((brigade-1)%4+1)+'排':brigade+'排':brigade+'连');
  $('brigade').title='当前第 '+(army+1)+' 加强连第 '+brigade+' 排 · 单击切换';
  txt('activeCount',expanded(rules)?staffCount(own).men+'/'+headcount(rules)+' 人':'在场 '+own.filter(active).length+'/'+size);
  $('activeCount').style.color=colors[team];
  txt('reserves',elim?'无补员':'补员 '+(s.stock?.[team]??rules.stock??0));
  txt('chosen','选中 '+picked.length+' 队');
  const form=g.formation||'auto';
  txt('formationName',({auto:'自动队形',line:'横列队形',column:'纵列队形'})[form]);
  $('formation').dataset.form=form;
  for(let i=0;i<4;i++){
    const a=focus[i],b=$('roster').children[i];
    b.hidden=!a;if(!a)continue;
    b.classList.toggle('active',active(a)&&selected.includes(a.i));b.disabled=!active(a);
    const stance=postures[a.stance]||'',where='第 '+(army+1)+' 加强连'+(perArmy>1?'第 '+brigade+' 排':'');
    if(b.dataset.slot!==String(a.slot)+'-'+a.k+'-'+!!a.people){
     b.dataset.slot=String(a.slot)+'-'+a.k+'-'+!!a.people;
     b.querySelector('.unitIcon').outerHTML=vehicle(a.k);b.querySelector('span').textContent=expanded(rules)?role(a.slot,rules):detachment[a.k]
    }
    b.title=(expanded(rules)?post(a,rules)+' · '+(a.people||0)+' 人':where)+' · '+call(a)+' · '+eq[a.k].name+(stance?' · '+stance:'')+' · 按 '+(i+1)+' 选中，双击跟随';
    const label=b.querySelector('small'),status=a.out?'已淘汰':a.entry?'进场 '+Math.ceil(a.dead)+'s':a.shelter?'隐蔽中':a.jobSite?'工程任务':a.infil?'渗透中':a.dead?'补员 '+Math.ceil(a.dead)+'s':a.pending?'待执行':a.regroup?'集结中':a.engage>=0?'交战中':a.wait>.35?'等待通路':planning&&s.tasks?.[a.i]?taskName(s.tasks[a.i]):a.v>.1?Math.round(a.v*3.6)+' km/h':modes[a.mode]||'待命';
    put(label,(active(a)&&a.aa?'专防 · ':active(a)&&stance?stance+' · ':'')+(active(a)&&s.time-a.flak<1.3?'拦截中':status));put(b.querySelector('b'),num(a.slot+1));
    b.querySelector('i').style.width=(active(a)?a.hp/eq[a.k].hp*100:0)+'%';b.querySelector('b').style.color=colors[team];
    b.classList.toggle('engaged',active(a)&&a.engage>=0);
    b.classList.toggle('pending',!!a.pending||planning&&!!a.path?.length);
    b.classList.toggle('regroup',!!a.regroup)
  }
  $('dock').hidden=lab;$('test').hidden=!lab;
  for(let id of ['auto','x1','x2','x4','lab'])$(id).disabled=!!room||rules.pace==='realism'&&(id==='x2'||id==='x4')||(lab&&id!=='lab');
  $('pause').disabled=!!lab||!!room&&!planning;
  $('room').disabled=!!lab;$('safe').disabled=!!lab||!picked.length||picked.every(u=>u.stance==='scout');
  for(let id of ['move','push','target','breach','x1','x2','x4','follow','map','wide','lab','reach','wall','street','demoBreak']){
   $(id).classList.toggle('active',id===g.mode||id==='x'+g.rate||id==='follow'&&(f.rig.follow>=0||f.rig.flight>=0)&&!g.big||id==='wide'&&f.rig.follow<0&&f.rig.flight<0&&!g.big||id==='map'&&g.big||id==='lab'&&lab||id==='reach'&&g.reach||lab&&id===g.case)
  }
  $('inspect').hidden=!!g.big;
  $('tac').classList.toggle('big',g.big);
  const log=s.events.slice(0,4).map(m=>'<p><time>'+fmt(m.at)+'</time>'+m.text+'</p>').join('')||'<p>选择加强连或分队，再右键指定目的地。</p>';
  if(log!==lastLog){$('events').innerHTML=log;lastLog=log}
  if(lab){
   const last=s.damage?.at(-1),hp=Math.ceil(s.u[5].hp);
   const note=B.trace(s.u[1],s.u[5],s).hit?'楼体截断':'弹道畅通';
   txt('testResult',g.case==='demoBreak'?(last?.hp===0?'外墙已破开　'+(note==='楼体截断'?'后方仍有阻挡':'弹道畅通'):'连续试射　墙体强度 '+(last?.hp??3)+' / 3'):note+'　目标 '+hp+' / 320'+(last?(last.hp?'　墙体 '+last.hp+' / '+last.max:'　已破损'):''));
   $('shoot').disabled=!!g.breakRun;txt('shoot',g.breakRun?'试射中':'试射')
  }
  $('hint').hidden=g.big||lab||g.tutorial||!g.mode&&!planning&&(room?room.phase!=='waiting':!g.paused||g.auto);
  const keys=(rules.pace==='realism'?'Z / X / C 选营':armies===3?'Z / X / C 选连':armies===2?'Z / X 选连':'1–4 选分队')+(perArmy>1?'　·　J 看前线':'');
  const setup=ready?'部署完成，等待对方准备':opponentReady?'对方已准备　·　完成部署后点准备':keys+'　·　A 全选　·　右键下令　·　'+(room?'点准备确认':'空格开始');
  const help=g.mode==='target'?'点击可见的敌方单位　·　Esc 取消':g.mode==='breach'?'点障碍或建筑外墙　·　M 地图　·　右键取消':g.mode==='deploy'?'点己方部署区内可通行的路面　·　Esc 取消':'点击目标位置　·　Shift 追加路线';
  txt('hint',g.mode?help:planning?setup:room?.phase==='waiting'?'等待对方加入　房间号 '+room.code:'空格继续　·　'+keys+'　·　右键机动');
 }
 const PI=Math.PI;
 let prevBig,lastSeen='',prevLab,prevSelect='';
 return {draw(){
    if($('hud').hidden)return;
    if(!g.big||!prevBig)field();
    // A bit mask aliases slots 32..47 with 0..15 at full strength.
    const at=performance.now(),seen=g.s.u.map(u=>active(u)?'1':'0').join('');
    const sel=[g.air,g.coverage,g.s.rules.field,g.s.rules.mode,g.team,g.mode,g.formation,g.group,g.planning,g.paused,g.room?.phase,g.room?.prepared?.[g.team],g.s.activeZone,...g.selected].join('/');
    if(at>next||prevBig!==g.big||prevLab!==g.lab||lastSeen!==seen||prevSelect!==sel){
      prevSelect=sel;
      next=at+(g.big?48:100);info();overview();lastSeen=seen;prevBig=g.big;prevLab=g.lab
    }
 },get pins(){return pins},get mapPins(){return mapPins},lens,resetRadar,fogStats:visibility.stats,dispose(){closed=true;bitmap?.close();visibility.dispose()}}
}
