// SPDX-License-Identifier: MIT
// Bicycle reference is the ground point directly below the R68 eye.
// One simulation in metres for keys, touch pedals, steering drag and the live map.
// The legacy half-metre mask marks sloped bridge segments as walls. Use the
// actual deck footprint and its rails for both wheel tests and foot traffic.
// The bitmap fallback is used by legacy survey tooling only.
if(typeof grade!=='undefined'&&grade.zijing&&grade.zijingPost){
 const {surface,clear}=rideTerrain;
 rideTerrain.surface=(x,y,land)=>{
   const z=grade.zijing(x,y);
   // The online rideSurface wrapper adds grade.rise after this sampler.
   return z==null?surface(x,y,land):z-grade.rise(x,y);
 };
 rideTerrain.clear=(x,y,land)=>!grade.zijingPost(x,y)&&
   (grade.zijing(x,y)!=null||clear(x,y,land));
}
let cycle=null,rideFrame=0,rideTick=0,ridePointer=null,coastUntil=0;
const rideStops=[['扬子江路 · 教二西侧',7,rideStarts[0]],['启林北 · 稻香园',21,rideStarts[1]],...roadSpawns];
// Append landmarks so the visit table keeps stable road indices.
const firstLandmark=rideStops.length;
for(const place of customize.landmarks)rideStops.push([place.name,place.station,place.position]);
// A shared moment is an ephemeral start after the curated landmarks. Its state
// is read from the current hash at mount time (the landing may have changed it
// via hashchange or a postcard click), never cached at script load. It never
// appears in the station list and carries no vehicle, visit or unlock state.
const sharedStop=firstLandmark+customize.landmarks.length;
function nearestLandmark(s){
 let near=0,best=Infinity;
 customize.landmarks.forEach((p,i)=>{const d=(p.position[0]-s.x)**2+(p.position[1]-s.y)**2;if(d<best){best=d;near=i}});
 return near;
}
function shareData(){return wushanNet.share?wushanNet.share():null}
function initialRide(){
 const share=shareData();
 if(share){
   const near=nearestLandmark(share),stop=['分享的位置',customize.landmarks[near].station,[share.x,share.y,share.yaw]];
   if(rideStops.length>sharedStop)rideStops[sharedStop]=stop;else rideStops.push(stop);
   return sharedStop;
 }
 const find=id=>customize.landmarks.findIndex(p=>p.id===id);
 const hash=find(wushanNet.startId());
 return firstLandmark+(hash<0?find(customize.start):hash);
}
let chosenBike='blue';
const pedals=new Map();
// The joystick, road and pedals each own their pointers. Losing one touch
// must never cancel the rider's other thumb or leave the motor running.
const stickPad=$('stick'),nub=$('nub');
const stick={id:null,x:0,y:0};
function releaseStick(){
 const id=stick.id;
 stick.id=null;stick.x=stick.y=0;
 stickPad.classList.remove('held');
 nub.style.transform='';
 if(id!==null&&stickPad.hasPointerCapture(id))stickPad.releasePointerCapture(id);
}
function moveStick(e){
 if(stick.id!==e.pointerId||(!cycle&&rig!==1))return;
 const dx=e.clientX-stick.cx,dy=e.clientY-stick.cy;
 const scale=Math.max(1,Math.hypot(dx,dy)/stick.radius);
 const x=dx/scale,y=dy/scale;
 nub.style.transform='translate('+x+'px,'+y+'px)';
 // Independent neutral zones let the rider turn without creeping backwards.
 const axis=v=>Math.sign(v)*clamp((Math.abs(v)/stick.radius-.16)/.84,0,1);
 stick.x=axis(x);stick.y=axis(-y);
 if(cycle)startMotor();else engage();
}
stickPad.onpointerdown=e=>{
 if((!cycle&&rig!==1)||stick.id!==null||e.button!==0)return;
 e.preventDefault();
 const rect=stickPad.getBoundingClientRect();
 stick.cx=rect.left+rect.width/2;stick.cy=rect.top+rect.height/2;
 stick.radius=.30*rect.width;stick.id=e.pointerId;
 stickPad.setPointerCapture(stick.id);
 stickPad.classList.add('held');
 moveStick(e);
};
stickPad.onpointermove=moveStick;
stickPad.onpointerup=stickPad.onpointercancel=stickPad.onlostpointercapture=e=>{
 if(e.pointerId===stick.id)releaseStick();
};
stickPad.oncontextmenu=e=>e.preventDefault();
window.addEventListener('orientationchange',()=>{stopSaddle();if(cycle){releaseMotion();request()}});

