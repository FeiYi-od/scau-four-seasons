// SPDX-License-Identifier: MIT
// A capsule along each vehicle's wheelbase. Dynamic bays vacate the same
// position in rendering and in physics when a parked vehicle is picked up.
let contacts=null,incident=null;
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
  const floor=z??(view?view[2]-1.65:0);
  return arenaSurface.ground(x,y,floor)??floor
 }
 return rideSurface(x,y,renderer.land)
}
function onSolid(x,y,land){
 if(arenaSurface.active)return !arenaSurface.solid(x,y,view?view[2]-1.65:0,0,0);
 if(outsideMap(x,y)||contacts.lake(x,y)!=null)return false;
 return !contacts.hit(x,y,rideSurface(x,y,land),.24,1.66)
}
function obstacle(x,y,z,r,dx,dy){
 if(arenaSurface.active)return arenaSurface.solid(x,y,z,dx,dy)?{nx:0,ny:0,kind:'edge'}:null;
 if(outsideMap(x,y))return {nx:0,ny:0,kind:'edge'};
 return contacts.hit(x,y,z,r,1.65,dx,dy)||bayHit(x,y,z,r,dx,dy)
}
function bikeContact(c,x,y,s,n,reach){
 const dx=x-c.x,dy=y-c.y;
 for(const d of [reach,0,-reach]){
   const u=x+s*d,v=y+n*d;
   const h=obstacle(u,v,groundAt(u,v),d===0?.276:.224,dx,dy);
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
