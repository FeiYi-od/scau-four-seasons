// SPDX-License-Identifier: MIT
// Controls share one metric camera. 0 orbits a point, the other rigs rotate about the eye.
let rig=0,minutes=940,ptr=new Map(),press=null,hold=0,stride=false,keys=new Set();
let motor=0,lastTick=0,wheelX=0,wheelY=0;
const rigs=$$('#rigs button');
const jumpButton=document.createElement('button');
jumpButton.id='jump';jumpButton.type='button';jumpButton.title='跳跃（空格）';
jumpButton.setAttribute('aria-keyshortcuts','Space');
jumpButton.innerHTML=svg('<path d="M4 20h16M12 16V3m-6 6 6-6 6 6"/>')+'<span>跳跃</span>';
$('drivePads').append(jumpButton);
// Feet move in absolute metres. A step, bridge or slope under the player
// changes the landing height, never the shape of the arc in midair.
let leap=null,gaitPhase=0;
function startJump(){
 if(leap||!mode||!renderer||rig!==1||cycle||dialog.open||$('settings').open||
    !$('landing').hidden||document.hidden)return;
 stopAuto();cancel();panelSun(false);
 const [x,y,z]=eyeAt();
 const floor=arenaSurface.active?(arenaSurface.ground(x,y,z-1.65)??z-1.65):groundAt(x,y,z-1.65);
 // The gym map only resolves a floor within 0.255 m, so carry the take-off
 // floor as the landing datum while the feet are in the air.
 leap={z:floor,base:floor,vz:3.35};
 jumpButton.setAttribute('aria-disabled','true');
 engage();
}
function endJump(){
 leap=null;jumpButton.removeAttribute('aria-disabled');
}
// Trigger at first contact while leaving a second pointer on the stick.
jumpButton.onpointerdown=e=>{if(e.button===0){e.preventDefault();startJump()}};
jumpButton.onclick=e=>{if(!e.detail)startJump()};
jumpButton.oncontextmenu=e=>e.preventDefault();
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
 if(rig===1)$('hint').textContent=coarse?'摇杆步行 · 滑动环顾 · 点按跳跃':arenaSurface.active?'WASD 步行　空格跳跃　拖动环顾':'WASD 步行　空格跳跃　F 上车　G 召车　拖动环顾';
 if(rig===3)$('hint').textContent=(coarse||innerWidth<690)?(preferences.look?'摇杆骑行 · 滑动环顾':'摇杆骑行 · 滑动转向'):'W / S 前后　A / D 转向　Q / E 环顾　空格刹车　F 下车';
 ['in','out'].forEach((id,i)=>{let label=(rig?['前进','后退']:['拉近','拉远'])[i];$(id).title=label;$(id).setAttribute('aria-label',label)});
}
function releaseMotion(){
 arenaTourStop();
 stopSaddle();
 if(leap){
   // The eye can be higher than the stair / lobby contact tolerance during
   // a jump. Use the actual support under the arc when a panel interrupts it.
   const base=leap.base;
   endJump();
   if(rig===1&&renderer){
     const [x,y]=eyeAt();
     const floor=groundAt(x,y,base);
     aim([x,y,floor+1.65],view[4],view[5]);
     request();
   }
 }
 if(cycle)haltRide();else releaseStick();
 clearTimeout(hold);stride=false;press=null;ptr.clear();keys.clear();cancelAnimationFrame(motor);motor=0;lastTick=0;wheelX=wheelY=0;
}
function resetRig(){
 clearIncident();releaseMotion();leaveRide();
 if(arenaSurface.active)arenaSurface.leave();
 rig=0;showRig();panelSun(false);
}
function selectRig(next){
 if(!mode||!renderer)return;
 // Inside the gym only walking works. Orbit would carry the walker back out
 // through the north door, and flying would show the campus shell from within.
 if(arenaSurface.active&&next!==1){toast(next===3?'馆内不能骑车，步行到竞赛馆北门出馆后再试':'馆内只能步行，步行到竞赛馆北门出馆后再切换');return}
 if(next===3){if(!arenaSurface.active)rideHere();return}
 const before=next===1&&cycle?{ride:view.slice(),transition:saddle}:null;
 stopAuto();releaseMotion();cancel();panelSun(false);
 const eye=eyeAt(),land=renderer.land,last=rig;
 const parked=cycle;if(cycle){visit=rideView(cycle);caption()}leaveRide();
 rig=next;showRig();
 if(!rig){
   if(last===3){view=visitCamera(visit);request()}
   else travel(target(station));return
 }
 if(rig===1&&parked&&beside(parked)){
   seatChange(parked,before.ride,view,true,before.transition);
   request();return
 }
 if(rig==1){
   if(arenaSurface.active){
     const floor=arenaSurface.ground(eye[0],eye[1],eye[2]-1.65);
     if(floor!=null){aim([eye[0],eye[1],floor+1.65],view[4],view[5]);request();return}
     arenaSurface.leave();
   }
   // A low flying camera can land where it is. From the air, use the station's surveyed approach.
   if(visit?.walk&&last===0){
     const [x,y,z,yaw,pitch]=visit.walk;
     aim([x,y,z+1.65],yaw,pitch);request();return
   }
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
rigs.forEach((b,i)=>b.onclick=e=>{selectRig(i);if(e.detail)b.blur()});
function turn(x,y){
 if(!x&&!y)return;
 arenaTourStop();
 if(rig)aim(eyeAt(),view[4]+x,clamp(view[5]+y,-87,88));
 else{view[4]+=x;view[5]=clamp(view[5]+y,Math.max(-18,-Math.asin(clamp((view[2]-.39)/view[3],-.99,.99))/rad),89)}
}
function translate(f,r,u=0){
 if(incident)return;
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
   const startX=x,startY=y;
   const prior=leap?leap.base:z-1.65;
   let floor=arenaSurface.active?(arenaSurface.ground(x,y,prior)??prior):groundAt(x,y,prior);
   const safe=(u,v)=>{
     if(arenaSurface.active){
       const next=arenaSurface.ground(u,v,floor);
       if(next==null||next>(leap?leap.z+.045:floor+.32))return false;
       return !arenaSurface.solid(u,v,floor,u-x,v-y)
     }
     if(arenaSurface.ready&&arenaSurface.inside(u,v)){
       // The campus facade is a continuous wall; only the lobby doorway opens
       // through it. Switch to the gym map once its floor is under the step.
       const next=arenaSurface.enter(u,v,floor);
       if(next!=null){floor=next;return true}
       return true
     }
     // The proposed depth is still behind the facade at the current X.
     // The doorway test above failed, so this step crosses a side jamb.
     if(arenaSurface.ready&&arenaSurface.covered(x,v))return false;
     const road=rideSurface(u,v,land);
     const site=buildings?.step(u,v,floor,road);
     if(site===false)return false;
     if(site!=null){
       if(bayHit(u,v,site,.225,u-x,v-y))return false;
       floor=site;return true
     }
     const wet=contacts.lake(u,v)!=null;
     const here=floor,next=wet?here:road;
     if(!wet&&next>(leap?leap.z+.045:here+.32))return false;
     if(obstacle(u,v,leap?Math.max(leap.z,here):here,.225,u-x,v-y))return false;
     floor=next;
     return true
   };
   let steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.17));dx/=steps;dy/=steps;
   for(let i=0;i<steps;i++){
     if(arenaSurface.active&&arenaSurface.atExit(x+dx,y+dy)){
       // A natural exit is one measured step. Keep the walker's heading.
       // Explicit guided exits may still request the surveyed north spawn.
       arenaSurface.leave();
       // Slide along the jamb on a diagonal exit, keeping the porch visible.
       if(arenaSurface.inside(x+dx,y+dy))x+=dx;
       y+=dy;floor=groundAt(x,y);
       continue
     }
     const wasActive=arenaSurface.active;
     if(safe(x+dx,y+dy)){x+=dx;y+=dy}
     else if(safe(x+dx,y))x+=dx;
     else if(safe(x,y+dy))y+=dy;
     if(arenaSurface.active){
       floor=arenaSurface.ground(x,y,floor)??floor;
     }else if(wasActive){
       floor=groundAt(x,y);
     }else{
       const water=buildings?.ground(x,y,floor)!=null?null:contacts.lake(x,y);
       if(water!=null){
         const yaw=Math.atan2(dx,dy)/rad;
         enterSpill(water,x,y,yaw,keys.has('shift')?5:2.35,null,[startX,startY,view[4]]);
         return
       }
     }
   }
   if(!leap)gaitPhase=(gaitPhase+Math.sign(f||r)*Math.hypot(x-startX,y-startY)*Math.PI/.71)%(2*Math.PI);
   const surface=arenaSurface.active?(arenaSurface.ground(x,y,floor)??floor):floor;
   if(leap)leap.base=surface;
   if(leap&&leap.vz<=0&&leap.z<=surface)endJump();
   z=(leap?Math.max(surface,leap.z):surface)+1.65;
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
function zoom(f){if(cycle)return;arenaTourStop();stopSaddle();dolly(Math.log(f));manual()}
function pan(dx,dy){
 let m=(rig==1?8:view[3])*.85/innerHeight;
 if(rig==2)translate(0,m*dx,-dy*m);
 else translate(-dy*m/(rig?1:Math.max(.33,Math.sin(view[5]*rad))),dx*m)
}
function engage(){
 arenaTourStop();
 stopSaddle();
 if(motor)return;
 lastTick=performance.now();motor=requestAnimationFrame(advance);
}
function advance(t){
 motor=0;if(!mode||!renderer||dialog.open||$('settings').open||document.hidden){releaseMotion();return}
 const dt=clamp((t-lastTick)*.001,.001,.09);lastTick=t;
 const active=k=>Number(keys.has(k));
 let alpha=reduce?1:1-Math.exp(-dt*21);
 let a=wheelX*alpha,z=wheelY*alpha;wheelX-=a;wheelY-=z;
 if(Math.abs(wheelX)<.02){a+=wheelX;wheelX=0}
 if(Math.abs(wheelY)<.00035){z+=wheelY;wheelY=0}
 turn(a+dt*77*(active('arrowright')-active('arrowleft')),dt*57*(active('arrowdown')-active('arrowup')));
 if(z)dolly(z);if(incident)return;
 let f=(stride||active('w')?1:0)-active('s'),r=active('d')-active('a'),u=active('e')-active('q');
 if(rig===1){f+=stick.y;r+=stick.x}
 let speed=(rig==1?2.45:rig==2?clamp(view[3]*.38,6,245):clamp(view[3]*.53,1.5,950))*dt*(active('shift')?2.7:1)/Math.max(1,Math.hypot(f,r,u));
 if(leap){
   // Sample fast approaches finely enough to resolve each R74.4 tread.
   const n=Math.ceil(dt*80),h=dt/n;
   for(let i=0;i<n&&!incident;i++){
     if(leap){
       leap.z+=h*(leap.vz-.5*9.81*h);
       leap.vz-=9.81*h;
     }
     translate(f*speed/n,r*speed/n);
   }
 }else if(f||r||u)translate(f*speed,r*speed,u*speed);
 if(incident)return;
 manual();
 if(leap||wheelX||wheelY||stride||stick.x||stick.y||keys.size>active('shift'))motor=requestAnimationFrame(advance);
}
canv.onpointerdown=e=>{
 stopSaddle();
 if(cycle){rideDown(e);return}
 panelSun(false);canv.setPointerCapture(e.pointerId);cancel();stopAuto();
 clearTimeout(hold);stride=false;wheelX=wheelY=0;
 press=ptr.size||e.button!==0?null:[e.clientX,e.clientY];ptr.set(e.pointerId,[e.clientX,e.clientY]);
 if(press&&rig&&!(rig===1&&e.pointerType==='touch'))hold=setTimeout(()=>{if(press&&ptr.size===1){stride=true;press=null;engage()}},310)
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
 if(stick.id===null&&e.type=='pointerup'&&press&&e.detail<2&&Math.hypot(e.clientX-press[0],e.clientY-press[1])<5)document.body.classList.toggle('clear');
 clearTimeout(hold);stride=false;press=null;ptr.delete(e.pointerId);request()
};
canv.addEventListener('wheel',e=>{
 e.preventDefault();if(!mode||cycle&&(e.ctrlKey||e.metaKey))return;
 stopAuto();cancel();
 const scale=e.deltaMode==1?16:e.deltaMode==2?innerHeight:1;
 let x=e.deltaX*scale,y=e.deltaY*scale;
 if(e.shiftKey&&!x){x=y;y=0}
 if(Math.abs(x)<Math.abs(y)*.14||e.ctrlKey)x=0;
 if(Math.abs(y)<Math.abs(x)*.24)y=0;
 stopSaddle();
 if(cycle){scrollBike(x,y);return}
 if(wheelX*x<0)wheelX=0;if(wheelY*y<0)wheelY=0;
 wheelX=clamp(wheelX+clamp(x*.155,-35,35),-68,68);
 wheelY=clamp(wheelY+clamp(y*(e.ctrlKey?.008:.00143),-.43,.43),-.78,.78);
 engage()
},{passive:false});
canv.oncontextmenu=e=>e.preventDefault();
canv.ondblclick=()=>{document.body.classList.remove('clear');zoom(.61)};
// A keyboard visitor can activate a Tab-selected tool with Space. A recent
// pointer click or movement key must never steal the next brake / jump.
// gymOpen is raised by the gym entry while its own view and keys are on screen.
let tabFocus=false,gymOpen=false;
document.addEventListener('pointerdown',()=>{tabFocus=false},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Tab')tabFocus=true;
 else if(e.code!=='Space'&&!e.metaKey&&!e.altKey&&!e.ctrlKey)tabFocus=false;
},true);
document.onkeydown=e=>{
 if(gymOpen)return;
 if(e.key==='Escape'&&!arenaTargets.hidden&&!arenaDock.hidden&&!dialog.open&&!$('settings').open){
   showArenaGuide(false);arenaGuide.focus({preventScroll:true});return
 }
 if(incident){
   if(e.metaKey||e.ctrlKey)return;
   e.preventDefault();
   if(!e.repeat&&['escape','r','enter',' '].includes(e.key.toLowerCase()))standUp();
   return
 }
 if(dialog.open||e.metaKey||e.ctrlKey||e.altKey)return;
 if(!$('solar').hidden){
   if(e.key==='Escape'){
     e.preventDefault();panelSun(false,true);return
   }
   if($('solar').contains(e.target))return;
   if(e.code==='Space'&&e.target.matches('#daylight,#rideSun'))return;
   if(!e.target.closest('#rideSun,#daylight')||!['Space','Enter','Tab'].includes(e.code))panelSun(false);
 }
 if(e.key=='Escape'){releaseMotion();panelSun(false);document.body.classList.remove('clear');if(mode)request();return}
 if(e.target.tagName!=='INPUT'&&mode&&['f','g','l','t'].includes(e.key.toLowerCase())){
   e.preventDefault();
   if(!e.repeat){
     const action={f:boardNear,g:recall,l:toggleLimit,t:toggleLamp};
     action[e.key.toLowerCase()]();
   }
   return;
 }
 if(e.code==='Space'&&e.target.closest('#seasonDock'))return;
 if(mode&&tabFocus&&e.code==='Space'&&e.target.matches('button:focus-visible:not([data-key]),a:focus-visible'))return;
 if(mode&&rig===1&&!cycle&&(e.code==='Space'||e.key===' ')){
   // Leave native Space activation to keyboard-focused controls.
   if(e.target.closest('input,select,textarea,[contenteditable]'))return;
   e.preventDefault();
   if(!e.repeat)startJump();
   return;
 }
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
   if(k==='q'||k==='e'){
     e.preventDefault();keys.add(k);startMotor();return
   }
   if(k==='shift')return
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
document.onkeyup=e=>{if(!gymOpen)keys.delete(e.key.toLowerCase())};
window.addEventListener('blur',()=>{releaseMotion();if(mode)request()});
const sunButtons=[$('daylight'),$('rideSun')],sunFields=[$('sunTime'),$('settingsTime')];
const sunStops=$$('#solar button[data-time]');
function timeString(minute){return fmt(Math.floor(minute/60))+':'+fmt(Math.floor(minute%60))}
function clearTimeError(field){
 field.removeAttribute('aria-invalid');
 $(field.id==='sunTime'?'sunError':'prefsError').textContent='';
}
function resetTimeField(field){
 clearTimeError(field);
 field.value=timeString(minutes);
}
function panelSun(open,restore=false){
 const panel=$('solar');
 if(open===!panel.hidden)return;
 const anchor=cycle?$('rideSun'):$('daylight');
 if(open){
   stopAuto();releaseMotion();resetTimeField($('sunTime'));
   request();
 }
 panel.hidden=!open;
 for(const b of sunButtons)b.setAttribute('aria-expanded',String(open&&b===anchor));
 if(open){displaySun();positionSun()}
 else{
   for(const el of $$('[data-under-sun]'))el.removeAttribute('data-under-sun');
   if(restore)anchor.focus({preventScroll:true})
 }
}
// Anchor to the actual time chip, allowing for the HUD and iOS safe areas.
function positionSun(){
 const panel=$('solar');
 if(panel.hidden)return;
 const button=(cycle?$('rideSun'):$('daylight')).getBoundingClientRect();
 const align=cycle?$('gear').getBoundingClientRect().right-panel.offsetWidth:(innerWidth-panel.offsetWidth)*.5;
 const y=button.top<innerHeight/2?button.bottom+8:button.top-panel.offsetHeight-8;
 panel.style.left=clamp(align,10,innerWidth-panel.offsetWidth-10)+'px';
 panel.style.top=clamp(y,8,innerHeight-panel.offsetHeight-8)+'px';
 // Keep steering, bell, reset and pedals in their usual positions. Hide only
 // HUD groups the open sheet would clip, restoring them when it closes.
 const a=panel.getBoundingClientRect();
 for(const el of $$('#seasonDock,#trail,#trip,#instruments')){
   const r=el.getBoundingClientRect();
   el.toggleAttribute('data-under-sun',r.width>0&&r.left<a.right+3&&r.right>a.left-3&&r.top<a.bottom+3&&r.bottom>a.top-3);
 }
}
window.addEventListener('resize',positionSun);
new ResizeObserver(positionSun).observe($('solar'));
// Keep the dusk shortcut and the rate of playback tied to Wushan's solar
// elevation in the selected season. Compute once, independent of wall clock.
const sunsets=[0,1,2,3].map(s=>{
 let t=1050;
 while(t<1200&&solarPosition(s,t)[2]>0)t++;
 return t;
});
let curveSeason=-1,lastNight=null;
function displaySun(){
 const whole=Math.floor(minutes),text=timeString(whole);
 $('readout').textContent=$('clockLabel').textContent=$('rideTime').textContent=text;
 const afterDark=whole>=sunsets[season];
 for(const b of sunButtons){
   b.setAttribute('aria-label','调整校园时间，当前 '+text);
   if(afterDark!==lastNight)b.querySelector('i').innerHTML=afterDark?
     svg('<path d="M20.7 14.3A9 9 0 0 1 9.7 3.4a9 9 0 1 0 11 10.9Z"/><path d="M17 3v6m-3-3h6"/>'):icon('sun');
 }
 lastNight=afterDark;
 $('solar').classList.toggle('afterDark',afterDark);
 for(const field of sunFields)if(document.activeElement!==field&&!field.hasAttribute('aria-invalid'))field.value=text;
 if(!$('solar').hidden){
   const height=t=>Math.asin(solarPosition(season,t)[2])/rad;
   const x=t=>(t-450)*280/930,y=t=>28-21*height(t)/90;
   if(curveSeason!==season){
     const dusk=$('eveningStop'),moment=sunsets[season]+8;
     dusk.dataset.time=String(moment);
     dusk.querySelector('span').textContent=timeString(moment);
     dusk.setAttribute('aria-label','暮色，'+timeString(moment));
     const path='M'+Array.from({length:63},(_,i)=>450+i*15).map(t=>x(t).toFixed(2)+' '+y(t).toFixed(2)).join('L');
     $('sunPath').setAttribute('d',path);
     $('sunLine').setAttribute('d',path);
     // Half-hour marks fit the same solar range as the draggable graph.
     const ticks=Array.from({length:32},(_,i)=>'M'+x(450+i*30).toFixed(2)+' 28v-'+(i%2?4:1.5));
     $('sunTicks').setAttribute('d',ticks.join(''));
     $('sunFill').setAttribute('d',path+'L280 28H0Z');
     curveSeason=season;
   }
   $('sunCut').setAttribute('width',x(whole));
   $('sunAxis').setAttribute('d','M'+x(whole)+' 28V'+y(whole));
   // A CSS disc stays round even when a short viewport flattens the SVG.
   const marker=$('sunPoint'),progress=x(whole)/280;
   marker.style.left='calc('+progress*100+'% + '+(12-progress*24)+'px)';
   marker.style.top=y(whole)/46*100+'%';
   const elevation=Math.round(height(whole))+'°';
   $('altitude').textContent=labels[season]+' · '+(afterDark?'日落 '+timeString(sunsets[season]):'太阳高度 '+elevation);
   $('sunSummary').textContent=labels[season]+' · '+(afterDark?'夜间':elevation);
   for(const b of sunStops)a11y(b,whole===+b.dataset.time);
 }
 for(const slider of [$('hour'),$('lightTime')]){
   if(slider.valueAsNumber!==whole)slider.value=String(whole);
   slider.setAttribute('aria-valuetext',text)
 }
}
// Keep the fractional minute through pause/resume. Camera and lighting draws
// sample one monotonic play clock, even on displays that skip frames.
let runningSun=!reduce,sunEpoch=performance.now(),sunFrame=0,sunTween=null;
function sunMinute(now=performance.now()){
 const previous=minutes;
 if(runningSun&&mode&&!document.hidden&&!dialog.open){
   const q=clamp(1-Math.abs(minutes-sunsets[season])/60,0,1);
   minutes=Math.min(1380,minutes+Math.max(0,now-sunEpoch)*.001/(1+2*q*q*(3-2*q)));
   if(Math.floor(minutes)!==Math.floor(previous))displaySun();
   if(minutes>=1380)flowState(false)
 }
 sunEpoch=now;
 if(!sunTween)return minutes;
 const {at,from,duration,jump}=sunTween,t=clamp((now-at)/duration,0,1);
 if(t>=1){sunTween=null;return minutes}
 const eased=jump?t*t*(3-2*t):1-(1-t)**3;
 return from+(minutes-from)*eased
}
function scheduleSun(){
 if(!sunFrame&&mode&&renderer&&!dialog.open&&!document.hidden&&(runningSun||sunTween))
   sunFrame=requestAnimationFrame(sunTick)
}
function sunTick(){
 sunFrame=0;
 if(!mode||!renderer||dialog.open||document.hidden||(!runningSun&&!sunTween))return;
 // The motion loop already samples the sun on every camera frame. On a
 // stationary view, limit GPU work and leave the landmark DOM untouched.
 if(frame)return;
 const fps=sunTween?60:view[3]>600?6:coarse?10:15;
 if(performance.now()-sunEpoch>=1000/fps-2)drawWorld(true);
 else scheduleSun()
}
function resumeSun(){
 sunEpoch=performance.now();
 cancelAnimationFrame(sunFrame);sunFrame=0;scheduleSun()
}
document.addEventListener('visibilitychange',resumeSun);
dialog.addEventListener('close',resumeSun);
function flowState(active){
 runningSun=active;sunTween=null;resumeSun();
 const b=$('flow'),end=minutes>=1380;
 b.title=active?'暂停时间':end?'从早晨开始':'继续时间';
 b.setAttribute('aria-label',b.title);
 b.querySelector('path').setAttribute('d',active?'M6 5h4v14H6zm8 0h4v14h-4z':'M6 4l13 8-13 8Z');
 const play=$('sunFlow');
 play.setAttribute('aria-label',b.title);
 play.title=b.title;
 play.querySelector('i').innerHTML=icon(active?'pause':'play');
 $('flowHint').textContent=active?'日落前后放慢，23:00 暂停':end?'已到夜间，点播放从 07:30 开始':'时间已暂停，可输入 07:30 至 23:00';
}
$('flow').onclick=$('sunFlow').onclick=()=>{
 for(const field of sunFields)resetTimeField(field);
 const play=!runningSun,from=sunMinute(),restart=play&&minutes>=1380;
 if(restart){minutes=450;displaySun()}
 const pending=sunTween;
 flowState(play);
 sunTween=restart&&!quietMotion.matches?{at:sunEpoch,from,duration:620,jump:true}:pending;
 request(moving)
};
flowState(runningSun);
quietMotion.addEventListener('change',()=>{
 if(quietMotion.matches){flowState(false);request()}
});
function adjustTime(mins,preset=false){
 const target=clamp(+mins,450,1380);
 if(!Number.isFinite(target))return;
 for(const field of sunFields)if(field.hasAttribute('aria-invalid')&&field!==document.activeElement){
   clearTimeError(field);field.value=timeString(target);
 }
 if(!runningSun&&minutes===target)return;
 const now=performance.now(),from=sunMinute(now),gap=Math.abs(target-from);
 const jump=preset||(gap>40&&!sunTween);
 stopAuto();cancel();minutes=target;flowState(false);displaySun();
 // Retarget the in-flight light, never the previous slider value. The
 // handle and label follow input immediately while the light catches up.
 if(!quietMotion.matches&&gap>.001){
   const duration=preset?clamp(300+gap*.75,340,680):jump?235:115;
   sunTween={at:now,from,duration,jump}
 }
 request()
}
preferences.adjustTime=adjustTime;
for(const b of sunButtons)b.onclick=e=>{
 const open=$('solar').hidden;
 panelSun(open);
 if(open&&!e.detail)$('sunTime').focus({preventScroll:true});
 if(!open&&e.detail)b.blur();
};
$('sunClose').onclick=e=>panelSun(false,!e.detail);
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
 if(!$('solar').hidden&&!e.target.closest('#daylight,#rideSun,#solar'))panelSun(false)
},true);
for(const field of sunFields){
 function setExact(validate){
   if(!field.validity.valid){
     if(validate){
       field.setAttribute('aria-invalid','true');
       const compact=field.id==='sunTime'&&matchMedia('(max-height:500px) and (orientation:landscape)').matches;
       $(field.id==='sunTime'?'sunError':'prefsError').textContent=compact?'可选时间 07:30–23:00':'请输入 07:30 至 23:00 之间的时间';
       positionSun();
     }
     return;
   }
   clearTimeError(field);
   adjustTime(field.valueAsNumber/60000,true);
 }
 field.oninput=()=>setExact(false);
 field.onchange=()=>setExact(true);
 field.onblur=()=>{if(!field.validity.valid)setExact(true);else resetTimeField(field)};
 field.onkeydown=e=>{
   if(e.key==='Enter'){
     e.preventDefault();setExact(true);
     if(field.validity.valid){
       if(field.id==='sunTime')panelSun(false,true);
       else field.blur();
     }
   }
 };
}
$('settings').addEventListener('close',()=>resetTimeField($('settingsTime')));
$('hour').oninput=$('hour').onchange=e=>adjustTime(e.target.value);
for(const b of sunStops)b.onclick=()=>adjustTime(b.dataset.time,true);
showRig();displaySun();