const routeImage=new Image();routeImage.src='data:image/webp;base64,'+$('guideMap').textContent.trim();
const pad=$('rmap'),pen=pad.getContext('2d');
function mapAt(c){
 if(!routeImage.naturalWidth)return;
 pen.save();pen.fillStyle='#293d36';pen.fillRect(0,0,300,300);
 pen.translate(150,150);pen.rotate(-c.yaw*rad);
 pen.scale(1.54,1.54);pen.translate(-c.x,c.y);
 pen.drawImage(routeImage,-1728,-1248);
 for(const {img,cx,cy,r} of sitePlans){
   if(Math.abs(c.x-cx)<r+102&&Math.abs(c.y-cy)<r+102)
     pen.drawImage(img,cx-r,-cy-r,r*2,r*2)
 }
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
 if(c.block){
   const hint=c.block==='walk'?(coarse||innerWidth<900?'前方步行　点上方「下车」':'前方步行　按 F 下车'):blockedHint;
   if($('haltNote').textContent!==hint)$('haltNote').textContent=hint;
 }
 $('ridePanel').classList.toggle('blocked',!!c.block);
 mapAt(c)
}
function haltRide(){
 cancelAnimationFrame(rideFrame);rideFrame=0;rideTick=0;ridePointer=null;coastUntil=0;
 releaseStick();pedals.clear();for(const b of $$('#drivePads button'))b.classList.remove('active');
 if(cycle){cycle.headPitch=0;cycle.look=0;cycle.speed=0;cycle.drag=0;cycle.steer=0;cycle.lean=0;cycle.block=false;cycle.spin=0;cycle.repaint=-100;setBikeView(cycle,1);rideHUD()}
}
function leaveRide(){
 if(!cycle){syncShareButton();return}
 haltRide();cycle.lamp=false;park(cycle);cycle=null;document.body.classList.remove('onPedal');document.body.classList.remove('riding');$('ridePanel').hidden=true;syncShareButton();
}
function bikespot(raw,unitOnFoot=false){
 let [x,y,yaw]=raw;const land=renderer.land;
 function check(x,y){return [-.54,0,.51].every(u=>(unitOnFoot?onSolid:rideClear)(x+u*Math.sin(yaw*rad),y+u*Math.cos(yaw*rad),land))}
 if(check(x,y))return [x,y,yaw];
 for(let r=.5;r<22;r+=.5)for(let i=0;i<24;i++){
   let a=x+r*Math.sin(i*Math.PI/12),b=y+r*Math.cos(i*Math.PI/12);
   if(check(a,b))return [a,b,yaw];
 }
 return null;
}
function mountRide(which,custom=null,unit=null){
 if(!renderer||!mode||incident)return false;
 const [label,st,raw]=custom||rideStops[which],spot=bikespot(raw,!!unit||which>=firstLandmark);
 if(!spot){
   if(!custom&&which===sharedStop){
     const share=shareData();
     if(share){
       const near=nearestLandmark(share),p=customize.landmarks[near];
       toast('分享的位置暂时无法到达，已从'+p.name+'出发');
       return mountRide(firstLandmark+near,[p.name,p.station,p.position]);
     }
   }
   toast('这里暂时无法起步，请换一个骑行点');return false
 }
 releaseMotion();leaveRide();stopAuto();cancel();panelSun(false);
 if(arenaSurface.active)arenaSurface.leave();
 rig=3;visit=visits.find(v=>v[0]===which)||null;station=st;inStudy=false;
 const place=customize.landmarks[which-firstLandmark];
 if(place&&!custom){season=place.season;minutes=place.minutes;flowState(runningSun);$('hour').value=minutes}
 const [x,y,yaw]=spot;
 const key=unit?.key??'home-'+selected;
 const model=unit?.model??selected;
 takeOut(key);
 if(unit?.stock&&!borrowed.has(key)){
   renderer.takeStock(unit.stock);renderer.land.releaseRack(unit.stock);
   borrowed.add(key);fleetRevision++;
 }
 cycle={x,y,yaw,spot,which,label,st,trail:[[x,y]],lean:0,steer:0,speed:0,total:0,drag:0,spin:0,look:0,headPitch:0,tilt:place?.tilt??0,wide:!!place,block:false,phase:0,frontPhase:0,repaint:-100};
 cycle.bank=[x,y,yaw];cycle.key=key;cycle.model=model;cycle.lamp=!!unit?.lamp;cycle.unlocked=unit?.unlocked??false;
 if(unit?.trail&&unit.total!==undefined){
   cycle.total=unit.total;cycle.trail=unit.trail;cycle.startZ=unit.startZ;cycle.spot=unit.spot;cycle.phase=unit.phase;cycle.frontPhase=unit.frontPhase??0;
 }
 setVehicle(model);
 showRig();caption();$('ridePanel').hidden=false;syncShareButton();
 document.body.classList.remove('clear');document.body.classList.add('riding');
 setBikeView(cycle,1);rideHUD();request();
 const spec=byUnit.get(key);
 if(spec&&!unit?.trail&&unit?.key!==undefined&&unit?.unlocked===undefined){
   const bike=models.get(model);
   if(!bike.pedal)toast(bike.name+' · '+(spec.plate?'华农 '+spec.plate:'无牌')+' · '+(spec.fast?(coarse?'点限速切档':'L 切档'):'通勤版')+(coarse?'':' · T 车灯'),2300);
 }
 if(which!==sharedStop&&location.hash.startsWith('#'+SHARE_PREFIX))syncRideHash(which);
 return true;
}
function rideHere(){
 if(rig===3){openRides();return}
 if(rig===1){if(closestBike())boardNear();else recall();return}
 const eye=eyeAt(),land=renderer.land;
 if((rig===1||rig===2)&&rideClear(eye[0],eye[1],land)&&eye[2]-rideSurface(eye[0],eye[1],land)<15){
   mountRide(-1,[visit?.[1]||address(station),station,[eye[0],eye[1],view[4]]]);return
 }
 if(visit?.parking){mountRide(visit[0],[visit[1],station,visit.parking]);return}
 if(visit&&visit[0]>=0){mountRide(visit[0]);return}
 const place=customize.landmarks.findIndex(p=>p.station===station);
 if(place>=0){mountRide(firstLandmark+place);return}
 let alt=rideStops.findIndex((a,i)=>i>=2&&a[1]==station);
 if(station==8)mountRide(initialRide());
 else if(alt>=0)mountRide(alt);
 else mountRide(-1,[visit?.[1]||address(station),station,land.spots[station]])
}
function resetRide(){
 if(cycle)mountRide(cycle.which,[cycle.label,cycle.st,cycle.spot],{key:cycle.key,model:cycle.model,lamp:cycle.lamp,unlocked:cycle.unlocked});
}
function setBikeView(c,dt,parked=false){
 let a=c.yaw*rad,ux=Math.sin(a),uy=Math.cos(a);
 const floor=u=>rideSurface(c.x+ux*u,c.y+uy*u,renderer.land);
 const yellow=c.model==='yellow';
 const spec=models.get(c.model);
 const fw=spec.wheelbase?spec.wheelbase*.5:yellow?.5305:.51072,rw=spec.wheelbase?fw:yellow?.5305:.52934;
 const front=floor(fw),rear=floor(-rw),base=rear+(front-rear)*rw/(fw+rw);
 const pitch=clamp(Math.atan2(front-rear,fw+rw),-.25,.25);
 const damp=1-Math.exp(-14*dt);
 c.pitch=(c.pitch??pitch)+damp*(pitch-(c.pitch??pitch));
 c.lift=(c.lift??base)+damp*(base-(c.lift??base));
 // Riding frame follows both wheel contacts. Eye and upper body are damped separately.
 const slope=pitch*.60+c.pitch*.40;
 const F=[ux*Math.cos(slope),uy*Math.cos(slope),Math.sin(slope)],R=[uy,-ux,0],Z=cross(R,F);
 const right=R.map((r,i)=>r*Math.cos(c.lean)-Z[i]*Math.sin(c.lean)),up=cross(right,F);
 const origin=up.map((v,i)=>[c.x,c.y,base][i]+v*1.52763);
 c.front=front;c.rear=rear;c.axles=fw+rw;
 c.basis={bikeRight:right,bikeFront:F,bikeUp:up,bikeOrigin:origin,bikeAngles:[c.steer,c.phase]};
 if(spec.wheelbase){
   c.basis.axleSpec=[spec.wheelbase,spec.frontR,spec.rearR];
   c.basis.gripFit=spec.pedal?[0,.00931,0]:[spec.width*.5-.3194,fw-.52,spec.bar-1.016];
 }else c.basis.axleSpec=c.basis.gripFit=[0,0,0];
 if(parked)return;
 const slim=clamp((.91-innerWidth/innerHeight)*2.24,0,1);
 const eye=origin.map((v,i)=>v-(.154+.089*slim)*F[i]-.066*(1.-slim)*up[i]);
 eye[2]+=(c.lift-base)*.8;
 if(spec.lamp){
   const back=c.basis.gripFit[1],rise=c.basis.gripFit[2];
   for(let i=0;i<3;i++)eye[i]+=F[i]*back+rise*up[i];
 }
 // At the gate start high enough to read the inscription. Lower the gaze
 // gradually over the first few metres, retaining the user's look offset.
 if(yellow)for(let i=0;i<3;i++)eye[i]-=.119*F[i]+.055*up[i];
 const progress=clamp(c.total/10,0,1);
 const intro=c.wide?Math.max(0,-customize.landmarks[c.which-firstLandmark].tilt-6):0;
 const tilt=clamp(19.85-11.5*slim+(c.wide?6*slim:0)+c.tilt-c.pitch*35+
   intro*progress*progress*(3-2*progress),-35,68);
 const yaw=c.yaw+c.look;
 const gaze=clamp(tilt+c.headPitch,-40,54);
 view=[...direction(yaw,gaze).map((v,i)=>eye[i]+v*18),18,yaw,gaze];
}
function integrateRide(c,dt){
 const on=k=>keys.has(k)||(pedals.size&&Array.from(pedals.values()).includes(k));
 const brake=on(' ')||on('brake');
 const gas=on('w')||on('arrowup')||stride||performance.now()<coastUntil;
 const reverse=on('s')||on('arrowdown')?1:gas?0:Math.max(0,-stick.y);
 const throttle=gas?1:Math.max(0,stick.y);
 const back=reverse>0,power=throttle>0&&!back;
 const axis=Number(on('d')||on('arrowright'))-Number(on('a')||on('arrowleft'))+stick.x;
 const maxTurn=.575/(1+Math.abs(c.speed)*.195);
 const target=clamp(axis+c.drag,-1,1)*maxTurn;
 c.steer+=(target-c.steer)*(1-Math.exp(-9.5*dt));
 const v0=c.speed,top=speedLimit(c);
 if(brake)c.speed=Math.sign(v0)*Math.max(0,Math.abs(v0)-5.5*dt);
 else if(v0>top)c.speed=Math.max(top,v0-4.6*dt);
 else if(back)c.speed=Math.max(-1.6,v0-(v0>0?3.65:1.56)*dt*reverse);
 else if(power)c.speed=Math.min(top,v0+dt*(v0<0?3.7:c.model==='mint'?1.52-.031*v0*v0:top>7?models.get(c.model).drive-.013*v0*v0:2.19-.032*v0*v0)*throttle);
 else c.speed=Math.sign(v0)*Math.max(0,Math.abs(v0)-dt*(.59+.20*Math.abs(v0)));
 if(Math.abs(c.speed)<.008&&!power&&!back)c.speed=0;
 const reach=Math.max(.55,.5*c.axles+.015);
 // Brake smoothly before a walking entrance while leaving the road exit,
 // reverse, steering and normal wall impacts under the rider's control.
 if(c.speed>1&&v0>0){
   const deck=buildings?.rideHeight(c.x,c.y);
   if(deck!=null){
     const look=reach+.38+Math.min(6,v0*v0/10),a=c.yaw*rad;
     if(buildings.walkEntry(c.x+look*Math.sin(a),c.y+look*Math.cos(a),deck))
       c.speed=Math.min(c.speed,Math.max(1,v0-5.5*dt));
   }
 }
 const strideM=(c.speed+v0)*.5*dt,curve=Math.tan(c.steer)/c.axles;
 let spin=curve*strideM/rad;
 if(Math.abs(v0)<.12&&!power&&!back)spin+=clamp(axis+c.drag,-1,1)*50*dt;
 spin+=c.spin*dt;c.spin*=Math.exp(-14*dt);
 c.yaw+=spin;
 // Looking around affects the camera only. The map, bicycle and wheel
 // contacts follow the heading, even while holding the throttle.
 if(!ridePointer?.inspect){
   const desired=(Number(keys.has('e'))-Number(keys.has('q')))*82;
   const damping=reduce?1:1-Math.exp(-11*dt);
   c.look+=(desired-c.look)*damping;
   c.headPitch*=1-damping;
   if(Math.abs(c.look-desired)<.06)c.look=desired;
   if(Math.abs(c.headPitch)<.06)c.headPitch=0;
 }
 let roll=clamp(Math.atan(c.speed*c.speed*curve/9.81)*.46,-.146,.146);
 c.lean+=(roll-c.lean)*(1-Math.exp(-6.6*dt));
 const sn=Math.sin(c.yaw*rad),cs=Math.cos(c.yaw*rad);
 let x=c.x+sn*strideM,y=c.y+cs*strideM;
 const spec=models.get(c.model);
 const ahead=strideM<0?-reach:reach,land=renderer.land;
 if(Math.abs(strideM)>.000001){
  const hit=bikeContact(c,x,y,sn,cs,ahead);
  if(hit){
   if(hit.kind==='walk'){
     c.block='walk';c.speed=0;coastUntil=0;return
   }
   const inward=-(sn*hit.nx+cs*hit.ny)*Math.sign(strideM);
   const impulse=Math.abs(c.speed)*inward;
   if(c===cycle&&impulse>4.55&&hit.kind!=='edge'){
     enterSpill(null,c.x,c.y,c.yaw,c.speed,hit,[c.x,c.y,c.yaw]);return
   }
   // Glancing contact loses normal speed, retaining tangential travel.
   if(inward>=0&&inward<.55&&hit.kind!=='edge'){
     x+=Math.abs(strideM)*inward*hit.nx;y+=Math.abs(strideM)*inward*hit.ny;
     const angle=Math.atan2((x-c.x)*Math.sign(strideM),(y-c.y)*Math.sign(strideM))/rad;
     c.yaw+=saddleAngle(c.yaw,angle)*Math.min(1,dt*13);
     c.speed*=Math.exp(-dt*(.8+inward*8))
   }
   if(inward>=.55||hit.kind==='edge'||bikeContact(c,x,y,sn,cs,ahead)){
     if(Math.abs(c.speed)>1.6)contactSound(false,.12);
     c.block=true;c.speed=0;coastUntil=0;return
   }
  }
  const water=contacts.lake(x,y);
  if(water!=null){
    enterSpill(water,x,y,c.yaw+(strideM<0?180:0),Math.abs(c.speed),null,c.lastBank||c.bank);return
  }
  if(contacts.lake(x+sn*ahead,y+cs*ahead)==null)rememberBank(c,x,y,c.yaw);
  {
   c.x=x;c.y=y;c.block=false;c.total+=Math.abs(strideM);
   // Rolling phase uses road metres, independent of frame count or screen speed.
   const turnRadiusFactor=Math.hypot(1,.5*c.axles*curve);
   const wheelTravel=strideM*turnRadiusFactor;
   c.phase=(c.phase+wheelTravel/(spec.rearR??(c.model==='yellow'?.1914:.19)))%(2*Math.PI);
   c.frontPhase=spec.frontR?((c.frontPhase??0)+wheelTravel/spec.frontR)%(2*Math.PI):c.phase;
   let last=c.trail[c.trail.length-1];
   if(Math.hypot(x-last[0],y-last[1])>1.4){c.trail.push([x,y]);if(c.trail.length>360)c.trail.shift()}
  }
 }else if(!power&&!back&&(c.block!=='walk'||spin))c.block=false;
 if(Math.abs(c.spin)<.03)c.spin=0;
}

