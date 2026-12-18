// SPDX-License-Identifier: MIT
// A capsule along each vehicle's wheelbase. Dynamic bays vacate the same
// position in rendering and in physics when a parked vehicle is picked up.
let contacts=null,incident=null;
const buildings=typeof grade==='undefined'?null:grade.buildings;
function bayHit(x,y,z,r,dx,dy){
 function check(b){
   if(b.stock&&borrowed.has(b.key)||Math.abs(x-b.x)>1.4||Math.abs(y-b.y)>1.4)return null;
   const a=b.yaw*rad,s=Math.sin(a),c=Math.cos(a);
   const u=x-b.x,v=y-b.y,t=clamp(u*s+v*c,-.54,.54),X=u-s*t,Y=v-c*t;
   if(X*X+Y*Y>(r+.225)**2||X*dx+Y*dy>1e-8)return null;
   const h=b.lift??rideSurface(b.x,b.y,renderer.land);
   if(z>h+1.07||z+1.65<h)return null;
   const d=Math.hypot(X,Y)||1;
   return {nx:X/d,ny:Y/d,kind:'parked'}
 }
 for(const b of parkedBikes){const hit=check(b);if(hit)return hit}
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const bay=racks.get(rackCell(x,y)+i*2048+j);
   if(bay)for(const b of bay){const hit=check(b);if(hit)return hit}
 }
 return null
}
function outsideMap(x,y){return x<CAMPUS_BOUNDS.minX||y<CAMPUS_BOUNDS.minY||x>CAMPUS_BOUNDS.maxX||y>CAMPUS_BOUNDS.maxY}
function groundAt(x,y,z){
 if(arenaSurface.active){
  // view[2] is the look-at point (eye + 16 m along the view), not a floor
  // datum. On foot the walker's eye sits one eye-height above the gym floor.
  const floor=z??(view?eyeAt()[2]-1.65:0);
  return arenaSurface.ground(x,y,floor)??floor
 }
 if(buildings&&Number.isFinite(z)){
   const surface=buildings.ground(x,y,z);
   if(surface!=null)return surface;
 }
 return rideSurface(x,y,renderer.land)
}
function onSolid(x,y,land){
 if(arenaSurface.active)return !arenaSurface.solid(x,y,view?eyeAt()[2]-1.65:0,0,0);
 if(outsideMap(x,y)||contacts.lake(x,y)!=null)return false;
 const road=rideSurface(x,y,land);
 return !buildings?.vehicle(x,y,road)&&!contacts.hit(x,y,road,.24,1.66)
}
function obstacle(x,y,z,r,dx,dy){
 if(arenaSurface.active)return arenaSurface.solid(x,y,z,dx,dy)?{nx:0,ny:0,kind:'edge'}:null;
 if(outsideMap(x,y))return {nx:0,ny:0,kind:'edge'};
 return contacts.hit(x,y,z,r,1.65,dx,dy)||bayHit(x,y,z,r,dx,dy)
}
function bikeContact(c,x,y,s,n,reach){
 const dx=x-c.x,dy=y-c.y;
 const deck=buildings?.rideHeight(c.x,c.y);
 for(const d of [reach,0,-reach]){
   const u=x+s*d,v=y+n*d;
   const surface=buildings?.rideHeight(u,v);
   const road=surface??groundAt(u,v),r=d===0?.276:.224;
   if(buildings?.vehicle(u,v,road,r)){
     // A traversable entrance at the end of a rideable deck is a stop, not
     // a high-speed collision. Do not suppress impacts with real walls.
     const walk=deck!=null&&buildings.walkEntry(u,v,deck,r);
     return {nx:-s,ny:-n,kind:walk?'walk':'building'};
   }
   // A cut beside the deck can drop over a metre. Check the leading
   // wheel against the last safe centre in both travel directions.
   if((deck!=null)!==(surface!=null)&&Math.abs(road-(deck??groundAt(c.x,c.y)))>.15)
     return {nx:0,ny:0,kind:'edge'};
   const h=obstacle(u,v,road,r,dx,dy);
   if(h)return h
 }
 return null
}
function rememberBank(c,x,y,yaw){
 const b=c.bank;
 if(b&&Math.hypot(b[0]-x,b[1]-y)<.55)return;
 if(!b||Math.abs(groundAt(x,y)-groundAt(...b))<1.4)c.lastBank=b;
 c.bank=[x,y,yaw]
}
// Reuse the bell's context after the user enables music. No sample downloads.
function contactSound(wet,force){
 if($('audio').paused||!bellCtx||bellCtx.state!=='running')return;
 const ac=bellCtx,t=ac.currentTime;
 const duration=wet?.82:.23;
 const buffer=ac.createBuffer(1,Math.floor(ac.sampleRate*duration),ac.sampleRate);
 const data=buffer.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 const src=ac.createBufferSource(),filter=ac.createBiquadFilter(),amp=ac.createGain();
 filter.type='lowpass';filter.frequency.setValueAtTime(wet?5100:1470,t);
 filter.frequency.exponentialRampToValueAtTime(wet?435:78,t+duration);
 amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.10+force*.10,t+(wet?.065:.007));
 amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
 src.buffer=buffer;src.connect(filter);filter.connect(amp);amp.connect(ac.destination);src.start(t);
 const o=ac.createOscillator(),g=ac.createGain();
 o.frequency.setValueAtTime(wet?160:100,t);o.frequency.exponentialRampToValueAtTime(43,t+.19);
 g.gain.setValueAtTime(.06+force*.045,t);g.gain.exponentialRampToValueAtTime(.0001,t+.23);
 o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.25)
}
$('sound').addEventListener('click',()=>{
 try{if($('audio').paused){const ac=bellCtx??=new AudioContext();ac.resume().catch(()=>{})}}catch{}
},true);
const spill=document.createElement('div');
spill.id='spill';spill.hidden=true;
spill.innerHTML='<div class="spray"></div><button type="button" aria-keyshortcuts="R Escape"></button>';
document.body.append(spill);
const spray=spill.firstChild,recoverButton=spill.lastChild;
recoverButton.onclick=standUp;
function drops(){
 if(quietMotion.matches)return;
 const pieces=document.createDocumentFragment();
 for(let i=0;i<48;i++){
   const bead=document.createElement('i'),r=Math.random(),size=2+r*r*15;
   bead.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*92+'%;width:'+size+'px;height:'+size*(1+r*.29)+'px;animation-duration:'+(.45+r*1.7)+'s';
   pieces.append(bead)
 }
 spray.replaceChildren(pieces)
}
function clearIncident(){
 if(!incident)return;
 cancelAnimationFrame(incident.frame);incident=null;
 document.body.classList.remove('spilled');spill.hidden=true;spray.replaceChildren();
 $('scene').inert=false
}
function standUp(){
 const a=incident;if(!a||!renderer)return;
 const b=a.bike,wet=a.wet;
 const sprayCopy=wet&&!quietMotion.matches?spray.cloneNode(true):null;
 clearIncident();releaseMotion();rig=1;
 // Prefer a position beside the actual bike, within reach of F. Never
 // respawn the player on a different bank or on the other side of a wall.
 const [x,y,yaw]=a.bank;
 let floor=groundAt(x,y),found=null;
 for(let r=0;r<=4&&!found;r+=.38){
   for(let j=0;j<(r===0?1:20);j++){
     const angle=(yaw+180)*rad+j*Math.PI/10,u=x+r*Math.sin(angle),v=y+r*Math.cos(angle),h=groundAt(u,v);
     if(Math.abs(floor-h)>.58||!onSolid(u,v,renderer.land)||obstacle(u,v,h,.27,0,0))continue;
     if(r&&Array.from({length:Math.ceil(r/.17)},(_,i)=>(i+1)/Math.ceil(r/.17)).some(t=>{
        const p=x+(u-x)*t,q=y+(v-y)*t;
        return !onSolid(p,q,renderer.land)
     }))continue;
     found=[u,v,h];break
   }
 }
 const [u,v,h]=found||[x,y,floor];
 aim([u,v,h+1.65],b?Math.atan2(b.x-u,b.y-v)/rad:yaw,b?24:6);
 showRig();updateWalk();request();
 if(sprayCopy)dropsAfterReturn(sprayCopy,performance.now()-a.at)
}
function dropsAfterReturn(lens,elapsed){
 if(!lens.children.length||elapsed>2200)return;
 for(const bead of lens.children)bead.style.animationDelay=-elapsed+'ms';
 lens.animate([{opacity:.7},{opacity:0}],{duration:820,fill:'forwards'});
 lens.classList.add('drain');document.body.append(lens);setTimeout(()=>lens.remove(),950)
}
function enterSpill(water,x,y,yaw,speed,hit=null,bank=null){
 if(incident||!renderer)return;
 const wet=water!=null,ang=yaw*rad,bike=cycle;
 // Let the wheel settle back on the last clear approach instead of
 // leaving it embedded in the steps. Skip stale samples after a teleport.
 const previous=bike?.lastBank;
 const rebound=!wet&&previous&&Math.hypot(previous[0]-x,previous[1]-y)<1.2&&
   onSolid(previous[0],previous[1],renderer.land);
 const fallback=rebound?previous:bank||[bike?.x??x,bike?.y??y,yaw];
 const eye=eyeAt(),look=view[4],pitch=view[5];
 const side=hit?Math.sign(Math.cos(ang)*hit.nx-Math.sin(ang)*hit.ny)||1:1;
 const force=clamp(Math.abs(speed)/10,0,1);
 const impulse=wet?clamp(Math.abs(speed)*.85,1.5,7):Math.min(9,Math.abs(speed)*.86);
 // Clear the throttle before separating the rider. Keep the unit and its
 // ownership on dry ground, including non-summonable discoveries.
 releaseMotion();stopAuto();cancel();panelSun(false);
 if(bike){
   if(wet||rebound){bike.x=fallback[0];bike.y=fallback[1];bike.yaw=fallback[2]}
   leaveRide()
 }
 rig=1;showRig();
 const a=incident={wet,bike,bank:fallback,yaw:look,pitch,x:eye[0],y:eye[1],z:eye[2],
  vx:Math.sin(ang)*impulse,vy:Math.cos(ang)*impulse,vz:wet?-.4:1.2+1.45*force,
  water,force,side,age:0,clock:performance.now(),landed:false,frame:0};
 document.body.classList.remove('clear');document.body.classList.add('spilled');
 $('scene').inert=true;spill.hidden=false;spill.classList.toggle('wet',wet);
 spill.style.setProperty('--dip','0');
 recoverButton.hidden=true;
 recoverButton.innerHTML=(wet?'回到岸边':'起身')+'<kbd>R</kbd>';
 if(!wet)contactSound(false,force);
 if(quietMotion.matches){a.x=x;a.y=y;a.z=wet?water+.38:groundAt(x,y)+1.1;a.vx=a.vy=a.vz=0}
 a.frame=requestAnimationFrame(stepSpill)
}
function stepSpill(now){
 const a=incident;
 if(!a||!renderer||!mode)return;
 const dt=clamp((now-a.clock)*.001,.001,.075);a.clock=now;
 const quiet=quietMotion.matches;
 if(!a.landed){
   const n=Math.ceil(dt*100),step=dt/n;
   for(let j=0;j<n;j++){
     a.age+=step;
     const dx=a.vx*step,dy=a.vy*step,x=a.x+dx,y=a.y+dy;
     // Sweeping only the eye can clear a stair nosing, then descend inside
     // the solid stair core. Keep the lower body on the approach side too.
     const hit=contacts.hit(x,y,a.z-.43,.195,.6,dx,dy)||
       (!a.wet&&contacts.hit(x,y,groundAt(x,y),.28,1.65,dx,dy));
     if(hit){
       const k=Math.min(0,a.vx*hit.nx+a.vy*hit.ny)*1.22;
       a.vx-=k*hit.nx;a.vy-=k*hit.ny;
       if(!a.reflected){
         // A short sideways rebound puts the stopped vehicle within view.
         a.vx-=hit.ny*a.side*2.12;a.vy+=hit.nx*a.side*2.12;
         a.reflected=true;a.bounce=a.age
       }
     }else{a.x=x;a.y=y}
     const surface=contacts.lake(a.x,a.y);
     if(surface!=null){a.water=surface;a.wet=true;spill.classList.add('wet');recoverButton.innerHTML='回到岸边<kbd>R</kbd>'}
     a.z+=step*(a.vz-4.905*step);a.vz-=9.81*step;
     const floor=a.wet?a.water+.12:groundAt(a.x,a.y)+.58;
     if(quiet||a.z<=floor||a.age>1.8){
       a.landed=true;a.at=now;a.floor=floor;
       if(a.wet){contactSound(true,a.force);drops()}
       break
     }
   }
 }
 const t=a.landed?(now-a.at)*.001:0;
 const dip=Math.sin(clamp(t/.72,0,1)*Math.PI);
 if(a.landed){
   a.z=a.floor+(a.wet?(quiet?.29:.26*(1-Math.exp(-3*t))-.37*dip+.044*Math.sin(t*3.45)):quiet?.38:-.10*Math.sin(18*t)*Math.exp(-6*t));
   if(a.wet)spill.style.setProperty('--dip',quiet?'0':String(dip));
   if(recoverButton.hidden&&t>.21){recoverButton.hidden=false;recoverButton.focus({preventScroll:true})}
 }
 const ease=1-Math.exp(-4.2*(a.age+t));
 let yaw=a.yaw+(quiet?0:a.side*ease*(a.wet?4:16));
 let pitch=a.pitch+((a.wet?-2:8)-a.pitch)*ease+(quiet?0:Math.sin(Math.min(a.age+t,.86)*3.65)*19);
 if(a.reflected&&a.bike&&!a.wet&&!quiet){
   const u=clamp((a.age+t-a.bounce)/1.03,0,1),blend=u*u*(3-2*u);
   const target=Math.atan2(a.bike.x-a.x,a.bike.y-a.y)/rad;
   yaw+=clamp(saddleAngle(yaw,target),-108,108)*blend;
   pitch+=(-3-pitch)*blend
 }
 aim([a.x,a.y,a.z],yaw,pitch);
 view.roll=quiet?0:a.side*ease*(a.wet?.09*Math.exp(-2*t):.38-.19*Math.min(t,1));
 request(true);
 if(t>(quiet?.86:a.wet?4.3:2.6)){standUp();return}
 a.frame=requestAnimationFrame(stepSpill)
}
/* 场馆导览：场馆内步行时列出目的地，点选后沿场馆地图自动步行并标出路线。
   运动入口由 arena-link.js 往 [data-slot="sports"] 里追加，这里只留槽位。 */
