// SPDX-License-Identifier: MIT
'use strict';
const $=id=>document.getElementById(id),$$=s=>Array.from(document.querySelectorAll(s)), fmt=x=>String(x).padStart(2,'0');
const a11y=(b,on)=>b.setAttribute('aria-pressed',on?'true':'false');
const svg=o=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+o+'</svg>';
const paths={
 picture:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm-2 13 5-5 4 4 3-3 6 6M15 8a1 1 0 1 0 .01 0',
 cube:'M12 2 2.8 7v10l9.2 5 9.2-5V7L12 2ZM3 7l9 5 9-5m-9 5v10',
 grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
 quiet:'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',sound:'M2 10v4m5-8v12m5-16v20m5-15v10m5-8v6',
 screen:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',exit:'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
 prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M5 5l14 14M5 19 19 5',
 center:'M12 4a8 8 0 1 1-.01 0M12 9a3 3 0 1 1-.01 0M12 1v4m0 14v4M1 12h4m14 0h4',
 pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM12 8a2 2 0 1 0 .01 0',
 overview:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15',
 plus:'M5 12h14m-7-7v14',minus:'M5 12h14',
 leaf:'M4 20Q6 12 16 8M6 16C0 9 9 4 21 3q-1 19-15 13Z',
 sun:'M12 7a5 5 0 1 0 .01 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2',
 cedar:'M12 2 6 10h3l-5 6h16l-5-6h3ZM12 16v6'
};
function icon(k){
 if(k=='play'||k=='pause')return svg('<path fill="currentColor" stroke="none" d="'+(k=='play'?'M7 4.7Q7 3 8.6 4L20 11Q21.3 12 20 13L8.6 20Q7 21 7 19.3Z':'M6 4h4v16H6zm8 0h4v16h-4z')+'"/>');
 if(k=='flower')return svg(Array.from({length:5},(_,i)=>'<path transform="rotate('+72*i+' 12 12)" d="M12 11Q5 4 10 2l2 1 2-1q5 2-2 9Z" stroke-width="1.35"/>').join(''));
 return svg('<path d="'+paths[k]+'"/>')
}
for(let i of $$('[data-i]'))i.innerHTML=icon(i.dataset.i);
function buttonState(id,name,on,label){
 let b=$(id);b.querySelector('i').innerHTML=icon(name);a11y(b,on);b.title=label;b.setAttribute('aria-label',label)
}
let abandon=false;
let station=0,season=0,mode=false,renderer,rendering,view,playing=0,fade=0,showPins=true,moving=false;
const labels=['春日','盛夏','金秋','暖冬'],swatches=['#ffcbd6','#e7f0a5','#ffda97','#ffd6b3'];
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const coarse=matchMedia('(pointer:coarse)').matches, canv=$('world'),dialog=$('panel');
const sites=[
 [-491,-212,14,152,-6,19],[-510,-250,6,69,18,19],[-684.25,-486.16,4.5,33,4,3],[-689,-454,6.3,36,-8,7],
 [-916,-21,8,111,61,24],[-679,-84,11,225,30,52],[-496,13,12,166,-12,27],[-1197,336,12,552,14,53],
 [0,73,6,2770,-5,60],[-461,255,2,318,-30,49],[-461.055,218.87,.303,.46,-21,36],[-460.35,221.15,-.29,3.18,-8,12],
 [113,-546,10,395,-24,28],[91,-523,7,66,-161,24],[-16,-534,8,123,-32,25],[421,-482,5,334,20,51],
 [678,-554,26,78,69,11],[-134.42,-540,7,38.4,0,5.7],[720,360,14,412,23,47],[954,367,14,338,-41,42],
 [1297,428,17,247,26,31],[1223,645,15,204,-29,34],[956,845,4,612,10,52],[-266,611,8,407,-19,47],
 [-215,-250,10,211,-27,41],[-1216.06,60.15,3.2,13,-26,9],[-1216.42,59.68,3.2,7.3,-35,5],[-189,-676,11,398,23,43],
 [149,336,3,312,28,42],[-754,-200,2,201,-33,32],[-815,-205,3,83,-83,16],[-805.14,-209.48,.59,6.35,-90,5.5]
];
const order=[8,0,12,17,9,29,6,4,7,15,16,18,21,22,23,28,2,5,25,19,24,27,13,14,3,1,10,11,26,30,31,20];
const realName={8:'全景地图',29:'洪泽湖',7:'华山 · 西湖',9:'宁荫湖',30:'惠泽亭',18:'第五教学楼',17:'茶山牌坊门'};
// Bed, facade, threshold and pavilion studies. Vectors share the same metric space as the aerial rig.
const study={
 0:[-491,-216,16.8,100,0,7],1:[-491,-225,8,63,0,7],2:[-692.8,-488.69,5.42,15,-33,-5],
 4:[-923,-21.9,6.15,29,90,1],5:[-680,-117,6,60,22,21],6:[-501,5,10,68,-10,18],
 7:[-1191,343,5,242,176,38],9:[-559,324,4,84,24,15],10:[-461.055,218.87,.303,.70,-10,29],11:[-461.05,220.98,-.31,1.36,-10,11],
 12:[131,-535,12,99,127,13],13:[97,-516,6,39,-154,19],14:[3,-534,8,76,52,6],
 16:[675,-552,38,38,65,4],17:[-134.42,-540,8.4,21,0,2],
 3:[-687,-470,3.65,21,-6,1],8:[-304,21,8,1450,-18,51],15:[423,-483,8,119,68,18],
 18:[721,363,17,119,-108,26],19:[956,366,17,126,-19,29],20:[1297,428,8.4,83.6,-44.5,17.1],
 22:[978,834,6,284,27,27],23:[-273,589,12,182,27,33],24:[-215,-250,11,83,-143,20],27:[-189,-676,12,137,-11,26],
 21:[1223,645,13,92,-21,23],25:[-1216.12,60.12,3.16,23,-28.4,35.3],26:[-1216.51,59.41,3.61,5.5,-35.2,3],
 28:[152,337,2,157,37,17],29:[-807,-208,3,89,-77,13],30:[-815,-205,2.6,39,-88,9],31:[-805.23,-209.48,.5,5.85,-95,7]
};
let inStudy=false;
function detailButton(){
 let b=$('study');b.hidden=!visit&&!study[station];b.querySelector('span').textContent=inStudy?'原视角':'换个视角';
}
let fitOverview=false;
function target(i){
 fitOverview=i===8&&!inStudy&&!visit;
 if(visit)return visitCamera(visit);
 let v=(inStudy&&study[i]?study[i]:sites[i]).slice(),aspect=innerWidth/innerHeight;
 if(aspect<1.2)v[3]*=i==8?1.5:Math.min(1.45,1+.8*(1.2-aspect));
 if(fitOverview&&aspect<.95){
   // Turn the long east-west axis up the screen on a portrait display.
   v[4]=-88;v[5]=74;v[3]=clamp(1680/aspect,3160,4400);
 }
 return v;
}
function toast(s,d=2350){clearTimeout(fade);$('toast').textContent=s;$('toast').classList.add('show');fade=setTimeout(()=>$('toast').classList.remove('show'),d)}
function address(i){return realName[i]||reel[i].title}
function attrs(t,i){t.title=reel[i].title;t.setAttribute('aria-label',reel[i].title);t.dataset.id=i;t.onclick=()=>{dialog.close();stopAuto();choose(i)}}
let cards=[],pins=[],route=[];
const cutOrder=[0,1,2,3,4,5,6,7,9,10,11,12,14,15,16,17,18,19,20,21,22,23,24,13,25,26,27,28,29,30,31,8];
const gotoNeighbor=n=>choose(route[(route.indexOf(station)+route.length+n)%route.length]);
for(let s=0;s<4;s++){
 let h=document.createElement('h3'),section=document.createElement('section');h.textContent=labels[s];$('catalog').append(h,section);
 cutOrder.forEach(i=>{let p=reel[i];
   if(p.season!=s)return;route.push(i);
   let b=document.createElement('button');attrs(b,i);let img=new Image();img.src=p.thumb;img.alt='';img.loading='eager';img.decoding='async';b.append(img);
   let a=b;a.append(document.createTextNode(p.title));section.append(a);cards[i]=a;
 })
}
for(let i of order){
 if(i==8)continue;
 let b=document.createElement('button');b.className='pin';b.hidden=true;b.textContent=address(i);
 b.onclick=()=>{stopAuto();choose(i)};$('pins').append(b);pins.push([b,i]);
}
// A new building is a destination in the same world. Its coordinate, rider
// spawn and walk-in approach are shared by map, directory and bike station.
const buildingPins=[];
function linkBuildings(){
 for(const [i,p] of customize.landmarks.entries()){
   if(!p.site)continue;
   const site=buildings.sites.find(q=>q.id===p.site);
   if(!site)throw Error('Missing landmark geometry '+p.id);
   const b=document.createElement('button');b.className='pin';b.hidden=true;
   b.dataset.landmark=p.id;b.textContent=p.name;
   b.onclick=()=>goToLandmark(p.id);
   $('pins').append(b);
   const anchor=p.pin||site.center;
   buildingPins.push([b,-1,anchor]);
   const spawn=site.spawns[0],foot=site.world(spawn.at),eye=foot.slice(),look=site.world(spawn.target);
   eye[2]+=1.65;
   const [x,y,z]=foot,dx=look[0]-x,dy=look[1]-y;
   const yaw=Math.atan2(dx,dy)/rad,pitch=Math.atan2(eye[2]-look[2],Math.hypot(dx,dy))/rad;
   const aerial=p.overview||[x+(x-anchor[0])*.65,y+(y-anchor[1])*.65,z+39];
   const v=[firstLandmark+i,p.name,aerial,anchor,eye,look];
   v.walk=[x,y,z,yaw,pitch];v.landmark=p.id;
   // Teaching 3 already occupied a directory slot. Its old ride stop stays
   // on the road, while the shared map link targets the open north gate.
   const prior=visits.findIndex(q=>q[0]===p.replacesVisit);
   if(prior>=0)visits[prior]=v;else visits.push(v);
 }
}
async function goToLandmark(id){
 if(incident||gymOpen)return;
 const dst=visits.find(v=>v.landmark===id);
 if(!dst)return;
 if(dialog.open)dialog.close();
 if(!mode)await toggle(true);
 if(!mode)return;
 stopAuto();releaseMotion();cancel();panelSun(false);
 if(arenaSurface.active)arenaSurface.leave();
 const which=dst[0],[label,st,position]=rideStops[which];
 if(cycle){
   // Keep the actual borrowed vehicle and its odometer. Teleport distance
   // must never be counted as riding or draw a diagonal across the map.
   const old=cycle;
   const unit={key:old.key,model:old.model,lamp:old.lamp,unlocked:old.unlocked};
   if(!mountRide(which,[label,st,position],unit))return;
   cycle.total=old.total;cycle.phase=old.phase;cycle.frontPhase=old.frontPhase;
   rideHUD();request();
 }else{
   const [x,y,z,yaw,pitch]=dst.walk;
   visit=dst;station=st;inStudy=false;rig=1;showRig();caption();
   aim([x,y,z+1.65],yaw,pitch);
   document.body.classList.remove('clear');syncShareButton();request();
 }
 syncRideHash(which);
}
function place(project){
 arenaTourDraw(project);
 if(cycle)return;
 $('range').textContent='距中心 '+(view[3]>999?(view[3]/1000).toFixed(2)+' km':view[3].toFixed(view[3]<10?1:0)+' m');
 if(rig)$('range').textContent=rig==1?'视高 1.65 m':'离地 '+Math.max(0,eyeAt()[2]-renderer.land.height(...eyeAt())).toFixed(1)+' m';
 if(rig===1&&leap){
   const [x,y,z]=eyeAt();
   $('range').textContent='视高 '+(z-rideSurface(x,y,renderer.land)).toFixed(2)+' m';
 }
 let candidates=[];
 // A narrow landscape display leaves too little room for fixed top/bottom
 // insets. Keep labels in the free area between the actual control groups.
 const overview=station===8&&!rig;
 const controls=overview&&showPins&&!moving?$$('header,#modes,#instruments,#deck,#seasonDock,#caption,#paging,#guide,#credits')
   .map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height):[];
 for(let [b,i,anchor]of [...buildingPins,...pins]){
   b.hidden=true;
   if(!showPins||moving||station==i||(anchor&&visit?.landmark===b.dataset.landmark))continue;
   let v=anchor||sites[i],pos=project([v[0],v[1],v[2]+Math.min(12,view[3]*.04)]);
   if(!pos)continue;
   let [x,y,d]=pos;
   if((rig?(d<12||d>350):(d>view[3]*1.72||d<.51*view[3]||d<19&&view[3]<11))||Math.hypot(x-innerWidth/2,y-innerHeight/2)<65&&station!=8)continue;
   if(overview){
     const half=14+b.textContent.length*7;
     if(x<half+6||x>innerWidth-half-6||y<56||y>innerHeight-6)continue;
     if(controls.some(r=>x+half>r.left-6&&x-half<r.right+6&&y>r.top-6&&y-49<r.bottom+6))continue;
   }else if(x<100||y<(innerWidth<690?193:136)||x>innerWidth-105||y>innerHeight-168)continue;
   candidates.push([x,y,d,b])
 }
 if(!candidates.length)return;
 function reveal(points){
  if(moving||!mode||!showPins)return;
  let used=[];
  for(let [x,y,d,b] of points){
   if(used.length>=(innerWidth<690?7:13))break;
   // Neighbouring stops can be closer than the width of a label. Place
   // one caption below its point without moving the geographic anchor.
   let below=false;
   if(used.some(p=>Math.abs(x-p[0])<128&&Math.abs(y-p[1])<65)){
     if(!overview||!b.dataset.landmark||y>innerHeight-60||
        used.some(p=>Math.abs(x-p[0])<116&&Math.abs(y+64-p[1])<57)||
        controls.some(r=>x+62>r.left&&x-62<r.right&&y+56>r.top&&y<r.bottom))continue;
     below=true;
   }
   used.push([x,y+(below?64:0)]);
   b.classList.toggle('below',below);b.style.left=x+'px';b.style.top=(below?y+17:y-17)+'px';b.hidden=false;
  }
 }
 if(project.filter)project.filter(candidates,reveal);else reveal(candidates)
}
function caption(){
 if(station!==8)recent=station; a11y($('photos'),station===8);a11y($('map'),station!==8);
 detailButton();displaySun();
 let p=reel[station];
 $('flower').innerHTML=icon(['flower','sun','leaf','cedar'][season]);$('flower').style.setProperty('--floral',swatches[season]);
 $('mood').textContent=labels[season];$('area').textContent=mode?'五山校区':p.area;
 $('title').textContent=mode?(visit?.[1]||address(station)):p.title;
 $('num').textContent=fmt(route.indexOf(station)+1);$('total').textContent=fmt(reel.length);
 $('desc').textContent=p.description;
 preferences.season(season);
 $$('[id="season"] button').forEach((b,s)=>a11y(b,s===season));
 for(let b of cards)b.setAttribute('aria-current',+b.dataset.id===station?'true':'false')
}
function choose(i,jump=false){
 resetRig();visit=null;station=(i+reel.length)%reel.length;inStudy=false;
 if(!mode||playing)season=reel[station].season;
 if(mode&&(station==10||station==11))season=1;
 caption();if(mode)travel(target(station),jump)
}
let frame=0,idle=0,flight=0,arenaDebug=false,gymInside=false;
// The campus engine draws the gym interior itself. The walker says how far
// the camera has gone in (arena-surface.js): that switches the indoor light,
// cuts the doorway through the campus facade and hides the terrain inside.
function syncGym(){
 if(!renderer)return;
 if(arenaDebug){if(arenaSurface.ready)void arenaSurface.lift;return}
 const [x,y,z]=eyeAt();
 if(!arenaSurface.ready&&arenaSurface.shown(x,y))prepareArena();
 const walking=rig===1&&!cycle&&arenaSurface.ready;
 // Reveal the lobby when approaching on a bike or on foot. Riding past a
 // door should never enable the indoor movement or lighting controls.
 renderer.arena=walking?arenaSurface.camera(x,y,z):
   cycle&&arenaSurface.ready&&arenaSurface.shown(x,y)?1:0;
 renderer.indoor=walking?arenaSurface.mix(x,y):0;
 arenaTourSync();
 // Crossing the north door changes what the walker may do: refresh the hint.
 const inside=walking&&arenaSurface.active;
 if(inside!==gymInside){gymInside=inside;showRig()}
}
function drawWorld(lightOnly=false){
 syncGym();
 if(incident){
   renderer.draw(view,season,true,2,sunMinute(),null,lightOnly);scheduleSun();return
 }
 if(!lightOnly)updateWalk();
 const motion=saddleFrame(performance.now());
 const project=renderer.draw(motion?.view??view,season,!!motion||moving,rig,sunMinute(),motion?.rider??cycle,lightOnly);
 if(motion)request(true);
 if(!lightOnly)place(project);
 scheduleSun()
}
function request(isMoving=false){
 moving=isMoving;if(frame||!renderer||!mode)return;
 frame=requestAnimationFrame(()=>{
   frame=0;if(!mode||!renderer)return;
   try{drawWorld()}catch(error){renderFailure(error)}
 })
}
function cancel(){cancelAnimationFrame(flight);flight=0;clearTimeout(idle)}
function manual(){fitOverview=false;if(playing)stopAuto();cancel();request(true);idle=setTimeout(()=>request(),185)}
function travel(end,jump=false){
 cancel();
 if(!view||jump||reduce){view=end;request();return}
 const start=view.slice(),delta=subtract(end,start);
 delta[4]=(delta[4]%360+540)%360-180;
 let span=Math.hypot(...delta.slice(0,2)),duration=clamp(490+span*.52,520,1470),t0=performance.now();
 function step(t){
   let m=clamp((t-t0)/duration,0,1),f=m*m*(3-2*m);
   view=start.map((v,i)=>v+delta[i]*f);
   let lift=Math.sin(f*Math.PI);
   view[3]+=Math.min(1430,span*.63)*lift;view[5]+=lift*Math.min(30,span*.05)*(1-view[5]/90);
   if(m<1){request(true);flight=requestAnimationFrame(step)}else{view=end;request();flight=0}
 }
 flight=requestAnimationFrame(step)
}
function renderFailure(error){
 console.error(error);
 wushanNet.fail(error?.failure||{code:'render',error});
 stopAuto();cancel();releaseMotion();leaveRide();
 renderer=null;mode=false;
 document.body.classList.remove('mapping');
 $('pins').hidden=true;
}
async function toggle(to){
 if(to&&$('landing').classList.contains('failed'))return;
 if(!to&&rendering){abandon=true;return}
 if(to==mode)return;
 stopAuto();resetRig();cancel();document.body.classList.remove('clear');
 if(to&&!renderer){
   if(rendering)return;
   abandon=false;
   try{rendering=openWorld(canv);const ready=await rendering;if(abandon)return;renderer=ready;$('toast').classList.remove('show')}
   catch(e){renderFailure(e);return}
   finally{rendering=null}
 }
 mode=to;a11y($('photos'),!to);a11y($('map'),to);document.body.classList.toggle('mapping',to);$('pins').hidden=!to;
 if(to){caption();view=target(station);request();requestAnimationFrame(()=>requestAnimationFrame(()=>{
   if(mode&&renderer&&!$('landing').classList.contains('failed'))$('landing').hidden=true
 }))}else{$('landing').hidden=false;$('prepare').textContent='浏览器释放了显存，请重新打开本页。'}
}
function stopAuto(){
 clearInterval(playing);playing=0;
 buttonState('play','play',false,'自动游览');
 arenaTourStop()
}
function auto(){
 if(playing){stopAuto();return}
 if(mode&&rig)selectRig(0);
 buttonState('play','pause',true,'暂停游览');
 playing=setInterval(()=>{if(!document.hidden)gotoNeighbor(1)},mode?7450:7125)
}
/*CAMERAS*/
canv.addEventListener('webglcontextlost',e=>{
 e.preventDefault();
 const during='webglcontextlost'+(mode?'（三维场景中）':'（启动过程中）');
 clearIncident();releaseMotion();leaveRide();
 try{renderer?.rest()}catch{}
 renderer=null;
 toggle(false);
 wushanNet.fail({stage:'context',code:'context',detail:during});
});
$('in').onclick=()=>zoom(.7);$('out').onclick=()=>zoom(1.42);
$('study').onclick=()=>{stopAuto();resetRig();inStudy=!inStudy;detailButton();travel(target(station))};
$('center').onclick=()=>{stopAuto();if(visit){resetRig();inStudy=false;caption();travel(target(station),true)}else choose(station)};
$('overview').onclick=()=>{stopAuto();choose(8)};
$('labels').onclick=()=>{showPins=!showPins;a11y($('labels'),showPins);request()};
let recent=0;
$('photos').onclick=()=>{stopAuto();choose(8)};
$('map').onclick=()=>{stopAuto();if(cycle)selectRig(0);else if(station===8)choose(recent);else openPanel(false)};
$('next').onclick=()=>{stopAuto();gotoNeighbor(1)};
$('prev').onclick=()=>{stopAuto();gotoNeighbor(-1)};$('play').onclick=auto;
$('logo').onclick=()=>{stopAuto();season=0;choose(0)};
$('close').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog){let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
const extraGroup=document.createElement('section');extraGroup.id='newTour';
 const rideEntry=document.createElement('button');rideEntry.textContent='校园车站 · 选车和起点';
 rideEntry.onclick=async()=>{dialog.close();if(!mode)await toggle(true);if(mode)openRides()};
 linkBuildings();
 extraGroup.append(rideEntry);addVisits(extraGroup);const tag=document.createElement('h3');tag.textContent='快速到达 · 校园地标';$('catalog').prepend(tag,extraGroup);
function openPanel(isInfo){
 stopAuto();releaseMotion();$('rides').hidden=true;$('info').hidden=!isInfo;$('catalog').hidden=isInfo;$('paneltitle').textContent=isInfo?'关于作品':'景点目录';dialog.showModal();dialog.scrollTop=0;
 if(!isInfo)for(const b of $$('#newTour [data-visit]'))a11y(b,visits[b.dataset.visit]===visit)
}
$('grid').onclick=()=>openPanel(false);$('about').onclick=()=>openPanel(true);
$$('#season button').forEach((b,i)=>{b.title='切换到'+labels[i];b.onclick=()=>{
 stopAuto();if(mode){season=i;if(!rig&&i!=1&&[10,11].includes(station)){choose(9)}else{if(rig&&i!=1&&[10,11].includes(station))station=9;caption();request()}}
 else choose(route.find(j=>reel[j].season==i))
}});
$('sound').onclick=async()=>{
 let p=$('audio');
 if(!p.src){p.src='data:audio/mp4;base64,'+$('tune').textContent.trim();p.volume=.6}
 try{if(p.paused)await p.play();else p.pause()}catch(e){toast('当前浏览器无法播放 AAC 音频')}
 buttonState('sound',p.paused?'quiet':'sound',!p.paused,p.paused?'播放音乐':'静音')
};
let full=$('fullscreen');
if(!document.documentElement.requestFullscreen) full.style.display='none';
full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){toast('当前窗口不支持全屏')}};
document.onfullscreenchange=()=>buttonState('fullscreen',document.fullscreenElement?'exit':'screen',!!document.fullscreenElement,document.fullscreenElement?'退出全屏':'全屏');
window.onresize=()=>{
 if(cycle)setBikeView(cycle,0);
 else if(mode&&station===8&&!rig&&fitOverview&&!flight)view=target(8);
 if(mode)request();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseMotion();renderer?.rest()}else if(mode)request()});