function startMotor(){
 stopSaddle();
 if(!cycle||rideFrame)return;
 rideTick=performance.now();rideFrame=requestAnimationFrame(rideStep)
}
function rideStep(t){
 rideFrame=0;if(!cycle||dialog.open||document.hidden||!mode){haltRide();return}
 const dt=clamp((t-rideTick)/1000,.001,.108);rideTick=t;
 const n=Math.ceil(dt*120);
 for(let k=0;k<n&&cycle;k++)integrateRide(cycle,dt/n);
 if(!cycle)return;
 setBikeView(cycle,dt);
 rideHUD();
 const c=cycle;
 if(Math.abs(c.speed)>.003||Math.abs(c.steer)>.0003||Math.abs(c.lean)>.0003||c.spin||(!ridePointer?.inspect&&(c.look||c.headPitch))||stick.x||stick.y||stride||keys.size||pedals.size||Math.abs(c.pitch-clamp(Math.atan2(c.front-c.rear,c.axles),-.25,.25))>.001||performance.now()<coastUntil){
   request(true);rideFrame=requestAnimationFrame(rideStep)
 }else{request();rideTick=0}
}
function rideDown(e){
 if(ridePointer)return;
 panelSun(false);canv.setPointerCapture(e.pointerId);
 const p=ridePointer={x:e.clientX,y:e.clientY,id:e.pointerId,at:performance.now(),look:cycle.look,tilt:cycle.tilt,pitch:cycle.headPitch,inspect:preferences.look||e.button===2||e.shiftKey,used:false};
 clearTimeout(hold);
 if(!p.inspect&&e.pointerType!=='touch')hold=setTimeout(()=>{if(ridePointer===p&&!p.used){stride=true;p.used=true;startMotor()}},245)
}
function rideMove(e){
 const p=ridePointer;if(!p||p.id!=e.pointerId)return;
 const dx=e.clientX-p.x,dy=e.clientY-p.y;
 if(!p.used&&Math.hypot(dx,dy)<4)return;
 p.used=true;clearTimeout(hold);
 if(p.inspect){
   const scale=e.pointerType==='touch'?clamp(222/innerWidth,.34,.72):.32;
   cycle.look=clamp(cycle.look+(e.clientX-(p.lastX??p.x))*scale,-106,106);
   p.lastX=e.clientX;
   cycle.headPitch=clamp(p.pitch+dy*.16,-45,40);
 }
 else if(e.pointerType==='touch'){
   // Relative movement, not distance from the initial press. Reversing a
   // swipe reverses the turn immediately, even on the same side of the start.
   cycle.yaw+=(e.clientX-(p.lastX??p.x))*clamp(112/innerWidth,.17,.32);
   p.lastX=e.clientX;
   cycle.drag=0;
   cycle.tilt=clamp(p.tilt+dy*.15,-30,34);
 }
 else{cycle.drag=clamp(dx/(coarse?62:116),-1,1);cycle.tilt=clamp(p.tilt+dy*.11,-30,34)}
 startMotor();request(true)
}
function rideUp(e){
 const p=ridePointer;if(!p||p.id!=e.pointerId)return;
 clearTimeout(hold);stride=false;
 if(!pedals.size&&stick.id===null&&!p.used&&e.button===0&&e.type=='pointerup'&&performance.now()-p.at<300)document.body.classList.toggle('clear');
 cycle.drag=0;ridePointer=null;startMotor()
}
function scrollBike(x,y){
 if(x){cycle.spin=clamp(cycle.spin+x*1.92,-280,280)}
 if(y<0){cycle.speed=Math.min(speedLimit(cycle),cycle.speed+Math.min(1.6,-y*.008));coastUntil=performance.now()+130}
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
 b.onpointercancel=b.onpointerup=b.onlostpointercapture=e=>{if(!pedals.delete(e.pointerId))return;
  if(!Array.from(pedals.values()).includes(b.dataset.key))b.classList.remove('active');
  startMotor()};
 b.onclick=e=>{if(!e.detail&&cycle){pedals.set(-1,b.dataset.key);startMotor();setTimeout(()=>pedals.delete(-1),350)}}
}
const blockedHint=coarse||innerWidth<900?'前方受阻　向下拉摇杆倒车':$('haltNote').textContent;
$('ring').onclick=ring;$('restart').onclick=resetRide;
function copyShareLink(url,done){
 const fallback=()=>{
   let area;
   try{
     area=document.createElement('textarea');area.value=url;area.setAttribute('readonly','');
     area.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';document.body.append(area);area.select();
     if(document.execCommand('copy')){done();return}
   }catch{}finally{area?.remove()}
   window.prompt('复制分享链接',url);
 };
 try{
   if(navigator.clipboard?.writeText){navigator.clipboard.writeText(url).then(done).catch(fallback);return}
 }catch{}
 fallback();
}
async function shareHere(){
 if(!cycle||directManifest.offline)return;
 const fragment=encodeShare({x:cycle.x,y:cycle.y,yaw:cycle.yaw,season,minutes:Math.round(minutes)});
 if(!fragment){toast('当前位置暂时无法生成分享链接');return}
 try{history.replaceState(history.state,'',location.pathname+'#'+fragment)}catch{}
 const url=buildShareUrl(fragment,customize.shareBase,new URL('.',location.href).href);
 const done=()=>toast('分享链接已复制 · 朋友会从你此刻的位置、季节和时间开始');
 try{
   if(navigator.share){await navigator.share({title:'五山来信 · 此刻的华农',url});return}
 }catch(error){if(error?.name==='AbortError')return}
 copyShareLink(url,done);
}
// Only mounted riders can share a moment; map / walk / fly hide the control too.
function syncShareButton(){
 const button=$('share');
 if(!button)return;
 const online=!directManifest.offline&&/^https?:$/.test(location.protocol);
 button.hidden=!online||!cycle;
}
{
 const shareButton=$('share');
 if(shareButton)shareButton.onclick=shareHere;
 syncShareButton();
}
function openRides(){
 stopAuto();releaseMotion();panelSun(false);$('info').hidden=true;$('catalog').hidden=true;$('rides').hidden=false;
 $('paneltitle').textContent='校园车站';dialog.showModal();dialog.scrollTop=0;
 $$('#rides [data-ride]').forEach(b=>a11y(b,cycle?.which===Number(b.dataset.ride)))
}
$('rideName').onclick=$('atlas').onclick=openRides;
function rideSection(title){
 const h=document.createElement('h3');h.textContent=title;$('rides').append(h);
}
rideSection('选一辆车');
const bikes=document.createElement('div');bikes.id='bikes';$('rides').append(bikes);
const bikeStatus=document.createElement('div');bikeStatus.id='bikeStatus';bikeStatus.setAttribute('role','status');
$('rides').append(bikeStatus);
let bikeRequest=0;
for(const vehicle of customize.bikes){
 const b=document.createElement('button');
 b.textContent=vehicle.name;b.dataset.bike=vehicle.id;b.style.setProperty('--coat',vehicle.color);
 a11y(b,chosenBike===vehicle.id);
 b.onclick=async()=>{
   const attempt=++bikeRequest;
   bikeStatus.textContent='';
   if(vehicle.id==='yellow'){
     bikeStatus.textContent='正在把小黄推过来…';
     try{await renderer.yellow()}
     catch(e){if(attempt===bikeRequest)bikeStatus.textContent='小黄没能载入，请再点一次。';return}
   }
   if(attempt!==bikeRequest||!dialog.open||$('rides').hidden)return;
   selected=vehicle.id;
   bikeStatus.textContent='';
   if(cycle){
     const b=cycle;
     if(b.model===selected){dialog.close();return}
     if(!b.key.startsWith('home-')){
       dialog.close();selectRig(1);toast('原车已停好，按 G 或在设置中召车');return;
     }
     takeOut('home-'+selected);b.key='home-'+selected;b.model=selected;setVehicle(selected);setBikeView(b,1);request();dialog.close()
   }else{
     $$('#bikes button').forEach(item=>a11y(item,b===item));
     if(rig===1){dialog.close();recall()}
     else bikeStatus.textContent='选好了，接下来点一个起点。';
   }
 };
 bikes.append(b);
}
dialog.addEventListener('close',()=>{bikeRequest++;bikeStatus.textContent=''});
// Keep the address bar honest when a curated start replaces a shared moment
// (or when a shared link turned out to be unrideable and fell back).
function syncRideHash(which){
 try{
   const curated=which>=firstLandmark&&which<sharedStop;
   const id=curated?customize.landmarks[which-firstLandmark].id:'';
   history.replaceState(history.state,'',location.pathname+(id?'#'+id:''));
 }catch{}
}
function rideButton(i,number){
 const b=document.createElement('button'),s=document.createElement('span'),arrow=document.createElement('i');
 s.textContent=fmt(number);arrow.innerHTML=icon('next');
 b.append(s,document.createTextNode(rideStops[i][0]),arrow);b.dataset.ride=i;
 b.onclick=()=>{
   const place=customize.landmarks[i-firstLandmark];
   if(cycle&&place?.site){goToLandmark(place.id);return}
   dialog.close();if(mountRide(i))syncRideHash(i)
 };$('rides').append(b);
}
rideSection('从地标出发');
customize.landmarks.forEach((p,i)=>rideButton(firstLandmark+i,i+1));
rideSection('校园各处');
for(let i=0;i<firstLandmark;i++)rideButton(i,i+1);
