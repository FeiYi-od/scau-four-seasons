// SPDX-License-Identifier: MIT
// Bicycle reference is the ground point directly below the R68 eye.
// One simulation in metres for keys, touch pedals, steering drag and the live map.
let cycle=null,rideFrame=0,rideTick=0,ridePointer=null,coastUntil=0;
const rideStops=[['扬子江路 · 教二西侧',7,rideStarts[0]],['启林北 · 稻香园',21,rideStarts[1]],...roadSpawns];
// Append landmarks so the visit table keeps stable road indices.
const firstLandmark=rideStops.length;
for(const place of customize.landmarks)rideStops.push([place.name,place.station,place.position]);
function initialRide(){
 const find=id=>customize.landmarks.findIndex(p=>p.id===id);
 const hash=find(location.hash.slice(1));
 return firstLandmark+(hash<0?find(customize.start):hash);
}
let bikePaint;
const pedals=new Map();
const routeImage=new Image();routeImage.src='data:image/webp;base64,'+$('guideMap').textContent.trim();
const pad=$('rmap'),pen=pad.getContext('2d');
function mapAt(c){
 if(!routeImage.naturalWidth)return;
 pen.save();pen.fillStyle='#293d36';pen.fillRect(0,0,300,300);
 pen.translate(150,150);pen.rotate(-c.yaw*rad);
 pen.scale(1.54,1.54);pen.translate(-c.x,c.y);
 pen.drawImage(routeImage,-1728,-1248);
 if(c.trail.length>1){
  pen.beginPath();pen.strokeStyle='#78eaff';pen.lineWidth=2.75;pen.lineJoin='round';
  for(let [x,y] of c.trail)pen.lineTo(x,-y);pen.lineTo(c.x,-c.y);pen.stroke();
 }
 pen.restore();
 pen.save();pen.translate(150,150);pen.lineWidth=4;pen.lineJoin='round';pen.strokeStyle='#fff';
 pen.fillStyle='#0087df';pen.beginPath();pen.moveTo(0,-19);pen.lineTo(14,16);pen.lineTo(0,9);pen.lineTo(-14,16);pen.closePath();pen.fill();pen.stroke();
 pen.rotate(-c.yaw*rad);pen.translate(0,-122);pen.rotate(c.yaw*rad);pen.fillStyle='#fff';pen.font='bold 25px system-ui';pen.textAlign='center';pen.textBaseline='middle';pen.strokeStyle='#1e3b36';pen.strokeText('N',0,0);pen.fillText('N',0,0);pen.restore();
}
routeImage.onload=()=>{if(cycle)mapAt(cycle)};
function rideHUD(){
 const c=cycle;if(!c)return;
 const t=performance.now();if(t-c.repaint<70&&Math.abs(c.speed)>.02)return;c.repaint=t;
 $('rate').textContent=Math.round(3.6*Math.abs(c.speed));$('rateUnit').textContent=c.speed<-.08?'倒车':'km/h';
 $('mileage').textContent=c.total<999.5?Math.round(c.total)+' m':(c.total*.001).toFixed(2)+' km';
 $('compass').textContent=['北','东北','东','东南','南','西南','西','西北'][((Math.round(c.yaw/45)%8)+8)%8];
 $('rideCaption').textContent=c.label;
 $('ridePanel').classList.toggle('blocked',!!c.block);
 mapAt(c)
}
function haltRide(){
 cancelAnimationFrame(rideFrame);rideFrame=0;rideTick=0;ridePointer=null;coastUntil=0;
 pedals.clear();for(const b of $$('#drivePads button'))b.classList.remove('active');
 if(cycle){cycle.look=0;cycle.speed=0;cycle.drag=0;cycle.steer=0;cycle.lean=0;cycle.block=false;cycle.spin=0;cycle.repaint=-100;setBikeView(cycle,1);rideHUD()}
}
function leaveRide(){
 if(!cycle)return;
 haltRide();cycle=null;document.body.classList.remove('riding');$('ridePanel').hidden=true;
}
function bikespot(raw){
 let [x,y,yaw]=raw;const land=renderer.land;
 function check(x,y){return [-.54,0,.51].every(u=>rideClear(x+u*Math.sin(yaw*rad),y+u*Math.cos(yaw*rad),land))}
 if(check(x,y))return [x,y,yaw];
 for(let r=.5;r<22;r+=.5)for(let i=0;i<24;i++){
   let a=x+r*Math.sin(i*Math.PI/12),b=y+r*Math.cos(i*Math.PI/12);
   if(check(a,b))return [a,b,yaw];
 }
 return null;
}
function mountRide(which,custom=null){
 if(!renderer||!mode)return;
 const [label,st,raw]=custom||rideStops[which],spot=bikespot(raw);
 if(!spot){toast('这里暂时无法起步，请换一个骑行点');return}
 releaseMotion();leaveRide();stopAuto();cancel();panelSun(false);
 rig=3;visit=visits.find(v=>v[0]===which)||null;station=st;inStudy=false;
 const place=customize.landmarks[which-firstLandmark];
 if(place&&!custom){season=place.season;minutes=place.minutes;$('hour').value=minutes}
 const [x,y,yaw]=spot;
 cycle={x,y,yaw,spot,which,label,st,trail:[[x,y]],lean:0,steer:0,speed:0,total:0,drag:0,spin:0,look:0,tilt:place?.tilt??0,wide:!!place,block:false,phase:0,repaint:-100};
 showRig();caption();$('ridePanel').hidden=false;
 document.body.classList.remove('clear');document.body.classList.add('riding');
 setBikeView(cycle,1);rideHUD();request();
}
function rideHere(){
 if(rig===3){openRides();return}
 const eye=eyeAt(),land=renderer.land;
 if((rig===1||rig===2)&&rideClear(eye[0],eye[1],land)&&eye[2]-rideSurface(eye[0],eye[1],land)<15){
   mountRide(-1,[visit?.[1]||address(station),station,[eye[0],eye[1],view[4]]]);return
 }
 if(visit?.parking){mountRide(visit[0],[visit[1],station,visit.parking]);return}
 if(visit&&visit[0]>=0){mountRide(visit[0]);return}
 const place=customize.landmarks.findIndex(p=>p.station===station);
 if(place>=0){mountRide(firstLandmark+place);return}
 let alt=rideStops.findIndex((a,i)=>i>=2&&a[1]==station);
 if(station==8)mountRide(0);
 else if(alt>=0)mountRide(alt);
 else mountRide(-1,[visit?.[1]||address(station),station,land.spots[station]])
}
function resetRide(){
 if(cycle)mountRide(cycle.which,[cycle.label,cycle.st,cycle.spot]);
}
function setBikeView(c,dt){
 let a=c.yaw*rad,ux=Math.sin(a),uy=Math.cos(a);
 const floor=u=>rideSurface(c.x+ux*u,c.y+uy*u,renderer.land);
 const front=floor(.51072),rear=floor(-.52934),base=rear+(front-rear)*.52934/1.04006;
 const pitch=clamp(Math.atan2(front-rear,1.04),-.25,.25);
 const damp=1-Math.exp(-14*dt);
 c.pitch=(c.pitch??pitch)+damp*(pitch-(c.pitch??pitch));
 c.lift=(c.lift??base)+damp*(base-(c.lift??base));
 // Riding frame follows both wheel contacts. Eye and upper body are damped separately.
 const slope=pitch*.60+c.pitch*.40;
 const F=[ux*Math.cos(slope),uy*Math.cos(slope),Math.sin(slope)],R=[uy,-ux,0],Z=cross(R,F);
 const right=R.map((r,i)=>r*Math.cos(c.lean)-Z[i]*Math.sin(c.lean)),up=cross(right,F);
 const origin=up.map((v,i)=>[c.x,c.y,base][i]+v*1.52763);
 c.front=front;c.rear=rear;
 c.basis={bikeRight:right,bikeFront:F,bikeUp:up,bikeOrigin:origin,bikeAngles:[c.steer,c.phase]};
 const slim=clamp((.91-innerWidth/innerHeight)*2.24,0,1);
 const eye=origin.map((v,i)=>v-(.154+.089*slim)*F[i]-.066*(1.-slim)*up[i]);
 eye[2]+=(c.lift-base)*.8;
 // At the gate start high enough to read the inscription. Lower the gaze
 // gradually over the first few metres, retaining the user's look offset.
 const progress=clamp(c.total/10,0,1);
 const intro=c.wide?Math.max(0,-customize.landmarks[c.which-firstLandmark].tilt-6):0;
 const tilt=clamp(19.85-11.5*slim+(c.wide?6*slim:0)+c.tilt-c.pitch*35+
   intro*progress*progress*(3-2*progress),-35,68);
 const yaw=c.yaw+c.look;
 view=[...direction(yaw,tilt).map((v,i)=>eye[i]+v*18),18,yaw,tilt];
}
function integrateRide(c,dt){
 const on=k=>keys.has(k)||Array.from(pedals.values()).includes(k);
 const brake=on(' ')||on('brake'),back=on('s')||on('arrowdown'),power=on('w')||on('arrowup')||stride||performance.now()<coastUntil;
 const axis=Number(on('d')||on('arrowright'))-Number(on('a')||on('arrowleft'));
 const maxTurn=.575/(1+Math.abs(c.speed)*.195);
 const target=clamp(axis+c.drag,-1,1)*maxTurn;
 c.steer+=(target-c.steer)*(1-Math.exp(-9.5*dt));
 const v0=c.speed;
 if(brake)c.speed=Math.sign(v0)*Math.max(0,Math.abs(v0)-5.5*dt);
 else if(back)c.speed=Math.max(-1.6,v0-(v0>0?3.65:1.56)*dt);
 else if(power)c.speed=Math.min(6.65,v0+dt*(v0<0?3.7:2.19-.032*v0*v0));
 else c.speed=Math.sign(v0)*Math.max(0,Math.abs(v0)-dt*(.59+.20*Math.abs(v0)));
 if(Math.abs(c.speed)<.008&&!power&&!back)c.speed=0;
 const strideM=(c.speed+v0)*.5*dt,curve=Math.tan(c.steer)/1.04;
 let spin=curve*strideM/rad;
 if(Math.abs(v0)<.12&&!power&&!back)spin+=clamp(axis+c.drag,-1,1)*50*dt;
 spin+=c.spin*dt;c.spin*=Math.exp(-14*dt);
 c.yaw+=spin;
 let roll=clamp(Math.atan(c.speed*c.speed*curve/9.81)*.46,-.146,.146);
 c.lean+=(roll-c.lean)*(1-Math.exp(-6.6*dt));
 const sn=Math.sin(c.yaw*rad),cs=Math.cos(c.yaw*rad);
 let x=c.x+sn*strideM,y=c.y+cs*strideM;
 const ahead=strideM<0?-.55:.55,land=renderer.land;
 if(Math.abs(strideM)>.000001){
  if(rideClear(x,y,land)&&rideClear(x+sn*ahead,y+cs*ahead,land)){
   c.x=x;c.y=y;c.block=false;c.total+=Math.abs(strideM);
   c.phase=(c.phase+strideM/.19)%(2*Math.PI);
   let last=c.trail[c.trail.length-1];
   if(Math.hypot(x-last[0],y-last[1])>1.4){c.trail.push([x,y]);if(c.trail.length>360)c.trail.shift()}
  }else{c.block=true;c.speed=0;coastUntil=0}
 }else if(!power&&!back)c.block=false;
 if(Math.abs(c.spin)<.03)c.spin=0;
 setBikeView(c,dt)
}
function startMotor(){
 if(!cycle||rideFrame)return;
 rideTick=performance.now();rideFrame=requestAnimationFrame(rideStep)
}
function rideStep(t){
 rideFrame=0;if(!cycle||dialog.open||document.hidden||!mode){haltRide();return}
 const dt=clamp((t-rideTick)/1000,.001,.108);rideTick=t;
 const n=Math.ceil(dt*120);
 for(let k=0;k<n;k++)integrateRide(cycle,dt/n);
 rideHUD();
 const c=cycle;
 if(Math.abs(c.speed)>.003||Math.abs(c.steer)>.0003||Math.abs(c.lean)>.0003||c.spin||stride||keys.size||pedals.size||Math.abs(c.pitch-clamp(Math.atan2(c.front-c.rear,1.04),-.25,.25))>.001||performance.now()<coastUntil){
   request(true);rideFrame=requestAnimationFrame(rideStep)
 }else{request();rideTick=0}
}
function rideDown(e){
 if(ridePointer)return;
 panelSun(false);canv.setPointerCapture(e.pointerId);
 const p=ridePointer={x:e.clientX,y:e.clientY,id:e.pointerId,at:performance.now(),look:cycle.look,tilt:cycle.tilt,inspect:e.button==2||e.shiftKey,used:false};
 clearTimeout(hold);
 if(!p.inspect)hold=setTimeout(()=>{if(ridePointer===p&&!p.used){stride=true;p.used=true;startMotor()}},245)
}
function rideMove(e){
 const p=ridePointer;if(!p||p.id!=e.pointerId)return;
 const dx=e.clientX-p.x,dy=e.clientY-p.y;
 if(!p.used&&Math.hypot(dx,dy)<4)return;
 p.used=true;clearTimeout(hold);
 if(p.inspect){cycle.look=clamp(p.look+dx*.3,-118,118);cycle.tilt=clamp(p.tilt+dy*.18,-48,45)}
 else{cycle.drag=clamp(dx/(coarse?62:116),-1,1);cycle.tilt=clamp(p.tilt+dy*.11,-30,34)}
 startMotor();request(true)
}
function rideUp(e){
 const p=ridePointer;if(!p||p.id!=e.pointerId)return;
 clearTimeout(hold);stride=false;
 if(!p.used&&!p.inspect&&e.type=='pointerup'&&performance.now()-p.at<300)document.body.classList.toggle('clear');
 if(p.inspect){cycle.look=0;cycle.tilt=p.tilt}
 cycle.drag=0;ridePointer=null;startMotor()
}
function scrollBike(x,y){
 if(x){cycle.spin=clamp(cycle.spin+x*1.92,-280,280)}
 if(y<0){cycle.speed=Math.min(6.65,cycle.speed+Math.min(1.6,-y*.008));coastUntil=performance.now()+130}
 if(y>0){coastUntil=0;cycle.speed=Math.max(0,cycle.speed-y*.013)}
 startMotor()
}
let bellCtx;
function ring(){
 try{
  const ac=bellCtx??=new AudioContext();if(ac.state=='suspended')ac.resume();
  for(const [delay,f,h] of [[0,1245,.071],[.105,1248,.052],[0,2510,.021],[.105,3035,.014]]){
   const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+delay;
   o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(h,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+.88);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.90)
  }
 }catch{toast('当前浏览器无法播放铃声')}
}
for(const b of $$('#drivePads button[data-key]')){
 b.oncontextmenu=e=>e.preventDefault();
 b.onpointerdown=e=>{if(!cycle)return;e.preventDefault();b.setPointerCapture(e.pointerId);pedals.set(e.pointerId,b.dataset.key);b.classList.add('active');startMotor()};
 b.onpointercancel=b.onpointerup=b.onlostpointercapture=e=>{pedals.delete(e.pointerId);b.classList.remove('active');startMotor()};
 b.onclick=e=>{if(!e.detail&&cycle){pedals.set(-1,b.dataset.key);startMotor();setTimeout(()=>pedals.delete(-1),350)}}
}
if(coarse||innerWidth<900)$('haltNote').textContent='前方受阻　转向或按住倒车';
$('ring').onclick=ring;$('restart').onclick=resetRide;
function openRides(){
 stopAuto();releaseMotion();panelSun(false);$('info').hidden=true;$('catalog').hidden=true;$('rides').hidden=false;
 $('paneltitle').textContent='小蓝车站';dialog.showModal();dialog.scrollTop=0;
 $$('#rides [data-ride]').forEach(b=>a11y(b,cycle?.which===Number(b.dataset.ride)))
}
$('rideName').onclick=$('atlas').onclick=openRides;
function rideSection(title){
 const h=document.createElement('h3');h.textContent=title;$('rides').append(h);
}
function paintBike(paint){
 bikePaint=paint.color.slice(1).match(/../g).map(hex=>parseInt(hex,16)/255);
 $$('#paints button').forEach(b=>a11y(b,b.dataset.color===paint.color));
 if(cycle)request();
}
rideSection('给小蓝换个颜色');
const paints=document.createElement('div');paints.id='paints';$('rides').append(paints);
for(const paint of customize.paints){
 const b=document.createElement('button');
 b.textContent=paint.name;b.dataset.color=paint.color;b.style.setProperty('--coat',paint.color);
 b.onclick=()=>{paintBike(paint);dialog.close()};paints.append(b);
}
paintBike(customize.paints[0]);
function rideButton(i,number){
 const b=document.createElement('button'),s=document.createElement('span'),arrow=document.createElement('i');
 s.textContent=fmt(number);arrow.innerHTML=icon('next');
 b.append(s,document.createTextNode(rideStops[i][0]),arrow);b.dataset.ride=i;
 b.onclick=()=>{dialog.close();mountRide(i)};$('rides').append(b);
}
rideSection('从地标出发');
customize.landmarks.forEach((p,i)=>rideButton(firstLandmark+i,i+1));
rideSection('校园各处');
for(let i=0;i<firstLandmark;i++)rideButton(i,i+1);