const ARENA_TOUR_SPEED=5.76,ARENA_TOUR_TURN=5.8*180/Math.PI;
const ARENA_GROUPS=[
 {id:'main',title:'竞赛馆',rooms:['main','hoops','bird']},
 {id:'east',title:'东侧训练区',rooms:['net','upper','table','gym','class']},
 {id:'pool',title:'西侧泳馆',rooms:['pool','short','cafe']},
 {id:'hall',title:'门厅与公共区',rooms:['lobby','skate']}
];
const arenaDock=document.createElement('nav');
arenaDock.id='arenaDock';arenaDock.hidden=true;arenaDock.setAttribute('aria-label','场馆导览');
const arenaTargets=document.createElement('div');arenaTargets.dataset.slot='targets';
const arenaSportsSlot=document.createElement('div');arenaSportsSlot.dataset.slot='sports';arenaSportsSlot.hidden=true;
// Entering the lobby leaves the whole court visible. Keep only the two
// main actions on screen until the player asks for a route.
const arenaBar=document.createElement('div');arenaBar.className='arena-bar';
const arenaGuide=document.createElement('button');arenaGuide.type='button';
arenaGuide.id='arenaGuide';arenaGuide.textContent='场馆导览';
arenaTargets.id='arenaDestinations';arenaGuide.setAttribute('aria-controls',arenaTargets.id);
function showArenaGuide(open){
 arenaTargets.hidden=!open;
 arenaGuide.setAttribute('aria-expanded',String(open));
 arenaDock.classList.toggle('expanded',open);
}
showArenaGuide(false);
arenaGuide.onclick=()=>showArenaGuide(arenaTargets.hidden);
arenaBar.append(arenaGuide,arenaSportsSlot);
arenaDock.append(arenaBar,arenaTargets);
document.body.append(arenaDock);
const arenaRouteSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');
arenaRouteSvg.id='arenaRoute';arenaRouteSvg.setAttribute('aria-hidden','true');arenaRouteSvg.hidden=true;
document.body.append(arenaRouteSvg);
const arenaTargetButtons=new Map();
let arenaExitButton=null,arenaTour=null,arenaRooms=[],arenaRoomsKey='',arenaDockHere=null,arenaDockWalking=null,arenaSportsSeen=null;
function arenaWrap(deg){return ((deg+180)%360+360)%360-180}
function arenaFoot(){
 const [x,y,z]=eyeAt();
 const floor=arenaSurface.active?(arenaSurface.ground(x,y,z-1.65)??z-1.65):z-1.65;
 return [x,y,floor]
}
function arenaRegion(id,room){
 for(const group of ARENA_GROUPS)if(group.rooms.includes(id))return group.id;
 // Unknown rooms fall back to the hall side their target sits on.
 return room.target[0]<120?'pool':room.target[0]>180?'east':'main'
}
function arenaDockBuild(){
 const lists=new Map(ARENA_GROUPS.map(g=>[g.id,[]]));
 for(const r of arenaRooms)lists.get(arenaRegion(r.id,r)).push(r);
 const frag=document.createDocumentFragment();
 arenaTargetButtons.clear();arenaExitButton=null;
 for(const group of ARENA_GROUPS){
  const list=lists.get(group.id);
  if(!list.length&&group.id!=='hall')continue;
  const section=document.createElement('section');section.className='arena-group';section.setAttribute('aria-label',group.title);
  const title=document.createElement('h3');title.className='arena-group-title';title.textContent=group.title;
  const row=document.createElement('div');row.className='arena-group-list';
  for(const r of list){
   const b=document.createElement('button');b.type='button';b.className='arena-target';b.dataset.room=r.id;b.textContent=r.name;
   row.append(b);arenaTargetButtons.set(r.id,b);
  }
  if(group.id==='hall'){
   const b=document.createElement('button');b.type='button';b.className='arena-target arena-exit';b.dataset.exit='north';b.textContent='竞赛馆北门（出馆）';
   row.append(b);arenaExitButton=b;
  }
  section.append(title,row);frag.append(section);
 }
 arenaTargets.replaceChildren(frag);
 arenaDockHere=null;arenaDockWalking=null;
}
arenaTargets.addEventListener('click',e=>{
 const b=e.target.closest('button.arena-target');if(!b)return;
 if(b.dataset.exit)arenaTourGo({exit:true});
 else if(b.dataset.room)arenaTourGo({room:b.dataset.room});
 if(arenaTour){
  showArenaGuide(false);
  if(!e.detail)arenaGuide.focus({preventScroll:true});
 }
 if(e.detail)b.blur()
});
function arenaTourSync(){
 if(!arenaSurface)return;
 const ready=!!arenaSurface.ready;
 if(ready){
  const rooms=arenaSurface.rooms(),key=rooms.map(r=>r.id+'|'+r.name).join(';');
  if(key!==arenaRoomsKey){arenaRoomsKey=key;arenaRooms=rooms;arenaDockBuild()}
 }
 const active=ready&&arenaSurface.active;
 if(arenaTour&&!active)arenaTourStop(false);
 const show=active&&rig===1&&!cycle&&!incident;
 if(arenaDock.hidden===show){
   arenaDock.hidden=!show;
   if(!show)showArenaGuide(false);
 }
 let here=null;
 if(active){
  const p=arenaFoot();
  here=arenaSurface.room(p[0],p[1],p[2]);
 }
 if(here!==arenaDockHere){
  arenaDockHere=here;
  for(const [id,b] of arenaTargetButtons){
   if(id===here)b.setAttribute('aria-current','location');
   else b.removeAttribute('aria-current');
  }
 }
 const walking=arenaTour?arenaTour.key:'';
 if(walking!==arenaDockWalking){
  arenaDockWalking=walking;
  for(const [id,b] of arenaTargetButtons)b.toggleAttribute('data-walking',walking==='room:'+id);
  if(arenaExitButton)arenaExitButton.toggleAttribute('data-walking',walking==='exit:north');
 }
 // The sports entry belongs to arena-link.js; reflect its availability when present.
 const sports=window.arenaSports;
 if(sports&&sports!==arenaSportsSeen){
  arenaSportsSeen=sports;
  try{
   const notify=()=>{try{arenaTourSync()}catch{}};
   if(sports.onchange==null)sports.onchange=notify;
   else if(typeof sports.onchange==='function')sports.onchange(notify);
  }catch{}
 }
 let sportsOk=false;
 if(sports){
  try{const a=sports.available;sportsOk=(typeof a==='function'?a():a)!==false}catch{sportsOk=false}
 }
 if(arenaSportsSlot.hidden===sportsOk)arenaSportsSlot.hidden=!sportsOk;
}
function arenaTourClearRoute(){
 if(!arenaRouteSvg.hidden||arenaRouteSvg.firstChild){arenaRouteSvg.replaceChildren();arenaRouteSvg.hidden=true}
}
function arenaTourStop(redraw=true){
 const t=arenaTour;if(!t)return false;
 arenaTour=null;
 if(t.frame)cancelAnimationFrame(t.frame);
 arenaTourClearRoute();
 arenaDockWalking='';
 for(const [,b] of arenaTargetButtons)b.removeAttribute('data-walking');
 if(arenaExitButton)arenaExitButton.removeAttribute('data-walking');
 if(redraw)request();
 return true
}
function arenaTourGo(spec){
 if(!mode||!renderer||rig!==1||cycle||incident||leap||!arenaSurface.ready||!arenaSurface.active||dialog.open||$('settings').open)return false;
 const key=spec.exit?'exit:north':'room:'+spec.room;
 if(arenaTour&&arenaTour.key===key){arenaTourStop();return false}
 const from=arenaFoot();
 let point=null,name='',roomId=null;
 if(spec.exit){point=arenaSurface.entry;name='竞赛馆北门（出馆）'}
 else{
  const room=arenaRooms.find(r=>r.id===spec.room);
  if(room){point=room.target;name=room.name;roomId=room.id}
 }
 if(!point)return false;
 if(!spec.exit&&roomId&&arenaSurface.room(from[0],from[1],from[2])===roomId&&Math.hypot(point[0]-from[0],point[1]-from[1])<1){
  arenaTourStop();return false
 }
 let path=arenaSurface.route(from,point);
 if(!path.length){
  if(Math.hypot(point[0]-from[0],point[1]-from[1])<.05)path=[from.slice(),point.slice()];
  else{toast('暂时找不到前往'+name+'的步行路线');return false}
 }
 path[0]=from.slice();
 const guide=createArenaGuide(path,{speed:ARENA_TOUR_SPEED,turn:ARENA_TOUR_TURN});
 arenaTourStop(false);
 arenaTour={key,kind:spec.exit?'exit':'room',room:roomId,name,goal:point.slice(),guide,phase:'route',last:performance.now(),frame:0,stuck:0};
 for(const [id,b] of arenaTargetButtons)b.toggleAttribute('data-walking',key==='room:'+id);
 if(arenaExitButton)arenaExitButton.toggleAttribute('data-walking',key==='exit:north');
 arenaDockWalking=key;
 request(true);
 arenaTour.frame=requestAnimationFrame(arenaTourTick);
 return true
}
function arenaTourTick(now){
 const t=arenaTour;if(!t)return;
 t.frame=0;
 if(!mode||!renderer||rig!==1||cycle||incident||!arenaSurface.active||dialog.open||$('settings').open){arenaTourStop();return}
 const dt=clamp((now-t.last)*.001,.001,.09);t.last=now;
 const before=eyeAt();
 let want=0;
 if(t.phase==='route'){
  const res=t.guide.step(arenaFoot(),view[4],dt);
  // view holds the look-at point, so turn the camera around the eye (aim),
  // not by overwriting view[4], which would swing the eye 16 m sideways.
  if(res.yaw!==view[4])aim(before,res.yaw,view[5]);
  if(res.dx||res.dy){
   want=Math.hypot(res.dx,res.dy);
   // Steer exactly along the path: forward/right are resolved against the
   // facing yaw, so the camera turns smoothly while the walker follows the line.
   const a=res.yaw*rad;
   const f=res.dx*Math.sin(a)+res.dy*Math.cos(a),r=res.dx*Math.cos(a)-res.dy*Math.sin(a);
   translate(f,r);
  }
  if(res.arrived){
   if(t.kind==='exit')t.phase='exit';
   else{const name=t.name;arenaTourStop();toast('已到达 · '+name);return}
  }
 }else{
  // Keep walking north through the lobby door; translate() switches back to
  // the campus world and sets the exit pose on its own.
  const d=ARENA_TOUR_SPEED*dt,delta=arenaWrap(-view[4]),limit=ARENA_TOUR_TURN*dt;
  const yaw=arenaWrap(view[4]+Math.max(-limit,Math.min(limit,delta)));
  if(yaw!==view[4])aim(before,yaw,view[5]);
  const a=yaw*rad;
  want=d;translate(d*Math.cos(a),-d*Math.sin(a));
  if(!arenaSurface.active){arenaTourStop();return}
 }
 const after=eyeAt();
 if(want>.001&&Math.hypot(after[0]-before[0],after[1]-before[1])<want*.25){
  if(++t.stuck>=14){toast('前方无法通行，已停止自动步行');arenaTourStop();return}
 }else t.stuck=0;
 if(!mode||!renderer)return;
 request(true);
 if(arenaTour===t)t.frame=requestAnimationFrame(arenaTourTick);
}
// Route overlay: project the remaining waypoints with the renderer's own
// projection, the same one place() uses for landmark pins.
function arenaTourDraw(project){
 if(!arenaTour||!project||!arenaSurface.active){arenaTourClearRoute();return}
 const pos=arenaFoot();
 const line=arenaTour.phase==='exit'?[pos,[pos[0],pos[1]+4,pos[2]]]:arenaTour.guide.remaining(pos);
 const segs=[];let cur=[];
 const add=p=>{
  const s=project([p[0],p[1],p[2]+.05]);
  if(!s||!(s[2]>.18)){if(cur.length>1)segs.push(cur);cur=[];return}
  cur.push(s[0].toFixed(1)+' '+s[1].toFixed(1));
 };
 for(let i=0;i<line.length-1;i++){
  const a=line[i],b=line[i+1];
  const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/1.2));
  for(let j=0;j<n;j++){const u=j/n;add([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u])}
 }
 add(line[line.length-1]);
 if(cur.length>1)segs.push(cur);
 let d='';
 for(const seg of segs){if(seg.length<2)continue;d+='M'+seg[0]+'L'+seg.slice(1).join('L')}
 if(!d){arenaTourClearRoute();return}
 const goal=project([arenaTour.goal[0],arenaTour.goal[1],arenaTour.goal[2]+.12]);
 const mark=goal&&goal[2]>.2?'<circle class="arena-route-goal" cx="'+goal[0].toFixed(1)+'" cy="'+goal[1].toFixed(1)+'" r="6"/>':'';
 arenaRouteSvg.innerHTML='<path class="arena-route-casing" d="'+d+'"/><path class="arena-route-line" d="'+d+'"/>'+mark;
 arenaRouteSvg.hidden=false;
}
// Read-only handle for automated checks; app scope variables are not reachable
// from Playwright's evaluate().
window.__arenaTour={
 get active(){return arenaSurface.active},
 get pose(){if(!view||!renderer)return null;const p=arenaFoot();return p},
 get view(){return view?view.slice():null},
 get room(){if(!view||!renderer||!arenaSurface.ready||!arenaSurface.active)return null;const p=arenaFoot();return arenaSurface.room(p[0],p[1],p[2])},
 get walking(){return !!arenaTour},
 get target(){return arenaTour?arenaTour.key:null},
 get dock(){return !arenaDock.hidden},
 get speed(){return ARENA_TOUR_SPEED},
 get turnRate(){return ARENA_TOUR_TURN},
 get path(){if(!arenaTour||!view||!renderer)return [];return arenaTour.guide.remaining(arenaFoot())},
 get ready(){return !!arenaSurface.ready},
 get rooms(){return arenaSurface.ready?arenaSurface.rooms():[]},
 get exit(){return arenaSurface.exit},
 get entry(){return arenaSurface.ready?arenaSurface.entry:null}
};