$('pins').hidden=true;
// Debug interior view without the gym client:
//   #arena-view=x,y,z,yaw,pitch[,u]  (metres and degrees; x,y,z is the eye,
//   yaw 0 looks north/+Y, positive yaw turns east, positive pitch looks down;
//   add u when the eye is below the campus terrain)
// Once the world opens it switches the engine to the gym interior, moves the
// camera and hides the ride HUD. Used for engine screenshots only.
function arenaView(hash){
 const m=/^#arena-view=(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)(?:,u)?$/.exec(hash);
 if(!m)return null;
 const v=m.slice(1).map(Number);
 if(!v.every(Number.isFinite))return null;
 const [x,y,z,yaw,pitch]=v,r=Math.PI/180,a=yaw*r,h=pitch*r,d=6;
 const f=[Math.sin(a)*Math.cos(h),Math.cos(a)*Math.cos(h),-Math.sin(h)];
 return {view:[x+f[0]*d,y+f[1]*d,z+f[2]*d,d,yaw,pitch],under:hash.endsWith(',u')}
}
async function bootCampus(){
 const fromMap=wushanNet.startMode()==='map',origin=initialRide(),shared=wushanNet.share?wushanNet.share():null;
 if(shared){season=shared.season;minutes=shared.minutes}
 if(fromMap){
   if(shared){
     const start=customize.landmarks[nearestLandmark(shared)];
     station=8;recent=start.station;
   }else{
     const start=customize.landmarks[origin-firstLandmark];
     station=8;recent=start.station;season=start.season;minutes=start.minutes;
   }
 }
 await toggle(true);
 if(!mode)return;
 seedFleet();
 if(fromMap)flowState(runningSun);
 else mountRide(origin);
 const debug=arenaView(location.hash);
 if(debug&&renderer){arenaDebug=true;renderer.indoor=1;renderer.arena=debug.under?3:2;view=debug.view;document.body.classList.add('clear');request()}
}
setTimeout(()=>bootCampus().catch(renderFailure),25);
