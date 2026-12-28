import {$} from './dom.js';
import {sampleView} from './sample13.js';
import {elapsed} from './save13.js';
import {post} from './organization.js';
import {wheelScale} from './zoom.js';
import './echo13.css';

const span=16,limit=(a,l,h)=>Math.min(h,Math.max(l,a));
function subject(u,j){
 if(j!=null&&u?.foot){
  for(let k=0;k<u.foot.length;k+=7)if(u.foot[k]===j){
   return {x:u.foot[k+1]*.01,z:u.foot[k+2]*.01,yaw:u.foot[k+3]*.01}
  }
  return null
 }
 return u
}
// Rank only own, living subjects in already-redacted frames.
export function moments(frames,team){
 const best=new Map(),end=frames.at(-1).time;
 for(let index=0;index<frames.length;index+=2){
  const s=frames[index];
  for(const u of s.u){
   if(u.dead||u.hidden||u.out||u.t!==team)continue;
   let clip=-1,flags=0,j=null;
   if(u.foot)for(let i=0;i<u.foot.length;i+=7){
    const f=u.foot[i+6],moving=u.foot[i+4]>2;
    const priority=(f&1?100:f&64?47:f&8192&&moving?34:f&4?22:moving?8:0)+(f&256?5:0);
    if(priority>clip){clip=priority;flags=f;j=u.foot[i]}
   }
   const shot=(flags&1)||u.flash>0,combat=shot||(flags&64)||u.engage>=0;
   const label=shot?'交火':combat?'接触':flags&8192?'匍匐':flags&4?'施工':u.occupying?'目标区':'机动';
   const rank=(shot?120:combat?65:0)+clip*.45+(u.occupying?5:0)+(u.v>.12?4:0)+
    (u.k===2?5:0)-Math.abs(end-s.time-4)*1.9;
   if(!best.has(u.i)||best.get(u.i).rank<rank){
    best.set(u.i,{i:u.i,j,aim:subject(u,j),rank,t:s.time,label,u})
   }
  }
 }
 const list=[];
 for(const a of [...best.values()].sort((a,b)=>b.rank-a.rank)){
  if(list.some(p=>Math.hypot(p.aim.x-a.aim.x,p.aim.z-a.aim.z)<24&&Math.abs(p.t-a.t)<4))continue;
  list.push(a);if(list.length===8)break
 }
 return list
}
export function instantReview(g,f,{toast,audio,mayOpen,restore}){
 const el=document.createElement('section'),feed=$('replay13')?null:$('plaFeed'),game=$('game'),r=f.rig;
 el.id='echo13';el.hidden=true;
 el.innerHTML='<div class="echoCaption"><b>近景回看</b><strong></strong><small>我方视野 · 对局暂停</small></div>'+
  '<div class="echoBar"><div><button id="echoPlay">暂停</button><button id="echoRate">1×</button><output></output><input type="range" min="0" max="1" value="0" step="0.01" aria-label="回看片段进度"></div>'+
  '<div><button id="echoPrev" aria-label="上一个班">‹</button><button id="echoNext">下个视角</button><span>拖动环视 · 滚轮缩放</span><button id="echoExit" class="primary">返回指挥　Esc</button></div></div>';
 game.append(el);
 const title=el.querySelector('strong'),pos=el.querySelector('output'),slider=el.querySelector('input');
 let frames=[],playing=false,rate=1,saved=null,start=0,end=0,t=0,index=0,list=[],drag=null;
 function push(s){
  if(saved||g.room||g.lab||!s.time||s.time<=(frames.at(-1)?.time??-1))return;
  // The view is a new object. Drop routes and unrelated journals, which
  // otherwise retain old arrays after a change of orders or map phase.
  frames.push({time:s.time,u:s.u.map(u=>u.path?.length?{...u,path:[]}:u),
   air:s.air,sky:s.sky,fx:s.fx,bursts:s.bursts,raids:s.raids,damage:s.damage,
   events:[],rules:s.rules,smokes:s.smokes,sites:s.sites,obstacles:s.obstacles,terrainEpoch:s.terrainEpoch,
   zones:s.zones.map(z=>({...z})),felled:s.felled,wrecks:s.wrecks,score:s.score,battle:s.battle,
   wg:s.wg?{barrages:s.wg.barrages}:null,activeZone:s.activeZone,engineers:s.engineers,win:s.win,doctrines:s.doctrines});
  while(frames.length>1&&(s.time-frames[0].time>span||frames.length>322))frames.shift();
  if(feed&&!feed.hasAttribute('data-review')&&s.time-frames[0].time>=1){
   feed.dataset.review='';feed.tabIndex=0;feed.setAttribute('role','button');feed.setAttribute('aria-label','回看最近 16 秒的己方画面，快捷键 F7');feed.title='回看最近的交战或行军 · F7'
  }
 }
 function play(b){
  playing=b;
  if(playing&&t>=end)t=start;
  $('echoPlay').textContent=playing?'暂停':t>=end?'重看':'播放'
 }
 function choose(n){
  index=(n+list.length)%list.length;
  const a=list[index],p=a.aim;
  t=Math.max(start,Math.min(a.t-5,end-7));play(true);
  const label=g.s.rules.roster==='battalion'?post(a.u,g.s.rules):'第 '+(a.u.slot+1)+' 队';
  title.textContent=a.label+'　'+label+'　'+(index+1)+' / '+list.length;
  f.go(p.x,p.z,a.j==null?14:10,p.yaw+.65,.24,a.i);r.tracking=false
 }
 function open(){
  if(saved||!mayOpen())return;
  if(g.room||g.lab)return toast('近景回看仅用于单人对局');
  if(frames.length<2||frames.at(-1).time-frames[0].time<1)return toast('开局满一秒后即可回看');
  list=moments(frames,g.team);if(!list.length)return toast('暂无可跟随的己方队员');
  start=frames[0].time;end=frames.at(-1).time;
  saved={...r};g.drag=null;rate=1;$('echoRate').textContent='1×';
  el.hidden=false;game.classList.add('revisiting13');
  slider.max=end-start;choose(0)
 }
 function close(){
  if(!saved)return;
  f.stopZoom();Object.assign(r,saved);
  saved=null;list=[];drag=null;el.hidden=true;game.classList.remove('revisiting13');restore()
 }
 function reset(){
  close();frames=[];
  if(feed){delete feed.dataset.review;feed.removeAttribute('tabindex');feed.removeAttribute('role');feed.removeAttribute('aria-label');feed.title=''}
 }
 function step(dt){
  if(playing)t=Math.min(end,t+dt*rate);
  if(t>=end)play(false);
  let hi=frames.length-1,lo=0;
  while(hi-lo>1){const k=(hi+lo)>>1;if(frames[k].time<t)lo=k;else hi=k}
  const x=frames[lo],y=frames[hi];
  const s=sampleView(x,y,limit((t-x.time)/(y.time-x.time),0,1));
  const a=list[index],u=s.u[a.i];
  r.follow=(!u?.dead&&subject(u,a.j))?a.i:-1;
  const scene={...g,s,big:false,air:-1,paused:!playing,planning:false,cinema:true,selected:[],mode:'',watchMan:a.j==null?null:{i:a.i,j:a.j}};
  f.draw(scene,dt);audio?.update(scene,r);
  slider.value=t-start;pos.textContent=elapsed(t)+'　−'+(end-t).toFixed(1)+' s'
 }
 $('echoPlay').onclick=()=>play(!playing);
 $('echoRate').onclick=()=>{rate=rate===1?.5:rate===.5?.25:1;$('echoRate').textContent=rate+'×'};
 $('echoPrev').onclick=()=>choose(index-1);
 $('echoNext').onclick=()=>choose(index+1);
 $('echoExit').onclick=close;
 slider.oninput=()=>{t=start+Number(slider.value);play(false)};
 el.onwheel=e=>{
  if(e.target.closest('.echoBar'))return;
  e.preventDefault();f.zoomTo(limit(r.desired*wheelScale(e),4.3,95),null,g.s.damage)
 };
 el.onpointerdown=e=>{
  if(e.target.closest('.echoBar'))return;
  drag=[e.clientX,e.clientY,r.angle,r.tilt];el.setPointerCapture(e.pointerId)
 };
 el.onpointermove=e=>{
  if(!drag)return;
  r.angle=drag[2]+(e.clientX-drag[0])*.008;r.tilt=limit(drag[3]+(e.clientY-drag[1])*.006,.05,1.22)
 };
 el.onpointerup=el.onpointercancel=()=>{drag=null};
 el.oncontextmenu=e=>e.preventDefault();
 if(feed){feed.onclick=()=>{if(feed.hasAttribute('data-review'))open()};feed.onkeydown=e=>{
  if((e.key==='Enter'||e.key===' ')&&feed.hasAttribute('data-review')){e.preventDefault();e.stopPropagation();open()}
 }}
 return {push,open,reset,step,get active(){return !!saved},get ready(){return frames.length>=2&&frames.at(-1).time-frames[0].time>=1},
  key(k){
   if(k==='escape'||k==='f7')close();
   else if(k===' ')play(!playing);
   else if(k==='arrowright')choose(index+1);
   else if(k==='arrowleft')choose(index-1)
  },dispose(){reset();el.remove();if(feed){feed.onkeydown=null;feed.onclick=null}}}
}
