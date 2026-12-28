// SPDX-License-Identifier: MIT
import * as T from 'three';
import {makePost} from './post.js';
import {makeRescue} from './rescue.js';
import {makeDeck} from './walk.js';
import {createVoyage} from './voyage.js';
import {shotProfile,distanceLabel} from './range.js';
import {makeTrails} from './traces.js';
import {shipAmbience} from './ambience.js';
import {shipSounds} from './effects.js';

const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s);
const vec=(...p)=>new T.Vector3(...p);
const {PI,cos,sin,abs,hypot}=Math;
const {clamp,radToDeg,damp}=T.MathUtils;
const text=(id,s)=>{const a=$(id);if(a.textContent!==s)a.textContent=s};
const fromBow=(ang,pitch)=>vec(-cos(ang)*cos(pitch),sin(pitch),sin(ang)*cos(pitch));
const zero=()=>({x:0,z:0,speed:0,heading:0,turn:0,time:0,telegraph:0,rudder:0,shaft:0,odometer:0,roll:0,trim:0,heave:0,bank:0,sway:0});
const stopKey=e=>e.altKey||e.ctrlKey||e.metaKey||$('#credits').open||!$('#progress').hidden;
export function sailing({scene,model,rig,rigs,view,controls,renderer,shadows,redraw,press,lake,wet,cancel,trial}){
 const get=n=>model.getObjectByName(n);
 const state=zero(),sound=shipSounds(),deck=makeDeck(model,sound.cue),p=deck.p;
 const ambient=shipAmbience(),sea=createVoyage(scene,trial),trails=makeTrails(scene,ambient.impact),camera=new T.PerspectiveCamera(74,1,.032,56000);
 const shore=trial?.shore;
 trial?.connect(state);
 const post=makePost({rigs,rig,deck,play:sound.cue});
 const rescue=makeRescue({model,deck,state,camera,play:sound.cue,hint});
 const hud=$('#aboard'),keys=new Set(),ray=new T.Raycaster();
 const helm=get('Helm_Wheel'),needle=get('Helm_Indicator'),rudder=get('Shell_Rudder'),port=get('Shell_Screw_Port'),star=get('Shell_Screw_Starboard');
 for(const n of [helm,needle,rudder,port,star])n.matrixAutoUpdate=true;
 const cabin=new T.PointLight(0xffe3b5,0,5,1.25);
 scene.add(cabin);
 const glass=[];model.traverse(o=>{
  const m=o.material;if(m?.name==='Yuki_Br_glass'&&!glass.includes(m)){m.depthWrite=false;glass.push(m)}
 });
 let mode='studio',start=0,drag=null,pan=.264,tilt=.24,dist=99,noticeTimer=0,shake=0,last=0,wasInside=false,pitchZoom=1;
 let firingPointer=null;
 let glance=false,lens=1,lag=0,headingLag=0,kick=0,lastRing=-3,drift=0;
 const flag=get('Ensign'),cloth=flag.geometry.attributes.position,rest=cloth.array.slice();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function animateFlag(s){
   if(reduced.matches)return;
   const t=s.time*(3.28+Math.abs(s.speed)*.22);
   for(let j=0;j<rest.length;j+=3){
     const u=rest[j]/2.92,phase=t-u*10+rest[j+1]*.92;
     cloth.array[j+1]=rest[j+1]+u*(.092*sin(phase)+.061*sin(phase*1.77));
     cloth.array[j+2]=rest[j+2]+u*(.197*cos(phase)+.071*cos(phase*2.24)+s.rudder*.25);
   }
   cloth.needsUpdate=true;flag.geometry.computeVertexNormals();
 }
 const active=()=>mode!=='studio';
 const steering=()=>mode==='helm'||mode==='chase';
 const hasSeat=r=>mode==='gun'&&post.seated&&post.gun===r;
 function hint(s){
   if(!s)return;clearTimeout(noticeTimer);text('#hint',s);$('#hint').hidden=false;
   noticeTimer=setTimeout(()=>$('#hint').hidden=true,2000);
 }
 const forget=()=>{keys.clear();drag=null;firingPointer=null;all('#touch button').forEach(b=>b.classList.remove('down'));rig.stop()};
 function engineParts(){
   const {shaft,rudder:r}=state;
   port.rotation.x=shaft;star.rotation.x=-shaft;
   rudder.rotation.y=r*.61;helm.rotation.x=-r*4.88;needle.rotation.x=-r*1.21;
 }
 function followView(){
   pan=trial?1.09:.264;
   tilt=trial?.59:.24;
   dist=trial?126:99;
 }
 function reset(){
  post.exit();rescue.reset();rig.reset();Object.assign(state,zero());shore?.reset(state);drift=0;
  engineParts();forget();
  deck.locate(-19.46,1.76,true);
  for(const d of deck.doors){
    d.goal=d.t=0;if(d.slide)d.node.position.x=d.x+.51;else d.node.rotation.y=0;
  }
  followView();trails.tick(0,state,true);
  if(active())setMode('walk');
 }
 function setMode(next){
   if(!$('#progress').hidden)return;
   const old=mode;
   if(next==='gun'&&(!post.gun||old!=='walk'))return;
   if(old==='gun'&&(next==='helm'||next==='chase')){
     if(post.seated){trails.release();post.select(next==='chase');pitchZoom=1;hudUpdate()}
     return;
   }
   if(old==='gun'){trails.release();post.exit()}
   if(next!=='walk')rescue.leave();
   if(next==='studio')rescue.reset();
   if(next==='studio'&&old==='studio')return;
   const saved=steering()&&['chase','helm'].includes(next)?[...keys]:[];
   forget();for(const k of saved)keys.add(k);cancel();mode=next;
   glance=false;lens=1;lag=0;headingLag=0;kick=0;
   scene.userData.voyage=active()?state:null;
   scene.userData.indoor=next==='helm';
   const on=active(),gun=mode==='gun',seat=mode==='helm';
   if(on&&!deck.moving&&mode==='walk'&&p.seat)deck.rise();
   if(on&&seat){if(!p.seat?.helm)deck.sit(deck.chairs[0]);p.yaw=0;p.pitch=-.241}
   hud.dataset.mode=mode;

   if(mode==='chase'&&old==='studio')followView();
   if(mode==='gun'){pitchZoom=1}
   if(on&&old==='studio'){
    lake.show(false);sea.show(true);start=0;
    rig.show('full');cancel();
   }
   controls.enabled=!on;
   document.body.classList.toggle('sailing',on);
   $('#views').hidden=on;$('#modes').hidden=hud.hidden=!on;
   $('#cockpit').hidden=true;
   $('#touch').hidden=gun;
   hud.classList.toggle('gunnery',gun);
   press('mode',mode);
   for(const m of glass)m.opacity=on?.081:.32;
   if(!on){
     view.classList.remove('gunner');
     ambient.update(false,state,false);
     cloth.array.set(rest);cloth.needsUpdate=true;flag.geometry.computeVertexNormals();
     view.blur();sea.show(false);lake.show(wet());sound.update(false,0);cabin.intensity=0;
     trails.tick(0,state,true);rig.show('full');
   }else{
     shadows({target:vec(0,8,0)},mode==='chase'?73:mode==='gun'?69:12);
     hudUpdate();
     if(mode==="walk")last=0;
   }
   $('#hint').hidden=true;if(on)view.focus({preventScroll:true});redraw();
 }
 function jump(id){
   if(mode==='gun'){hint('请先离开炮位');return}
   rescue.leave();
   if(rigs.some(r=>r.id===id)){
     const q=deck.gunLanding(id);
     if(q){deck.locate(q.x,q.z,q.level,q.yaw,q.pitch);setMode('walk')}
     return;
   }
   const spots={
    start:[-19.46,1.76,true],wheel:[-22.883,1.07,true,-1.1,-.41],
    left:[-23.37,1.41,true,.71,-.43],right:[-23.37,-1.41,true,-.71,-.43],
    base:[-19.1,4.02,false,-1.57,-.34],map:[-21.48,.65,false,.12,-.31],
    boat:[.455,4.754,false,-1.57,-.51],buoy:[34.13,4.055,false,-1.57,-.45],
    fore:[-36.65,2.94,false,PI+.77,-.08],
    motors:[-8.41,0,false,.16,-.22],power:[10.52,0,false,.17,-.24],
    supply:[22.6,0,false,.14,-.25],duty:[32.075,-.57,false,.31,-.2],
    stern:[44.54,1.51,false,-.37,-.11]
   };
   if(!spots[id])return;
   deck.locate(...spots[id]);setMode('walk');
 }
 const stations=document.createElement('optgroup');
 stations.label='炮旁甲板 · 需自行入座';
 for(const r of rigs)stations.appendChild(new Option(r.title+' 旁',r.id));
 $('#travel').appendChild(stations);
 const candidate=()=>rescue.seated?rescue.option():p.seat||deck.returnLadder()||rescue.option()||post.option()||deck.options()[0];
 function operate(item){
   if(mode==='gun'){
     if(post.action()==='leave')setMode('walk');
     return;
   }
   if(!active()||mode==='chase'||deck.moving)return;
   if(!item&&!p.seat&&!rescue.seated)item=deck.returnLadder();
   if(rescue.seated||item?.rescue||!item&&rescue.option()){
     rescue.act(item?.rescue?item:rescue.option());return;
   }
   if(p.seat){deck.rise();setMode('walk');return}
   if(!item)item=candidate();
   if(item?.gun){if(mode==='walk'&&post.enter(item.gun))setMode('gun');return}
   if(!item){hint('请靠近舱门、梯口、座椅或炮座');return}
   if(item.helm){setMode('helm');return}
   const message=deck.action(item);if(message)hint(message);
 }
 function prop(dt){
   const s=state;
   const input=key=>Number(keys.has('Key'+key)||keys.has({A:'ArrowLeft',D:'ArrowRight',W:'ArrowUp',S:'ArrowDown'}[key]));
   let ahead=input('W')-input('S'),right=input('D')-input('A');
   if(steering())s.telegraph=clamp(s.telegraph+dt*.55*ahead,-1/3,1);
   else if(mode==='gun'){
     post.update(dt,ahead);right=0;
   }else if(rescue.seated){right=0}
   else{
     const m=dt*(keys.has('ShiftLeft')?3.28:1.73)/Math.max(1,hypot(ahead,right));
     deck.move(m*(-cos(p.yaw)*ahead-sin(p.yaw)*right),m*(sin(p.yaw)*ahead-cos(p.yaw)*right),dt);
     right=0;
   }
   s.rudder=damp(s.rudder,right,right===0?2.06:1.48,dt);
   if(shore){
     if(shore.step(s,dt))hint('接近岸边，已停车 · 反向车钟驶离');
   }else{
     const target=17.8*s.telegraph;
     const force=clamp((target-s.speed)*(s.telegraph===0?.41:.22),-1.54,1.18);
     s.speed+=dt*(force-.00035*s.speed*abs(s.speed)*s.rudder*s.rudder);
     if(abs(s.speed)<.018&&s.telegraph===0)s.speed=0;
     s.turn=damp(s.turn,-s.rudder*s.speed*.00585,.73,dt);
     const a=s.heading+s.turn*dt*.5;
     s.heading+=s.turn*dt;s.odometer+=abs(s.speed)*dt;
     drift=damp(drift,s.turn*7.3,1.1,dt);
     s.x-=dt*(s.speed*cos(a)+drift*sin(a));s.z+=dt*(s.speed*sin(a)-drift*cos(a));
   }
   s.shaft=(s.shaft+dt*(s.speed*.73+s.telegraph*6.1))%(2*PI);
   s.time+=dt;
   const wave=s.time,underway=abs(s.speed)/17.8,scale=reduced.matches?0:1;
   s.bank=damp(s.bank,-s.speed*s.turn*.027,1.12,dt);
   s.roll=scale*(s.bank+(.014+.006*underway)*sin(.91*wave)+.0068*sin(1.32*wave+1.16));
   s.trim=scale*(.0037*sin(1.04*wave)+.0019*sin(1.65*wave+.6)+underway*.0026);
   s.heave=scale*(.092*cos(1.19*wave)+.048*sin(1.65*wave));
   if(shore){s.roll*=.27;s.trim*=.27;s.heave*=.24}
   lag=damp(lag,underway,1.26,dt);
   headingLag=damp(headingLag,s.turn*1.38,.98,dt);
   engineParts();animateFlag(s);
 }
 function shot(tip,main,selected){
   trails.fire(tip,main,state,selected,post.gun?.id);
   if(!selected||reduced.matches)return;
   shake=Math.min(.032,shake+(main?.024:.004));
   kick=Math.min(1.38,kick+(main?1:.097));
 }
 function frame(now){
   const dt=start?Math.min(.1,Math.max(0,(now-start)*.001)):0;
   start=now;
   const enclosed=mode==='helm'||(mode==='gun'&&post.gun.main&&!post.third)||(mode==='walk'&&/室|间/.test(deck.room()));
   scene.userData.indoor=enclosed;
   ambient.update(true,state,enclosed);
   if(!document.hidden&&!$('#credits').open)prop(dt);
   const changed=deck.tick(dt);
   if(rescue.tick(dt,mode==='walk')||changed||mode==='gun'&&!post.seated)renderer.shadowMap.needsUpdate=true;
   const w=view.clientWidth,h=view.clientHeight;
   const asp=w/h;
   camera.aspect=asp;
   let fov=asp<1?86:73;
   if(mode==='chase'){
     fov=clamp(49+(1.54-asp)*15,48,72)+lag*3;
     const narrow=trial?clamp((1.14-asp)*1.7,0,1):0;
     const arm=dist*Math.max(1,.71/asp)/(1+.49*narrow)+lag*4;
     const bearing=pan+headingLag-.88*narrow;
     const elevation=clamp(tilt+narrow*.37,.039,1.53);
     camera.position.set(arm*cos(elevation)*cos(bearing),6+arm*sin(elevation),arm*cos(elevation)*sin(bearing));
     camera.position.z+=state.roll*camera.position.y*.72;
     camera.lookAt(-4,5.9+lag,0);
     camera.rotateZ(state.roll*.68);
   }else if(mode==='gun'){
     fov=post.view(camera,asp,pitchZoom);
   }else{
     camera.position.copy(rescue.eye()||deck.eye());
     if(mode==='helm'){
       fov=glance?49:clamp((asp<1?85:77)*lens,56,94);
       camera.position.y+=.015*sin(state.time*1.2)-.01*state.bank;
       camera.position.z+=clamp(state.bank*1.19,-.054,.054);
     }
     const facing=fromBow(glance?.143:p.yaw,glance?-.61:p.pitch);
     camera.lookAt(camera.position.clone().add(facing));
   }
   if(mode==='gun'&&(shake>.00001||kick>.0001)){
     const near=post.third?1:.34;
     camera.rotateX((shake*sin(state.time*81)+kick*.027)*near);
     camera.rotateZ(shake*.52*cos(state.time*59)*near);
     camera.translateZ((post.third?.29:.035)*kick);
     fov+=kick*near*2.1;shake*=Math.exp(-dt*7.4);kick*=Math.exp(-dt*5.42);
   }
   trails.tick(dt,state);
   const watching=mode==='gun'&&post.seated&&trails.observe(camera);
   camera.near=watching?1.5:.032;
   camera.fov=watching?49:fov;
   camera.updateProjectionMatrix();camera.updateMatrixWorld();
   const inside=['helm','walk'].includes(mode)&&!rescue.seated||mode==='gun'&&!post.third&&post.gun.main;
   cabin.position.copy(camera.position);
   cabin.position.y+=.05;cabin.intensity=inside?(mode==='gun'?1.85:p.up?1.32:2.06):0;
   if(inside&&(!wasInside||last===0||last.distanceToSquared(camera.position)>27)){
     last=camera.position.clone();shadows({target:last},10);
   }
   wasInside=inside;
   sea.update(dt,state,camera);
   hudUpdate();
   return camera;
 }
 function hudUpdate(){
   const s=state,drive=steering(),g=mode==='gun';
   text('#kt',(s.speed*1.94384).toFixed(1));
   const bearing=(((shore?270:0)-radToDeg(s.heading))%360+360)%360;
   text('#course',String(Math.round(bearing)%360).padStart(3,'0')+'°');
   if(trial)$('#lakeChart').hidden=!drive;
   text('#degrees',String(Math.round(bearing)%360).padStart(3,'0')+'°');
   $('#band').style.transform='translateX('+(-bearing*4)+'px)';
   const ang=Math.round(s.rudder*35);
   text('#yawread',!ang?'正舵':(ang<0?'左 ':'右 ')+abs(ang)+'°');
   text('#distance',s.odometer<1000?Math.round(s.odometer)+' m':(s.odometer*.001).toFixed(2)+' km');
   text('#order',abs(s.telegraph)<.001?'停车':(s.telegraph>0?'前进 ':'倒车 ')+Math.round(s.telegraph>0?s.telegraph*100:-s.telegraph*300)+'%');
   const t=$('.power div').style;t.left=(25+Math.min(0,s.telegraph*75))+'%';t.width=abs(s.telegraph)*75+'%';
   const a=(mode==='walk'||mode==='helm')&&!deck.moving?candidate():null;
   const seated=g&&post.seated;
   $('#cockpit').hidden=!seated;view.classList.toggle('gunner',seated);
   $('#travel').hidden=g;
   $('#interact').hidden=g?!['inside','gate','boarding'].includes(post.phase):!a;
   if(g){
     text('#interact span',post.prompt());
     press('mode',seated?post.third?'chase':'helm':'');
   }else if(a)text('#interact span',a.rescue||a.gun?a.title:deck.label(a));
   for(const key of ['helm','chase']){
     const el=$('[data-mode='+key+']');
     el.disabled=g&&!seated;
     el.title=g?(key==='helm'?'炮手视角 (1)':'炮外视角 (3)'):(key==='helm'?'驾驶座 (1)':'舰外跟随 (3)');
   }
   text('#walkText',g?'离开':'步行');
   const driver=mode==='helm'||mode==='chase';
   $('#dial').hidden=mode!=='helm';
   $('#horn').hidden=!driver;$('#compass').hidden=!driver;
   $('#dial').setAttribute('aria-pressed',String(glance));
   const flight=seated&&trails.current(post.gun.id);
   $('#telemetry').hidden=!seated;
   if(seated){
     const r=post.gun;
     const {range}=shotProfile(r.main,-radToDeg(r.bars[0].pitch.rotation.z));
     text('#seaRange',distanceLabel(range));
     $('#inFlight').hidden=!flight;
     if(flight){
       text('#shellTravel',flight.left>0?distanceLabel(flight.travel)+' · '+flight.left.toFixed(1)+' s':'着水 · '+distanceLabel(flight.range));
       text('#watch',flight.watching?'回炮位 F':'跟弹 F');
       $('#watch').setAttribute('aria-pressed',String(flight.watching));
     }
   }
   $('#reticle').hidden=g?!seated||flight?.watching:mode!=='walk'||!!p.seat||rescue.seated;
   text('#where',g?(seated?post.gun.title:post.gun.title+' · '+post.prompt()):rescue.seated?'小艇':mode==='chase'?(trial?'洪泽湖 · 舰外跟航':'舰外跟航'):mode==='helm'?(trial?'洪泽湖 · 驾驶座':'驾驶座'):p.seat?.title??deck.room());
   const back=deck.backingDown;
   const climbing=back?'S  继续下梯　 W  返回':'W  继续攀爬　 S  退回';
   text('#legend',drive?'W S  调速　 A D  转舵　 C  切换视角　 2  步行':p.seat||rescue.seated?'拖动环视　 E  起身':deck.jumping?'跳下中':deck.moving?climbing:a?.down?'W  朝梯口前进　 E  下梯':'WASD 移动　 面向梯子前进攀爬　 E 互动');
   const onFoot=mode==='walk'&&!deck.moving&&!p.seat&&!rescue.seated;
   $('#conning').hidden=!drive&&!onFoot;
   $('#brake').hidden=!drive;
   $('#jumpDown').hidden=!onFoot;
   $('#act').hidden=seated;
   $('#touch').hidden=!!p.seat&&!drive||g||rescue.seated;
   text('[data-key=KeyW]',drive?'加速':back?'返回':deck.moving?'攀爬':'前进');text('[data-key=KeyS]',drive?'减速':back?'下梯':deck.moving?'退回':'后退');
   text('[data-key=KeyA]',drive?'左舵':'左');text('[data-key=KeyD]',drive?'右舵':'右');
   const href=rig.sound?'#i-audio':'#i-mute';
   const use=$('#shipSound use');
   if(use.getAttribute('href')!==href)use.setAttribute('href',href);
 }
 function hit(e){
   if(mode==='gun'&&!post.seated){if(['inside','gate','boarding'].includes(post.phase))operate();return}
   if(mode!=='walk'||p.seat||deck.moving||rescue.seated)return;
   const r=view.getBoundingClientRect();
   ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},camera);
   ray.far=8;
   const hits=ray.intersectObject(model,true);
   const near=deck.options();
   for(const h of hits){
     if(rescue.hit(h.object))return;
     if(h.distance>3.5)break;
     let q=h.object;
     while(q&&q!==model){
       if(/^Rig_(M\d+|A\d+)$/.test(q.name)){
         const m=post.option();
         if(m?.gun.base===q){operate(m);return}
       }
       const item=deck.byName.get(q.name);
       if(item&&near.includes(item)){operate(item);return}
       if(q===helm&&near.includes(deck.chairs[0])){operate(deck.chairs[0]);return}
       q=q.parent;
     }
     if(h.distance>.12)break;
   }
   if(near[0]?.ladder&&Math.abs((e.clientX-r.left)/r.width-.5)<.25)operate(near[0]);
 }
 function brake(){if(steering()){state.telegraph=0;sound.cue('sit')}}
 const cardinal=['北','东北','东','东南','南','西南','西','西北'];
 for(let i=-60;i<=420;i+=5){
   const a=document.createElement('span');
   a.style.left=i*4+'px';a.textContent=i%15?'':i%45?String((i+360)%360):cardinal[((i+360)%360)/45];
   $('#band').appendChild(a);
 }
 function toggleDial(){if(mode==='helm')glance=!glance}
 function horn(){if(!rig.sound)$('#sound').click();ambient.horn()}
 function watch(){if(mode==='gun'&&post.seated)trails.follow(post.gun.id)}
 $('#watch').onclick=watch;
 $('#dial').onclick=toggleDial;$('#horn').onclick=horn;
 function drop(){
   if(mode!=='walk'||p.seat||rescue.seated||deck.moving)return;
   if(!deck.jumpDown())hint('请面向低处的落脚点，较高处请走梯子');
 }
 $('#jumpDown').onclick=drop;
 $('#brake').onclick=brake;
 $('#interact').onclick=()=>operate();
 $('#travel').onchange=e=>{const id=e.target.value;e.target.selectedIndex=0;e.target.blur();jump(id)};
 $('#shipSound').onclick=()=>$('#sound').click();
 $('#embark').onclick=()=>setMode('walk');
 all('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 $('#leavePost').onclick=()=>setMode('walk');
 all('#touch button').forEach(b=>{
   const key=b.dataset.key;
   b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(key);b.classList.add('down')};
   b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{keys.delete(key);b.classList.remove('down')};
   b.oncontextmenu=e=>e.preventDefault();
 });
 document.addEventListener('keydown',e=>{
   if(!active()||stopKey(e)||e.target.matches('select')&&e.code!=='Escape')return;
   const k=e.code.replace('Numpad','Digit');
   if(mode==='walk'&&k==='Space'&&!p.seat&&!rescue.seated){
     e.preventDefault();if(!e.repeat)drop();return;
   }
   if(mode==='gun'&&k==='Space'){e.preventDefault();return}
   if(mode==='gun'&&post.seated&&['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(k))return;
   if(k.startsWith('Arrow')){
     keys.add(k);e.preventDefault();return;
   }
   if(['KeyW','KeyS','KeyA','KeyD','ShiftLeft'].includes(k)){
     keys.add(k);e.preventDefault();return;
   }
   if(k==='Escape'&&mode==='gun'){
     e.preventDefault();e.stopPropagation();
     if(!e.repeat)setMode('walk');
     return;
   }
   if(e.repeat)return;
   const dest={Digit1:'helm',Digit2:'walk',Digit3:'chase',Escape:'studio'}[k];
   if(dest)setMode(dest);
   if(k==='KeyF')watch();
   if(k==='KeyI')toggleDial();
   if(k==='KeyH')horn();
   if(k==='KeyM')$('#sound').click();
   if(k==='KeyX')brake();
   if(k==='KeyE')operate();
   if(k==='KeyR')reset();
   if(k==='KeyC')setMode((mode==='chase'||mode==='gun'&&post.third)?'helm':'chase');
 },true);
 document.addEventListener('keyup',e=>keys.delete(e.code));
 window.addEventListener('blur',forget);
 document.addEventListener('visibilitychange',()=>{forget();start=0;if(document.hidden)ambient.update(false,state,false)});
 $('#info').addEventListener('click',forget);
 view.addEventListener('pointerdown',e=>{
   if(!active()||!e.isPrimary)return;
   if(mode==='gun'&&post.seated&&e.pointerType==='mouse'&&e.button===0){
     e.preventDefault();view.focus({preventScroll:true});view.setPointerCapture(e.pointerId);
     firingPointer=e.pointerId;rig.start('fire');return;
   }
   if(e.button!==0&&!(mode==='gun'&&post.seated&&e.button===2))return;
   drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:0};view.setPointerCapture(e.pointerId);
 });
 view.addEventListener('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   drag.x=e.clientX;drag.y=e.clientY;drag.moved+=hypot(dx,dy);
   if(mode==='chase'){pan+=dx*.006;tilt=clamp(tilt+dy*.006,.039,1.53)}
   else if(mode==='gun'){rig.nudge(dx*.004,-dy*.003)}
   else if(!deck.moving){p.yaw-=dx*.005;p.pitch=clamp(p.pitch-dy*.005,-1.48,1.44)}
 });
 function endShot(e){
   if(e.pointerId===firingPointer){rig.end('fire');firingPointer=null}
 }
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(evt,endShot);
 view.addEventListener('contextmenu',e=>{if(mode==='gun')e.preventDefault()});
 view.addEventListener('pointerup',e=>{
   if(drag?.id===e.pointerId){if(drag.moved<5)hit(e);drag=null}
 });
 view.addEventListener('pointercancel',()=>drag=null);
 view.addEventListener('wheel',e=>{
   if(!active())return;
   if(mode==='chase')dist=clamp(dist*Math.exp(e.deltaY*.00093),69,262);
   else if(mode==='helm')lens=clamp(lens+e.deltaY*.00077,.68,1.36);
   else if(mode==='gun')pitchZoom=clamp(pitchZoom*Math.exp(-e.deltaY*.0012),.9,2.73);
   e.preventDefault();
 },{passive:false});
 return {frame,state,shot,active,reset,flight:()=>trails.current(post.gun?.id),deck,jump,setMode,camera,post,rescue,hasSeat,get mode(){return mode}};
}
