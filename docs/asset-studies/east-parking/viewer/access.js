/* SPDX-License-Identifier: GPL-3.0-only */
import {Raycaster,Vector2,MathUtils} from 'three';
import {views} from './views.mjs';
export const details={
 walk:views[1],
 cycle:views[2],
 drive:['机动车道','两根道闸与电动伸缩门',[3.23,4.08,11.85],[0,2.25,.19],39],
 boothW:['保安室西门','人行通道一侧',[3.39,1.72,-4.48],[7.72,1.41,-2.74],44],
 boothE:['保安室东门','广场一侧',[17.33,1.8,-3.03],[12.75,1.39,-1.24],44],
 rack:['外卖架','四层托板 · 取餐分区',[12.26,1.85,11.51],[10.54,1.05,8.12],36],
 hump:['减速带','分段橡胶 · 圆弧截面',[6.36,.84,8.52],[8.46,.25,6.78],37],
 pavers:['广场铺地','约 20 厘米一砖 · 八角压纹',[4.60,3.45,9.23],[6.32,.165,6.38],46],
 arrows:['路面箭头','白色直行标线 · 进校与出校',[.8,21.4,8.6],[.1,0,-.67],46]
};
const $=id=>document.getElementById(id), panel=$('gates');
const rows=[
 ['walk','人行闸机',['walk1','出口'],['walk2','入口']],
 ['cycle','非机动车',['cycle1','内侧'],['cycle2','外侧']],
 ['drive','机动车',['driveL','西杆'],['driveR','东杆']],
 ['drive','伸缩门',['fold','收起放行']],
 ['boothW','保安室西门',['boothW','西门']],
 ['boothE','保安室东门',['boothE','东门']]
];
const channels=new Map(), ray=new Raycaster();
let onFrame,onFocus,notify,paintShadows,refresh,moving=false;
function update(c){
 const b=c.button, open=!!c.goal;
 b.setAttribute('aria-pressed',String(open));
 b.setAttribute('aria-label',c.title+'，'+(open?'已开，点击关闭':'已关，点击打开'));
 b.title=b.getAttribute('aria-label');
 b.lastChild.textContent=c.key==='fold'?(open?'已收起':'已展开'):(open?'开':'关');
}
export function panelOpen(show){
 panel.hidden=!show;$('access').setAttribute('aria-expanded',String(show));
 document.body.classList.toggle('with-panel',show);
 if(refresh)refresh();
}
function aim(key){
 const compact=matchMedia('(max-width: 800px), (max-height: 545px)').matches;
 if(compact)panelOpen(false);
 panel.querySelectorAll('[data-focus]').forEach(b=>b.classList.toggle('selected',b.dataset.focus===key));
 onFocus(key,details[key])
}
export function clearFocus(){panel.querySelectorAll('.selected').forEach(b=>b.classList.remove('selected'))}
function set(c,goal){
 if(c.goal===goal)return;
 c.goal=goal;c.from=c.value;c.start=performance.now();
 c.ms=matchMedia('(prefers-reduced-motion: reduce)').matches?0:(c.key==='fold'?2150:c.key.startsWith('drive')?1190:790)*Math.abs(c.from-goal);
 c.active=true;moving=true;panel.dataset.moving='1';update(c);onFrame()
}
function toggle(key,message=false){
 const c=channels.get(key);if(!c)return;
 set(c,1-c.goal);
 if(message)notify(c.title+' · '+(c.goal?'打开':'关闭'),1200)
}
function posePart(o,t){
 const d=o.userData;
 o.position.x=d.pivot_x+d.slide*t;
 if(d.axis==='Xslide')return;
 let phase=t;
 if(d.axis==='Scissor'){
   const a=Math.acos(d.pitch0/d.bar),b=Math.acos(d.pitch1/d.bar);
   phase=(Math.acos(MathUtils.lerp(d.pitch0,d.pitch1,t)/d.bar)-a)/(b-a)
 }
 const angle=MathUtils.degToRad(d.travel*phase);
 if(d.axis==='X')o.rotation.x=angle;
 else if(d.axis==='Z')o.rotation.y=angle;
 else o.rotation.z=-angle
}
let lastShadow=0;
export function animateAccess(now){
 if(!moving)return;
 moving=false;
 for(const c of channels.values()){
   if(!c.active)continue;
   const u=c.ms?MathUtils.clamp((now-c.start)/c.ms,0,1):1;
   c.value=MathUtils.lerp(c.from,c.goal,u*u*(3-2*u));
   for(const o of c.parts)posePart(o,c.value);
   c.active=u<1;if(c.active)moving=true;
 }
 if(!moving||now-lastShadow>110){paintShadows();lastShadow=now}
 if(moving)onFrame();else panel.dataset.moving='0'
}
export function setupAccess(core,camera,canvas,schedule,focus,tip,shadows,refreshLayout){
 onFrame=schedule;onFocus=focus;notify=tip;paintShadows=shadows;refresh=refreshLayout;
 const addFocus=(key,text)=>'<button data-focus="'+key+'" title="近看'+text+'">'+text+'</button>';
 for(const [k,heading,...items] of rows){
   const line=document.createElement('div');line.className='channel';
   line.innerHTML=heading==='伸缩门'?'<span class="fixed-name">伸缩门</span>':addFocus(k,heading);
   for(const [key,name] of items){
    const b=document.createElement('button');b.dataset.joint=key;
    b.innerHTML=(items.length>1?'<span>'+name+'</span>':'')+'<b></b>';
    b.onclick=()=>toggle(key);
    line.appendChild(b);
    channels.set(key,{key,title:heading+(items.length>1?' · '+name:''),parts:[],button:b})
   }
   $('gatelist').appendChild(line)
 }
 core.traverse(o=>{
   const c=channels.get(o.userData.control);if(!c)return;
   c.parts.push(o);c.value=c.goal=o.userData.home;posePart(o,c.value)
 });
 for(const c of channels.values()){if(!c.parts.length)throw Error('缺少可动件 '+c.key);update(c)}
 panel.dataset.moving='0';
 $('locations').innerHTML=['rack','hump','pavers','arrows'].map(k=>addFocus(k,details[k][0])).join('');
 for(const b of panel.querySelectorAll('[data-focus]'))b.onclick=()=>aim(b.dataset.focus);
 $('openAll').onclick=()=>channels.forEach(c=>set(c,1));
 $('closeAll').onclick=()=>channels.forEach(c=>set(c,0));
 $('access').onclick=()=>panelOpen(panel.hidden);
 $('hideAccess').onclick=()=>panelOpen(false);
 $('rack').onclick=()=>aim('rack');
 $('pavers').onclick=()=>aim('pavers');
 const p=new Vector2();let start;
 canvas.addEventListener('pointerdown',e=>{start=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null});
 canvas.addEventListener('pointercancel',()=>start=null);
 canvas.addEventListener('pointerup',e=>{
   const drag=start;start=null;
   if(!drag||Math.hypot(drag[0]-e.clientX,drag[1]-e.clientY)>5)return;
   const r=canvas.getBoundingClientRect();
   p.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
   ray.setFromCamera(p,camera);
   for(const hit of ray.intersectObject(core,true)){
     for(let o=hit.object;o&&o!==core;o=o.parent)
       if(channels.has(o.userData.control))return toggle(o.userData.control,true);
     const n=hit.object.userData.name||hit.object.name;
     if(n.includes('Takeaway'))return aim('rack');
     if(n.includes('SpeedHump'))return aim('hump');
     if(n.includes('Turnstile'))return toggle(hit.point.x<6.16?'walk1':'walk2',true);
     if(n.includes('CycleAccess')){
       if(hit.point.x<9.35 && hit.point.z>7.52)break;
       // The two housings share one median, but sit on opposite sides of X=10.22.
       const inside=Math.abs(hit.point.z-5.84)<.18?hit.point.x>10.22:hit.point.z<5.84;
       return toggle(inside?'cycle1':'cycle2',true);
     }
     if(n.includes('StainlessGate'))return toggle('fold',true);
     if(n.includes('Drive'))return toggle(hit.point.x<0?'driveL':'driveR',true);
     if(!hit.object.material.transparent)break;
   }
 })
}
