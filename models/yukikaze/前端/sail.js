// SPDX-License-Identifier: MIT
import * as T from 'three';
import {makeDeck} from './walk.js';
import {createVoyage} from './voyage.js';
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
export function sailing({scene,model,rig,rigs,view,controls,renderer,shadows,redraw,press,lake,wet,cancel}){
 const get=n=>model.getObjectByName(n);
 const state=zero(),sound=shipSounds(),deck=makeDeck(model,sound.cue),p=deck.p;
 const ambient=shipAmbience(),sea=createVoyage(scene),trails=makeTrails(scene,ambient.impact),camera=new T.PerspectiveCamera(74,1,.032,6800);
 const hud=$('#aboard'),keys=new Set(),ray=new T.Raycaster();
 const helm=get('Helm_Wheel'),needle=get('Helm_Indicator'),rudder=get('Shell_Rudder'),port=get('Shell_Screw_Port'),star=get('Shell_Screw_Starboard');
 for(const n of [helm,needle,rudder,port,star])n.matrixAutoUpdate=true;
 const cabin=new T.PointLight(0xffe3b5,0,5,1.25);
 scene.add(cabin);
 const glass=[];model.traverse(o=>{
  const m=o.material;if(m?.name==='Yuki_Br_glass'&&!glass.includes(m)){m.depthWrite=false;glass.push(m)}
 });
 let mode='studio',start=0,drag=null,pan=.264,tilt=.24,dist=99,noticeTimer=0,shake=0,last=0,wasInside=false,pitchZoom=1;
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
 const steering=()=>mode==='helm'||mode==='chase'||mode==='gun';
 function hint(s){
   if(!s)return;clearTimeout(noticeTimer);text('#hint',s);$('#hint').hidden=false;
   noticeTimer=setTimeout(()=>$('#hint').hidden=true,2000);
 }
 const forget=()=>{keys.clear();drag=null;all('#touch button').forEach(b=>b.classList.remove('down'));rig.stop()};
 function engineParts(){
   const {shaft,rudder:r}=state;
   port.rotation.x=shaft;star.rotation.x=-shaft;
   rudder.rotation.y=r*.61;helm.rotation.x=-r*4.88;needle.rotation.x=-r*1.21;
 }
 function reset(){
  Object.assign(state,zero());
  engineParts();forget();
  deck.locate(-19.46,1.76,true);
  for(const d of deck.doors){
    d.goal=d.t=0;if(d.slide)d.node.position.x=d.x+.51;else d.node.rotation.y=0;
  }
  pan=.264;tilt=.24;dist=99;trails.tick(0,state,true);
  if(active())setMode('walk');else rig.reset();
 }
 function setMode(next){
   if(!$('#progress').hidden)return;
   const old=mode;
   if(next==='studio'&&old==='studio')return;
   const saved=steering()&&['chase','helm','gun'].includes(next)?[...keys]:[];
   forget();for(const k of saved)keys.add(k);cancel();mode=next;
   glance=false;lens=1;lag=0;headingLag=0;kick=0;
   scene.userData.voyage=active()?state:null;
   scene.userData.indoor=next==='helm';
   const on=active(),gun=mode==='gun',seat=mode==='helm';
   if(on&&!deck.moving&&mode==='walk'&&p.seat)deck.rise();
   if(on&&seat){if(!p.seat?.helm)deck.sit(deck.chairs[0]);p.yaw=0;p.pitch=-.241}
   hud.dataset.mode=mode;

   if(mode==='chase'&&old==='studio'){pan=.264;tilt=.24;dist=99}
   if(mode==='gun'){pitchZoom=1}
   if(on&&old==='studio'){
    lake.show(false);sea.show(true);start=0;
    rig.show('full');cancel();
   }
   controls.enabled=!on;
   document.body.classList.toggle('sailing',on);
   $('#views').hidden=on;$('#modes').hidden=hud.hidden=!on;
   $('#cockpit').hidden=on&&!gun;
   $('#touch').hidden=gun;
   hud.classList.toggle('gunnery',gun);
   press('mode',mode);
   for(const m of glass)m.opacity=on?.081:.32;
   if(!on){
     ambient.update(false,state,false);
     cloth.array.set(rest);cloth.needsUpdate=true;flag.geometry.computeVertexNormals();
     view.blur();sea.show(false);lake.show(wet());sound.update(false,0);cabin.intensity=0;
     trails.tick(0,state,true);rig.show('full');
   }else{
     shadows({target:vec(0,8,0)},mode==='chase'?73:mode==='gun'?69:12);
     if(!gun)hudUpdate();
     if(mode==="walk")last=0;
   }
   $('#hint').hidden=true;if(on)view.focus({preventScroll:true});redraw();
 }
 function jump(id){
   const spots={
    start:[-19.46,1.76,true],wheel:[-22.883,1.07,true,-1.1,-.41],
    left:[-23.37,1.41,true,.71,-.43],right:[-23.37,-1.41,true,-.71,-.43],
    base:[-19.1,4.02,false,-1.57,-.34],map:[-21.48,.65,false,.12,-.31],
    fore:[-36.65,2.94,false,PI+.77,-.08],
    motors:[-8.41,0,false,.16,-.22],power:[10.52,0,false,.17,-.24],
    supply:[22.6,0,false,.14,-.25],duty:[32.075,-.57,false,.31,-.2],
    stern:[44.54,1.51,false,-.37,-.11]
   };
   if(!spots[id])return;
   deck.locate(...spots[id]);setMode('walk');
 }
 const mounts=rigs.map(r=>({gun:r,point:r.base.getWorldPosition(vec()),title:'操作 · '+r.title}));
 function nearestGun(){
   if(p.up||p.seat||!deck.room().endsWith('甲板'))return null;
   const candidates=mounts.filter(a=>{
    const dx=a.point.x-p.x,dz=a.point.z-p.z;
    return Math.abs(a.point.y-deck.eye().y)<2.4&&hypot(dx,dz)<(a.gun.main?4.8:2.35)&&
      (-dx*cos(p.yaw)+dz*sin(p.yaw))>hypot(dx,dz)*.38;
   });
   return candidates.sort((a,b)=>a.point.distanceTo(deck.eye())-b.point.distanceTo(deck.eye()))[0];
 }
 function operate(item){
   if(!active()||!['walk','helm'].includes(mode)||deck.moving)return;
   if(p.seat){deck.rise();setMode('walk');return}
   if(!item)item=deck.options()[0]||nearestGun();
   if(item?.gun){rig.pick(item.gun,false);setMode('gun');return}
   if(!item){hint('请靠近舱门、梯口、座椅或炮座');return}
   if(item.helm){setMode('helm');return}
   const message=deck.action(item);if(message)hint(message);
 }
 function prop(dt){
   const s=state;
   const input=key=>Number(keys.has('Key'+key)||keys.has({A:'ArrowLeft',D:'ArrowRight',W:'ArrowUp',S:'ArrowDown'}[key]));
   let ahead=input('W')-input('S'),right=input('D')-input('A');
   if(steering())s.telegraph=clamp(s.telegraph+dt*.55*ahead,-1/3,1);
   else{
     const m=dt*(keys.has('ShiftLeft')?3.28:1.73)/Math.max(1,hypot(ahead,right));
     deck.move(m*(-cos(p.yaw)*ahead-sin(p.yaw)*right),m*(sin(p.yaw)*ahead-cos(p.yaw)*right),dt);
     right=0;
   }
   s.rudder=damp(s.rudder,right,right===0?2.06:1.48,dt);
   const target=17.8*s.telegraph;
   const force=clamp((target-s.speed)*(s.telegraph===0?.41:.22),-1.54,1.18);
   s.speed+=dt*(force-.00035*s.speed*abs(s.speed)*s.rudder*s.rudder);
   if(abs(s.speed)<.018&&s.telegraph===0)s.speed=0;
   s.turn=damp(s.turn,-s.rudder*s.speed*.00585,.73,dt);
   const a=s.heading+s.turn*dt*.5;
   s.heading+=s.turn*dt;s.odometer+=abs(s.speed)*dt;
   drift=damp(drift,s.turn*7.3,1.1,dt);
   s.x-=dt*(s.speed*cos(a)+drift*sin(a));s.z+=dt*(s.speed*sin(a)-drift*cos(a));
   s.shaft=(s.shaft+dt*(s.speed*.73+s.telegraph*6.1))%(2*PI);
   s.time+=dt;
   const wave=s.time,underway=abs(s.speed)/17.8,scale=reduced.matches?0:1;
   s.bank=damp(s.bank,-s.speed*s.turn*.027,1.12,dt);
   s.roll=scale*(s.bank+(.014+.006*underway)*sin(.91*wave)+.0068*sin(1.32*wave+1.16));
   s.trim=scale*(.0037*sin(1.04*wave)+.0019*sin(1.65*wave+.6)+underway*.0026);
   s.heave=scale*(.092*cos(1.19*wave)+.048*sin(1.65*wave));
   lag=damp(lag,underway,1.26,dt);
   headingLag=damp(headingLag,s.turn*1.38,.98,dt);
   engineParts();animateFlag(s);
 }
 function shot(tip,main,selected){
   trails.fire(tip,main,state,selected);
   if(!selected||reduced.matches)return;
   shake=Math.min(.032,shake+(main?.024:.004));
   kick=Math.min(1.38,kick+(main?1:.097));
 }
 function frame(now){
   const dt=start?Math.min(.1,Math.max(0,(now-start)*.001)):0;
   start=now;
   const enclosed=mode==='helm'||(mode==='walk'&&/室|间/.test(deck.room()));
   scene.userData.indoor=enclosed;
   ambient.update(true,state,enclosed);
   if(!document.hidden&&!$('#credits').open)prop(dt);
   const changed=deck.tick(dt);
   if(changed)renderer.shadowMap.needsUpdate=true;
   const w=view.clientWidth,h=view.clientHeight;
   const asp=w/h;
   camera.aspect=asp;
   let fov=asp<1?86:73;
   if(mode==='chase'){
     fov=clamp(49+(1.54-asp)*15,48,72)+lag*3;
     const arm=dist*Math.max(1,.71/asp)+lag*4;
     const bearing=pan+headingLag;
     camera.position.set(arm*cos(tilt)*cos(bearing),6+arm*sin(tilt),arm*cos(tilt)*sin(bearing));
     camera.position.z+=state.roll*camera.position.y*.72;
     camera.lookAt(-4,5.9+lag,0);
     camera.rotateZ(state.roll*.68);
   }else if(mode==='gun'){
     const r=rig.selected;
     model.updateMatrixWorld(true);
     const barrel=r.bars[0],pivot=r.yaw.getWorldPosition(vec());
     const f=vec(-1,0,0).transformDirection(barrel.tip.matrixWorld);
     const mid=vec();
     for(const b of r.bars)mid.add(b.pitch.getWorldPosition(vec()));
     mid.divideScalar(r.bars.length);
     const a=vec(f.x,0,f.z).normalize(),b=r.main?3.85:r.bars.length>1?(r.id==='A02'||r.id==='A03'?1.54:2.16):.98;
     camera.position.copy(mid).addScaledVector(a,-b);
     camera.position.y=pivot.y+(r.main?3.85:r.bars.length>1?2.35:1.86);
     camera.lookAt(mid.clone().addScaledVector(f,r.main?15:r.bars.length>1?5.7:3.83));
     fov=(asp<1?81:62)/pitchZoom;
   }else{
     camera.position.copy(deck.eye());
     if(mode==='helm'){
       fov=glance?49:clamp((asp<1?85:77)*lens,56,94);
       camera.position.y+=.015*sin(state.time*1.2)-.01*state.bank;
       camera.position.z+=clamp(state.bank*1.19,-.054,.054);
     }
     const facing=fromBow(glance?.143:p.yaw,glance?-.61:p.pitch);
     camera.lookAt(camera.position.clone().add(facing));
   }
   if(steering()&&(shake>.00001||kick>.0001)){
     const near=mode==='gun'?1:mode==='chase'?.29:.48;
     camera.rotateX((shake*sin(state.time*81)+kick*.027)*near);
     camera.rotateZ(shake*.52*cos(state.time*59)*near);
     camera.translateZ((mode==='chase'?1.11:mode==='gun'?.29:.015)*kick);
     fov+=kick*near*2.1;shake*=Math.exp(-dt*7.4);kick*=Math.exp(-dt*5.42);
   }
   camera.fov=fov;
   camera.updateProjectionMatrix();camera.updateMatrixWorld();
   const inside=['helm','walk'].includes(mode);
   cabin.position.copy(camera.position);
   cabin.position.y+=.05;cabin.intensity=inside?(p.up?1.32:2.06):0;
   if(inside&&(!wasInside||last===0||last.distanceToSquared(camera.position)>27)){
     last=camera.position.clone();shadows({target:last},10);
   }
   wasInside=inside;
   sea.update(dt,state,camera);trails.tick(dt,state);
   hudUpdate();
   return camera;
 }
 function hudUpdate(){
   const s=state,drive=steering(),g=mode==='gun';
   text('#kt',(s.speed*1.94384).toFixed(1));
   text('#course',String(((Math.round(-radToDeg(s.heading))%360)+360)%360).padStart(3,'0')+'°');
   const bearing=(-radToDeg(s.heading)%360+360)%360;
   text('#degrees',String(Math.round(bearing)%360).padStart(3,'0')+'°');
   $('#band').style.transform='translateX('+(-bearing*4)+'px)';
   const ang=Math.round(s.rudder*35);
   text('#yawread',!ang?'正舵':(ang<0?'左 ':'右 ')+abs(ang)+'°');
   text('#distance',s.odometer<1000?Math.round(s.odometer)+' m':(s.odometer*.001).toFixed(2)+' km');
   text('#order',abs(s.telegraph)<.001?'停车':(s.telegraph>0?'前进 ':'倒车 ')+Math.round(s.telegraph>0?s.telegraph*100:-s.telegraph*300)+'%');
   const t=$('.power div').style;t.left=(25+Math.min(0,s.telegraph*75))+'%';t.width=abs(s.telegraph)*75+'%';
   const a=(mode==='walk'||mode==='helm')&&!deck.moving?(p.seat||deck.options()[0]||nearestGun()):null;
   $('#interact').hidden=!a;
   if(a)text('#interact span',deck.label(a));
   const driver=mode==='helm'||mode==='chase';
   $('#dial').hidden=mode!=='helm';
   $('#horn').hidden=!driver;$('#compass').hidden=!driver;
   $('#dial').setAttribute('aria-pressed',String(glance));
   $('#reticle').hidden=mode!=='walk'&&!g||!!p.seat&&!g;
   text('#where',g?rig.selected.title:mode==='chase'?'舰外跟航':mode==='helm'?'驾驶座':p.seat?.title??deck.room());
   text('#legend',drive?'W S  调速　 A D  转舵　 C  切换视角　 4  炮位':p.seat?'拖动环视　 E  起身':'WASD  移动　 拖动环视　 E  互动　 1  掌舵');
   $('#brake').hidden=!drive;
   $('#touch').hidden=!!p.seat&&!drive||g;
   text('[data-key=KeyW]',drive?'加速':'前进');text('[data-key=KeyS]',drive?'减速':'后退');
   text('[data-key=KeyA]',drive?'左舵':'左');text('[data-key=KeyD]',drive?'右舵':'右');
   text('#shoot span',(rig.selected.main?'主炮开火':'防空连发'));
   $('#shoot').title=rig.selected.title+' · 空格开火';
   const href=rig.sound?'#i-audio':'#i-mute';
   const use=$('#shipSound use');
   if(use.getAttribute('href')!==href)use.setAttribute('href',href);
 }
 function hit(e){
   if(mode!=='walk'||p.seat||deck.moving)return;
   const r=view.getBoundingClientRect();
   ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},camera);
   ray.far=3.3;
   const hits=ray.intersectObject(model,true);
   const near=deck.options();
   for(const h of hits){
     let q=h.object;
     while(q&&q!==model){
       const gun=mounts.find(a=>a.gun.base===q);
       if(gun&&gun===nearestGun()){operate(gun);return}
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
 $('#dial').onclick=toggleDial;$('#horn').onclick=horn;
 $('#brake').onclick=brake;
 $('#interact').onclick=()=>operate();
 $('#travel').onchange=e=>{const id=e.target.value;e.target.selectedIndex=0;e.target.blur();jump(id)};
 $('#shipSound').onclick=()=>$('#sound').click();
 $('#embark').onclick=()=>setMode('walk');
 all('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 const fire=$('#shoot');
 fire.onpointerdown=e=>{if(e.button===0){e.preventDefault();fire.setPointerCapture(e.pointerId);rig.start('fire')}};
 fire.onpointerup=fire.onpointercancel=fire.onlostpointercapture=()=>rig.end('fire');
 fire.onclick=e=>{if(!e.detail){rig.start('fire');rig.end('fire')}};
 all('#touch button').forEach(b=>{
   const key=b.dataset.key;
   b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(key);b.classList.add('down')};
   b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{keys.delete(key);b.classList.remove('down')};
   b.oncontextmenu=e=>e.preventDefault();
 });
 document.addEventListener('keydown',e=>{
   if(!active()||stopKey(e)||e.target.matches('select')&&e.code!=='Escape')return;
   const k=e.code.replace('Numpad','Digit');
   if(mode!=='gun'&&k.startsWith('Arrow')){
     keys.add(k);e.preventDefault();return;
   }
   if(['KeyW','KeyS','KeyA','KeyD','ShiftLeft'].includes(k)){
     keys.add(k);e.preventDefault();return;
   }
   if(e.repeat)return;
   const dest={Digit1:'helm',Digit2:'walk',Digit3:'chase',Digit4:'gun',Escape:'studio'}[k];
   if(dest)setMode(dest);
   if(k==='KeyI')toggleDial();
   if(k==='KeyH')horn();
   if(k==='KeyM')$('#sound').click();
   if(k==='KeyX')brake();
   if(k==='KeyE')operate();
   if(k==='KeyR')reset();
   if(k==='KeyC')setMode(mode==='chase'?'helm':'chase');
 },true);
 document.addEventListener('keyup',e=>keys.delete(e.code));
 window.addEventListener('blur',forget);
 document.addEventListener('visibilitychange',()=>{forget();start=0;if(document.hidden)ambient.update(false,state,false)});
 $('#info').addEventListener('click',forget);
 view.addEventListener('pointerdown',e=>{
   if(!active()||e.button!==0||!e.isPrimary)return;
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
 return {frame,state,shot,active,reset,deck,jump,setMode,camera,get mode(){return mode}};
}
