// SPDX-License-Identifier: MIT
// Controls share one metric camera. 0 orbits a point, the other rigs rotate about the eye.
let rig=0,minutes=940,ptr=new Map(),press=null,hold=0,stride=false,keys=new Set();
let motor=0,lastTick=0,wheelX=0,wheelY=0;
const rigs=$$('#rigs button');
function direction(yaw,pitch){
 const a=yaw*rad,h=pitch*rad;
 return [Math.sin(a)*Math.cos(h),Math.cos(a)*Math.cos(h),-Math.sin(h)];
}
function eyeAt(){return direction(view[4],view[5]).map((x,i)=>view[i]-x*view[3])}
function aim(eye,yaw,pitch){
 const d=rig==1?16:clamp((eye[2]-renderer.land.height(...eye))*1.3,18,1750);
 view=[...direction(yaw,pitch).map((x,i)=>eye[i]+d*x),d,yaw,pitch]
}
function showRig(){
 rigs.forEach((b,i)=>a11y(b,i==rig));
 $('hint').textContent=rig?(coarse?'长按前进 · 拖动转向'+(rig==2?' · 双指升降':''):'长按前进 · 拖动转向 · WASD 移动'+(rig==2?' · Q / E 升降':'')):(coarse?'拖动转向 · 双指缩放':'拖动转向 · 滚轮缩放 · 右键平移');
 if(rig===3)$('hint').textContent=(coarse||innerWidth<690)?'长按前进 · 拖动转向 · 点地图换起点':'W 前进　A / D 转向　空格刹车　S 倒车　R 复位　B 铃声';
 ['in','out'].forEach((id,i)=>{let label=(rig?['前进','后退']:['拉近','拉远'])[i];$(id).title=label;$(id).setAttribute('aria-label',label)});
}
function releaseMotion(){
 if(cycle)haltRide();
 clearTimeout(hold);stride=false;press=null;ptr.clear();keys.clear();cancelAnimationFrame(motor);motor=0;lastTick=0;wheelX=wheelY=0;
}
function resetRig(){releaseMotion();leaveRide();rig=0;showRig();panelSun(false)}
function selectRig(next){
 if(!mode||!renderer)return;
 if(next===3){rideHere();return}
 stopAuto();releaseMotion();cancel();panelSun(false);
 const eye=eyeAt(),land=renderer.land,last=rig;
 if(cycle){visit=rideView(cycle);caption()}leaveRide();
 rig=next;showRig();
 if(!rig){
   if(last===3){view=visitCamera(visit);request()}
   else travel(target(station));return
 }
 if(rig==1){
   // A low flying camera can land where it is. From the air, use the station's surveyed approach.
   let [x,y,yaw,pitch]=land.spots[station];
   if(visit?.parking)[x,y,yaw]=visit.parking;
   else if(visit&&visit[0]>=0)[x,y,yaw]=rideStops[visit[0]][2];
   if((last==2||last==3)&&eye[2]-rideSurface(eye[0],eye[1],land)<16&&rideClear(eye[0],eye[1],land)){
     [x,y]=eye;yaw=view[4];pitch=last===3?3:clamp(view[5],-20,20);
   }
   aim([x,y,rideSurface(x,y,land)+1.65],yaw,pitch)
 }else{aim(eye,view[4],view[5])}
 request();
}
rigs.forEach((b,i)=>b.onclick=()=>selectRig(i));
function turn(x,y){
 if(!x&&!y)return;
 if(rig)aim(eyeAt(),view[4]+x,clamp(view[5]+y,-87,88));
 else{view[4]+=x;view[5]=clamp(view[5]+y,Math.max(-18,-Math.asin(clamp((view[2]-.39)/view[3],-.99,.99))/rad),89)}
}
function translate(f,r,u=0){
 const land=renderer.land,a=view[4]*rad;
 if(!rig){
   view[0]=clamp(view[0]+r*Math.cos(a)+f*Math.sin(a),-1530,1540);
   view[1]=clamp(view[1]-r*Math.sin(a)+f*Math.cos(a),-791,1100);
   if(u)view[2]=clamp(view[2]+u,-.38,160);
   return;
 }
 let [x,y,z]=eyeAt(),v=direction(view[4],rig==1?0:view[5]);
 let dx=f*v[0]+r*Math.cos(a),dy=f*v[1]-r*Math.sin(a);
 if(rig==1){
   let steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.17));dx/=steps;dy/=steps;
   for(let i=0;i<steps;i++){
     if(rideClear(x+dx,y+dy,land)){x+=dx;y+=dy}
     else if(rideClear(x+dx,y,land))x+=dx;
     else if(rideClear(x,y+dy,land))y+=dy;
   }
   z=rideSurface(x,y,land)+1.65;
 }else{
   x=clamp(x+dx,-2500,2500);y=clamp(y+dy,-2300,2300);
   z=clamp(z+u+f*v[2],rideSurface(x,y,land)+.72,4200)
 }
 aim([x,y,z],view[4],view[5])
}
function dolly(logFactor){
 if(rig)translate(-logFactor*(rig==1?6:Math.max(7,view[3]*.72)),0);
 else{view[3]=clamp(view[3]*Math.exp(logFactor),.39,4400);if(view[3]<2)view[2]=Math.max(view[2],-.39)}
}
function zoom(f){if(cycle){scrollBike(0,Math.log(f)*450);return}dolly(Math.log(f));manual()}
function pan(dx,dy){
 let m=(rig==1?8:view[3])*.85/innerHeight;
 if(rig==2)translate(0,m*dx,-dy*m);
 else translate(-dy*m/(rig?1:Math.max(.33,Math.sin(view[5]*rad))),dx*m)
}
function engage(){
 if(motor)return;
 lastTick=performance.now();motor=requestAnimationFrame(advance);
}
function advance(t){
 motor=0;if(!mode||!renderer||dialog.open||document.hidden){releaseMotion();return}
 const dt=clamp((t-lastTick)*.001,.001,.09);lastTick=t;
 const active=k=>Number(keys.has(k));
 let alpha=reduce?1:1-Math.exp(-dt*21);
 let a=wheelX*alpha,z=wheelY*alpha;wheelX-=a;wheelY-=z;
 if(Math.abs(wheelX)<.02){a+=wheelX;wheelX=0}
 if(Math.abs(wheelY)<.00035){z+=wheelY;wheelY=0}
 turn(a+dt*77*(active('arrowright')-active('arrowleft')),dt*57*(active('arrowdown')-active('arrowup')));
 if(z)dolly(z);
 let f=(stride||active('w')?1:0)-active('s'),r=active('d')-active('a'),u=active('e')-active('q');
 let speed=(rig==1?2.45:rig==2?clamp(view[3]*.38,6,245):clamp(view[3]*.53,1.5,950))*dt*(active('shift')?2.7:1)/Math.max(1,Math.hypot(f,r,u));
 if(f||r||u)translate(f*speed,r*speed,u*speed);
 manual();
 if(wheelX||wheelY||stride||keys.size>active('shift'))motor=requestAnimationFrame(advance);
}
canv.onpointerdown=e=>{
 if(cycle){rideDown(e);return}
 panelSun(false);canv.setPointerCapture(e.pointerId);cancel();stopAuto();
 clearTimeout(hold);stride=false;wheelX=wheelY=0;
 press=ptr.size||e.button!==0?null:[e.clientX,e.clientY];ptr.set(e.pointerId,[e.clientX,e.clientY]);
 if(press&&rig)hold=setTimeout(()=>{if(press&&ptr.size===1){stride=true;press=null;engage()}},310)
};
canv.onpointermove=e=>{
 if(cycle){rideMove(e);return}
 let a=ptr.get(e.pointerId);if(!a)return;
 let b=[e.clientX,e.clientY],dx=b[0]-a[0],dy=b[1]-a[1];ptr.set(e.pointerId,b);
 if(press&&Math.hypot(b[0]-press[0],b[1]-press[1])>5){press=null;clearTimeout(hold)}
 if(ptr.size==2){
  let c=[...ptr.entries()].find(([i])=>i!=e.pointerId)[1];
  pan(dx*.5,dy*.5);dolly(Math.log(Math.max(18,Math.hypot(...subtract(a,c)))/Math.max(18,Math.hypot(...subtract(b,c)))));
 }else if(ptr.size==1){
   if(e.shiftKey||e.buttons==2||e.buttons==4)pan(dx,dy);
   else turn(dx*(coarse?.29:.215),dy*(coarse?.23:.175))
 }
 manual()
};
canv.onlostpointercapture=canv.onpointerup=canv.onpointercancel=e=>{
 if(cycle){rideUp(e);return}
 if(!ptr.has(e.pointerId))return;
 if(e.type=='pointerup'&&press&&e.detail<2&&Math.hypot(e.clientX-press[0],e.clientY-press[1])<5)document.body.classList.toggle('clear');
 clearTimeout(hold);stride=false;press=null;ptr.delete(e.pointerId);request()
};
canv.addEventListener('wheel',e=>{
 e.preventDefault();if(!mode)return;
 stopAuto();cancel();
 const scale=e.deltaMode==1?16:e.deltaMode==2?innerHeight:1;
 let x=e.deltaX*scale,y=e.deltaY*scale;
 if(e.shiftKey&&!x){x=y;y=0}
 if(Math.abs(x)<Math.abs(y)*.14||e.ctrlKey)x=0;
 if(Math.abs(y)<Math.abs(x)*.24)y=0;
 if(cycle){scrollBike(x,y);return}
 if(wheelX*x<0)wheelX=0;if(wheelY*y<0)wheelY=0;
 wheelX=clamp(wheelX+clamp(x*.155,-35,35),-68,68);
 wheelY=clamp(wheelY+clamp(y*(e.ctrlKey?.008:.00143),-.43,.43),-.78,.78);
 engage()
},{passive:false});
canv.oncontextmenu=e=>e.preventDefault();
canv.ondblclick=()=>{document.body.classList.remove('clear');zoom(.61)};
document.onkeydown=e=>{
 if(dialog.open||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.key=='Escape'){releaseMotion();panelSun(false);document.body.classList.remove('clear');if(mode)request();return}
 if(e.target.tagName=='INPUT'&&!$('solar').hidden)return;
 if(!rig){
   if(e.key=='ArrowRight')$('next').click();
   if(e.key=='ArrowLeft')$('prev').click();
 }
 if(cycle){
   let k=e.key.toLowerCase();
   if(['w','a','s','d',' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
     e.preventDefault();keys.add(k);startMotor();return
   }
   if(k=='r'&&!e.repeat){resetRide();return}
   if(k=='b'&&!e.repeat){ring();return}
   if(k=='4'&&!e.repeat){openRides();return}
   if(['q','e','shift'].includes(k))return
 }
 if(e.code=='Space'&&e.target.tagName!='BUTTON'){e.preventDefault();auto()}
 if(!mode)return;
 let k=e.key.toLowerCase();
 if(['1','2','3','4'].includes(k)&&!e.repeat){selectRig(+k-1);return}
 if(['w','a','s','d','q','e','shift'].includes(k)||rig&&k.startsWith('arrow')){
   e.preventDefault();keys.add(k);if(k!='shift'){cancel();stopAuto();engage()}
 }
 if(k=='h'&&!e.repeat)document.body.classList.toggle('clear');if(k=='+'||k=='=')zoom(.8);if(k=='-')zoom(1.25)
};
document.onkeyup=e=>keys.delete(e.key.toLowerCase());
window.addEventListener('blur',()=>{releaseMotion();if(mode)request()});
function panelSun(open){
 $('solar').hidden=!open;$('daylight').setAttribute('aria-expanded',String(open))
}
function displaySun(){
 $('readout').textContent=fmt(Math.floor(minutes/60))+':'+fmt(minutes%60);
 $('altitude').textContent=labels[season]+' · 太阳高度 '+Math.round(Math.asin(solarPosition(season,minutes)[2])/rad)+'°';
 $('hour').setAttribute('aria-valuetext',$('readout').textContent)
}
function adjustTime(mins,motion){
 stopAuto();cancel();minutes=+mins;$('hour').value=minutes;displaySun();if(motion)manual();else request()
}
$('daylight').onclick=()=>{displaySun();panelSun($('solar').hidden)};
$('hour').oninput=e=>adjustTime(e.target.value,true);
$('hour').onchange=e=>adjustTime(e.target.value,false);
$$('#solar button').forEach(b=>b.onclick=()=>adjustTime(b.dataset.time,false));
document.addEventListener('pointerdown',e=>{if(!$('deck').contains(e.target))panelSun(false)});
showRig();displaySun();
