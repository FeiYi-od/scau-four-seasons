/* SPDX-License-Identifier: GPL-3.0-only */
import {setupAccess,animateAccess,panelOpen,clearFocus,details} from './access.js';
import {parkingReplay} from './parking.mjs';
import {views} from './views.mjs';
let detail=null;
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const $=id=>document.getElementById(id), buttons=[...document.querySelectorAll('.thumb')];
const shapes={
 car:'M3 9 5.5 4.5h13L21 9m-18 0h18l1 3v6H2v-6ZM4 18v2h3v-2m10 0v2h3v-2M5 13h3m8 0h3',
 paving:'M3 3H21V21H3ZM3 9H21M3 15H21M9 3V21M15 3V21',
 gate:'M3 21V7H7V21ZM17 21V7H21V21ZM7 9L11 10V17L7 18ZM17 9L13 10V17L17 18ZM2 4H22',
 rack:'M4 3V21M20 3V21M4 6H20M4 13H20M4 19H20M7 13V9H12V13M14 19V16H18V19',
 cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
 photo:'M3 4H21V20H3ZM3 17l6-6 4 4 2.5-2.5L21 18M15.5 8a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0',
 info:'M2.5 12a9.5 9.5 0 1 0 19 0 9.5 9.5 0 1 0-19 0M12 11v6M12 7.5v.3',
 full:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
 inward:'M9 3v6H3M15 3v6h6M15 21v-6h6M9 21v-6H3',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.6 1.6M18.4 18.4L20 20M4 20l1.6-1.6M18.4 5.6 20 4',
 moon:'M20.9 14.4A9.5 9.5 0 0 1 9.4 3.1a9.4 9.4 0 1 0 11.5 11.3Z',
 layers:'M12 2 2 7.5 12 13 22 7.5ZM2 12l10 5.5L22 12M2 16.5 12 22l10-5.5',
 rotate:'M18 16c6-2 6-7-1-9-2.5-.8-8-.8-11 0-8 2-5.3 9 5.5 10M8 13l4 4-4 4M12 3v7',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',close:'M5 5l14 14M19 5 5 19',
 home:'M4 10A8.5 8.5 0 1 1 6 18M4 4v6h6',
 quiet:'M2 4l20 16M7.5 6.5A11 11 0 0 1 12 5c6 0 10 7 10 7s-1 2-3.5 4M15.5 18.5A12 12 0 0 1 12 19C6 19 2 12 2 12s1-2 3-3.8M9.3 10a3.4 3.4 0 0 0 5 4.6',
 download:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
 mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0ZM12 6v4'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+shapes[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
const press=(e,v)=>e.setAttribute('aria-pressed',String(v)), click=(id,f)=>$(id).addEventListener('click',f);
const canvas=$('canvas'),view=$('view'),image=$('picture'),photoBox=$('photobox');
let idx=0, photos=false, night=false, isolated=false, spinning=false, ready=false, manual=false, autoT=0;
let camera,controls,renderer,scene,sun,hemi,groups=[],stand,plinth,lights=[],materials=new Set(),frame=0,transition;
let tipTimer,modelURL;
const V=(...v)=>new T.Vector3(...v),bound=T.MathUtils.clamp;
const parked=[];
let demo,driving=false,elapsed=0,lastTick=null;
const replay=$('replay');
function resetRun(){
 driving=false;elapsed=0;lastTick=null;
 if(demo)demo.root.visible=false;
 replay.dataset.state="idle";replay.querySelector("span").textContent="演示入库";press(replay,false);
 schedule()
}
click('replay',async()=>{
 if(!ready||photos)return;
 if(driving||demo?.root.visible){resetRun();return}
 replay.disabled=true;
 try{
   if(!demo)demo=await parkingReplay(bytes('driverCar'),scene);
   if(photos)return;
   showParked=true;panelOpen(false);choose(4,false);syncParking();
   demo.root.visible=true;demo.update(0);driving=true;elapsed=0;lastTick=null;
   replay.dataset.state="moving";press(replay,true);
   replay.querySelector("span").textContent="停止演示";
   tip("云起 S5 · 从校道右转，驶入南排空位",2200);schedule()
 }catch(err){console.error(err);tip("入库演示未能载入");replay.hidden=true}
 finally{replay.disabled=false}
});
document.addEventListener('visibilitychange',()=>{lastTick=null;if(driving)schedule()});
let showParked=true;
// Match vehicle mounts only. Blender preserves original names in userData,
// while Three.js may strip the dot during animation-track sanitisation.
function findParked(root){
 root.traverse(o=>{
   if([o.userData.name,o.name].some(name=>/^Parked\.?\d{2}$/.test(name)))parked.push(o)
 });
 $('parkingCount').textContent=parked.length+' 辆';
 $('parked').dataset.count=String(parked.length);
 $('parked').hidden=!parked.length;
 syncParking()
}
function syncParking(){
 const visible=showParked&&!isolated,button=$('parked');
 if(!visible)resetRun();
 for(const mount of parked)mount.visible=visible;
 button.disabled=isolated;
 button.title=isolated?'退出只看建筑后可切换车辆':(visible?'隐藏':'显示')+parked.length+' 辆展示车辆 (V)';
 button.setAttribute('aria-label',button.title);
 press(button,visible);button.querySelector('span').textContent=visible?'隐藏车辆':'显示车辆';
 if(renderer)renderer.shadowMap.needsUpdate=true;
 schedule()
}
click('parked',()=>{
 if(!ready||photos||isolated||!parked.length)return;
 showParked=!showParked;syncParking();
 tip(showParked?'已显示停车场车辆':'已隐藏停车场车辆',1200)
});
function tip(msg,delay=2300){clearTimeout(tipTimer);$('tip').textContent=msg;$('tip').hidden=false;tipTimer=setTimeout(()=>$('tip').hidden=true,delay)}
function controlsText(){
 $('hint').innerHTML=photos?'<span>双击放大　·　拖动查看　·　← → 切换</span><span class="mobile">双指缩放　·　左右滑动切图</span>':
 '<span>'+icon('mouse')+'拖动旋转</span><span>右键平移</span><span>滚轮缩放</span><span>点击门扇开关</span><span class="mobile">拖动旋转　·　双指缩放　·　点门开关</span>';
}
function drawLabels(){
 $('capnum').textContent=detail?'近景':'0'+(idx+1)+'　/　0'+views.length;
 $('captionTitle').textContent=(detail||views[idx])[0];
 $('desc').textContent=photos?'高清渲染图':(detail||views[idx])[1];
 buttons.forEach((e,i)=>press(e,!detail&&i===idx));
 press($('photos'),photos);press($('model'),!photos);
 press($('day'),!night);press($('night'),night);press($('isolate'),isolated);
 press($('rotate'),spinning);
 $('rotate').setAttribute('aria-label',spinning?'停止环绕':'自动环绕');
}
function bytes(id){
 let el=$(id);if(!el)return;
 const str=atob(el.textContent.trim()),a=new Uint8Array(str.length);
 for(let i=0;i<a.length;i++)a[i]=str.charCodeAt(i);
 el.remove();return a
}
let scale=1,tx=0,ty=0,dragPts=new Map(),startTouch,lastDist=1,lastTap=0;
const urls=[];
function photoURL(i){
 return urls[i]||(urls[i]=URL.createObjectURL(new Blob([bytes('photo'+(i+1))],{type:'image/jpeg'})));
}
// Each JPEG appears exactly once in the single-file viewer.
buttons.forEach((button,i)=>button.querySelector('img').src=photoURL(i));
$('loading').style.backgroundImage='url('+photoURL(0)+')';
image.onload=()=>{
 if(!photos)return;
 $('desc').textContent='渲染图 · '+image.naturalWidth+' × '+image.naturalHeight;
 transformImg()
};
function showPhoto(){
 image.src=photoURL(idx);
 image.alt=views[idx][0]+' · 东门高清渲染';$('save').href=image.src;
 $('save').download='East-Gate-0'+(idx+1)+'.jpg';resetImg();
}
function transformImg(){
 const w=photoBox.clientWidth,h=photoBox.clientHeight,ratio=image.naturalWidth/image.naturalHeight||16/9,
       a=Math.min(w,ratio*h),b=a/ratio;
 const dx=Math.max((scale*a-w)*.5,0),dy=Math.max((scale*b-h)*.5,0);
 tx=bound(tx,-dx,dx);ty=bound(ty,-dy,dy);
 image.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
 photoBox.style.cursor=scale<=1?'zoom-in':'grab'
}
function resetImg(){tx=ty=0;scale=1;transformImg()}
function zoomImg(mult,x,y){
 const box=photoBox.getBoundingClientRect(),k=bound(scale*mult,1,8)/scale;
 const cx=(x??box.left+box.width/2)-box.left-box.width/2,cy=(y??box.top+box.height/2)-box.top-box.height/2;
 tx=(tx-cx)*k+cx;ty=(ty-cy)*k+cy;scale*=k;transformImg()
}
photoBox.addEventListener('wheel',e=>{e.preventDefault();zoomImg(Math.exp(-e.deltaY*.0016),e.clientX,e.clientY)},{passive:false});
function span(){const [a,b]=Array.from(dragPts.values());return Math.hypot(a[0]-b[0],a[1]-b[1])||1}
photoBox.onpointerdown=e=>{
 photoBox.setPointerCapture(e.pointerId);dragPts.set(e.pointerId,[e.clientX,e.clientY]);
 if(dragPts.size===1)startTouch=[e.clientX,e.clientY,Date.now()];
 if(dragPts.size===2){lastDist=span();startTouch=null}
};
photoBox.onpointermove=e=>{
 const q=dragPts.get(e.pointerId);if(!q)return;
 dragPts.set(e.pointerId,[e.clientX,e.clientY]);
 if(dragPts.size>1){const d=span(),[a,b]=Array.from(dragPts.values());zoomImg(d/lastDist,(a[0]+b[0])/2,(a[1]+b[1])/2);lastDist=d}
 else if(scale>1){tx+=e.clientX-q[0];ty+=e.clientY-q[1];transformImg()}
};
photoBox.onpointerup=e=>{
 dragPts.delete(e.pointerId);if(!startTouch)return;
 const dx=e.clientX-startTouch[0],dy=e.clientY-startTouch[1],ts=Date.now();
 if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4&&scale<=1)choose(idx+(dx<0?1:-1));
 else if(Math.hypot(dx,dy)<8&&ts-startTouch[2]<440){
   if(ts-lastTap<335){if(scale>1)resetImg();else zoomImg(2.6,e.clientX,e.clientY);lastTap=0}
   else lastTap=ts
 }
 startTouch=null
};
photoBox.onpointercancel=e=>{dragPts.delete(e.pointerId);startTouch=null};
function schedule(){if(!frame&&ready&&!photos&&!document.hidden)frame=requestAnimationFrame(renderFrame)}
function renderFrame(t){
 frame=0;if(photos||!ready||document.hidden)return;
 if(transition){
    const v=transition,dx=bound((t-v.t)/680,0,1),a=dx*dx*(3-2*dx);
    const r=v.from.clone();r.radius=T.MathUtils.lerp(r.radius,v.to.radius,a);r.theta+=v.angle*a;r.phi=T.MathUtils.lerp(r.phi,v.to.phi,a);
    controls.target.lerpVectors(v.focus,v.target,a);
    camera.position.setFromSpherical(r).add(controls.target);
    camera.fov=T.MathUtils.lerp(v.lens,v.fov,a);camera.updateProjectionMatrix();controls.update();
    if(dx===1)transition=null;
    schedule()
 }else if(spinning){
    controls.update(Math.min((t-autoT)/1000,.05));autoT=t;schedule();
 }
 $('needle').style.transform='rotate('+((controls.getAzimuthalAngle()+.02316)*180/Math.PI)+'deg)';
 if(driving){
   if(lastTick!==null)elapsed+=Math.max(0,(t-lastTick)*.001);
   lastTick=t;
   if(demo.update(elapsed)){
     driving=false;replay.dataset.state="parked";replay.querySelector("span").textContent="移走演示车";
     tip("已停入南排第 7 位",1600)
   }else schedule()
 }
 animateAccess(t);renderer.render(scene,camera);
 if($('loading').hidden===false){$('loading').hidden=true;document.body.dataset.ready='true'}
}
function spin(on){
 spinning=!!on;
 if(controls)controls.autoRotate=spinning;
 drawLabels();if(spinning){autoT=performance.now();manual=true;schedule()}
}
function stopMotion(){transition=null;if(spinning)spin(false)}
function pose(animate){
 if(!ready)return;
 const def=detail||views[idx],target=V(...def[3]),p=V(...def[2]),look=p.sub(target);
 let ratio=camera.aspect;
 let distFactor=bound(Math.pow(1.54/ratio,.80),1,2.35);
 if(def===views[1]||def===views[2])distFactor=Math.min(distFactor,1.52);
 if(!detail&&isolated&&idx===0)distFactor*=.87;
 if(!detail&&ratio<1.15&&idx===0)target.set(6.1,2.1,-.2);
 look.multiplyScalar(distFactor);
 const fov=def[4]+(ratio<.8?(def===views[1]||def===views[2]?11:4):0);
 const corrected=look.add(target);
 if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches){
   transition=null;camera.position.copy(corrected);controls.target.copy(target);camera.fov=fov;camera.updateProjectionMatrix();controls.update()
 }else{
    let from=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    let to=new T.Spherical().setFromVector3(corrected.clone().sub(target));
    const theta=to.theta-from.theta;
    transition={t:performance.now(),from,to,focus:controls.target.clone(),target,lens:camera.fov,fov,angle:Math.atan2(Math.sin(theta),Math.cos(theta))}
 }
 schedule()
}
function choose(n,animate=true){
 stopMotion();manual=false;detail=null;clearFocus();
 idx=(n+views.length)%views.length;
 if(idx>=3&&isolated&&ready)$('isolate').click();
 if(photos)showPhoto();
 if(ready){lightScene();pose(animate&&!photos)}
 drawLabels();
}
function mode(v){
 if(!v&&$('model').disabled){tip('此设备未开启 WebGL 2，可查看高清图集');return}
 if(v===photos)return;
 if(v)resetRun();
 stopMotion();if(v){if(detail)idx=detail===details.walk?1:detail===details.cycle||detail===details.rack||detail===details.hump?2:0;panelOpen(false);if(detail){detail=null;clearFocus();manual=false}}photos=v;
 document.body.classList.toggle('photos',v);
 $('loading').hidden=v||ready;
 if(v)showPhoto();
 else {resize();if(ready)lightScene();schedule()}
 drawLabels();controlsText();
}
function zoom(k){
 if(photos){zoomImg(k);return}
 if(!ready)return;stopMotion();manual=true;
 const diff=camera.position.clone().sub(controls.target);
 camera.position.copy(controls.target).add(diff.setLength(bound(diff.length()/k,controls.minDistance,controls.maxDistance)));
 controls.update();schedule()
}
function resize(){
 if(photos){transformImg();return}
 if(!ready)return;
 const w=view.clientWidth,h=view.clientHeight;if(!h||!w)return;
 const dpr=Math.min(window.devicePixelRatio,Math.sqrt(3700000/(w*h)),2);
 renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);camera.aspect=w/h;
 if(w>800&&h>545&&!$('gates').hidden&&!document.body.classList.contains('quiet'))camera.setViewOffset(w,h,-143,0,w,h);
 else camera.clearViewOffset();
 camera.updateProjectionMatrix();
 if(!manual)pose(false);schedule()
}
function lighting(v){night=v;if(!photos&&ready)lightScene();drawLabels()}
function lightScene(){
 if(!ready)return;
 scene.background.set(isolated?(night?0x24333f:0xe1e8e5):(night?0x414e69:0xc4dff0));
 scene.fog.color.set(isolated?(night?0x24333f:0xe1e8e5):(night?0x566280:0xd5e4e7));
 scene.fog.near=isolated?22:46;scene.fog.far=isolated?95:(night?140:250);
 sun.intensity=night?.24:2.36;
 sun.color.set(night?0xc5dbff:0xfff2da);
 hemi.intensity=night?.62:.98;
 hemi.color.set(night?0x8ba9e6:0xe2efff);
 hemi.groundColor.set(night?0x7e86a3:0xf2e5d6);
 scene.environmentIntensity=night?.21:.32;
 for(const [l,v] of lights)l.intensity=night?v:(l.name==='inside'?2.1:0);
 for(const m of materials){
    if(m.name.startsWith('glow_')){
       const signal=/stop|go/.test(m.name);
       m.emissiveIntensity=signal?1.3:(night?2.1:.16)
    }
 }
 stand.material.color.set(night?0x50596a:0xc6d2cf);
 schedule()
}
function batchPlants(group){
 group.updateWorldMatrix(true,true);
 const inverse=group.matrixWorld.clone().invert(),by=new Map();
 group.traverse(o=>{
  if(!o.isMesh||Array.isArray(o.material))return;
  for(let p=o.parent;p&&p!==group;p=p.parent)if(parked.includes(p))return;
  const id=o.geometry.uuid+'/'+o.material.uuid;
  if(!by.has(id))by.set(id,[]);by.get(id).push(o);
 });
 for(const list of by.values()){
   if(list.length<2)continue;
   const o=list[0],batch=new T.InstancedMesh(o.geometry,o.material,list.length);
   list.forEach((m,i)=>{batch.setMatrixAt(i,new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld));m.removeFromParent()});
   batch.computeBoundingSphere();group.add(batch)
 }
}
function setup(root){
 scene=new T.Scene();scene.background=new T.Color(0xc4dff0);scene.fog=new T.Fog(0xd5e4e7,34,160);
 camera=new T.PerspectiveCamera(42,1,.065,440);
 renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
 scene.environment=pmrem.fromScene(room,.04).texture;room.dispose();pmrem.dispose();
 scene.add(root);groups=[1,2,3,4].map(n=>root.children.find(g=>g.userData.name==='East-Gate.0'+n||g.name==='East-Gate0'+n));
 if(groups.some(x=>!x))throw Error('东门分组不完整');
 findParked(root);
 batchPlants(groups[2]);
 groups.forEach((g,i)=>g.traverse(o=>{
  if(!o.isMesh)return;
  o.castShadow=i!==3;o.receiveShadow=true;
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(m.name.startsWith('glass_e_pane'))o.castShadow=false;
    if(materials.has(m))continue;materials.add(m);
    if(m.name.startsWith('glass_e_pane')){
      m.transparent=true;m.opacity=m.name.includes('pane3')?.24:.43;m.depthWrite=false;m.forceSinglePass=true;
      m.roughness=.14;m.metalness=.48;m.envMapIntensity=1.4
    }
    if(m.name==='e_plaza'){
      for(const tex of [m.map,m.normalMap])if(tex){tex.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());tex.needsUpdate=true}
    }
    if(m.name.includes('glass_e_blue')){m.metalness=.25;m.roughness=.38}
    if(m.name.startsWith('glow_')&&!/stop|go/.test(m.name))m.emissive.set(0xffdba0);
  }
 }));
 for(const mount of parked)mount.traverse(o=>{
   if(o.isMesh){o.castShadow=true;o.receiveShadow=true}
 });
 stand=new T.Mesh(new T.PlaneGeometry(550,550),new T.MeshStandardMaterial({color:0xe9eee8,roughness:1}));
 stand.rotation.x=-Math.PI/2;stand.position.y=-.006;stand.receiveShadow=true;stand.visible=false;scene.add(stand);
 // The detached GLB expects the gatehouse and turnstiles on a 13 cm plaza.
 plinth=new T.Mesh(new T.BoxGeometry(9.1,.132,12.98),new T.MeshStandardMaterial({color:0xc3cac3,roughness:.83}));
 plinth.position.set(9.04,.063,2.2);plinth.castShadow=plinth.receiveShadow=true;plinth.visible=false;scene.add(plinth);
 const surface=document.createElement('canvas');surface.width=surface.height=128;
 const ctx=surface.getContext('2d'),fill=ctx.createRadialGradient(64,64,5,64,64,64);
 fill.addColorStop(0,'rgba(0,0,0,.45)');fill.addColorStop(.66,'rgba(0,0,0,.3)');fill.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=fill;ctx.fillRect(0,0,128,128);
 const ao=new T.CanvasTexture(surface);
 function shadow(x,z,w,d,y=.142){
   const mesh=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:ao,color:0x101918,opacity:.82,depthWrite:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
   mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);scene.add(mesh);return mesh
 }
 for(const mount of parked){
   const contact=shadow(0,0,5.97,3.08,.009);mount.add(contact);
   for(const x of [-1.39,1.39])for(const z of [-.8,.8]){
     const tyre=shadow(x,z,.98,.65,.0095);
     mount.add(tyre)
   }
 }
 shadow(10.26,.1,8.3,10.1);
 for(const z of [-1.2,.4,2.1])shadow(10.26,z,7.73,4.8);
 for(const x of [5.09,6.22,7.39])shadow(x,1.41,1.45,3.2);
 shadow(10.28,6.58,3.72,1.65);shadow(.23,1,1.8,2.3,.037);

 hemi=new T.HemisphereLight(0xe2efff,0xfff0dc,1.5);scene.add(hemi);
 sun=new T.DirectionalLight(0xfff2da,2.8);sun.position.set(-55,54,-24);sun.target.position.set(-11,0,-10);
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-39,right:39,top:39,bottom:-39,near:.3,far:132});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.023;sun.shadow.bias=-.00012;scene.add(sun,sun.target);
 function lamp(pos,intensity,reach,inside=false){
   const l=new T.PointLight(inside?0xffdbac:0xffcc89,0,reach,1.65);
   l.position.set(...pos);l.name=inside?'inside':'area';lights.push([l,intensity]);scene.add(l)
 }
 lamp([10.24,2.39,5.87],15,7);lamp([6.35,2.43,.28],14,7);
 lamp([10.22,2.85,-.25],21,8,true);lamp([10.1,3.07,5.3],10,9);
 lamp([-5.5,6.73,-10.1],64,16);lamp([8.7,6.59,10.3],63,16);
 controls=new OrbitControls(camera,canvas);
 Object.assign(controls,{autoRotateSpeed:.75,enableDamping:false,minDistance:1,maxDistance:128,maxPolarAngle:Math.PI/2-.012,minPolarAngle:.013,zoomSpeed:1,rotateSpeed:.64,panSpeed:.68});
 controls.addEventListener('start',()=>{stopMotion();manual=true});
 controls.addEventListener('change',()=>{
   if(controls.target.y<.15||controls.target.y>16)controls.target.y=bound(controls.target.y,.15,16);
   schedule()
 });
 setupAccess(groups[0],camera,canvas,schedule,(key,angle)=>{
   stopMotion();manual=false;
   if((key==='arrows'||key==='pavers')&&isolated)$('isolate').click();
   detail=angle;pose(true);drawLabels()
 },tip,()=>renderer.shadowMap.needsUpdate=true,resize);
 ready=true;lightScene();resize();drawLabels();
 if(photos){$('loading').hidden=true;document.body.dataset.ready='true';manual=false}
}
function quiet(v){document.body.classList.toggle('quiet',v);$('restore').hidden=!v;requestAnimationFrame(resize)}
async function fullscreen(){
 try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}
 catch{quiet(true);tip('已隐藏界面，按 H 恢复')}
}
document.addEventListener('fullscreenchange',()=>{
 const f=!!document.fullscreenElement;
 $('full').innerHTML=icon(f?'inward':'full')+'<span>'+(f?'退出全屏':'全屏')+'</span>';
 $('full').setAttribute('aria-label',f?'退出全屏':'全屏');resize()
});
click('full',fullscreen);click('quiet',()=>quiet(true));click('restore',()=>quiet(false));
click('about',()=>{spin(false);$('info').showModal()});click('close',()=>$('info').close());
$('info').addEventListener('click',e=>{if(e.target===$('info')&&!e.target.matches(':hover'))$('info').close()});
click('day',()=>lighting(false));click('night',()=>lighting(true));
click('photos',()=>mode(true));click('model',()=>mode(false));
click('prev',()=>choose(idx-1));click('next',()=>choose(idx+1));buttons.forEach((e,i)=>e.onclick=()=>choose(i));
click('plus',()=>zoom(1.3));click('minus',()=>zoom(1/1.3));
click('home',()=>{if(photos){resetImg();return}stopMotion();manual=false;detail=null;clearFocus();drawLabels();pose(true)});
click('rotate',()=>{if(ready){transition=null;spin(!spinning)}});
click('isolate',()=>{
 if(!ready)return;
 if(!isolated&&(idx>=3||detail===details.arrows||detail===details.pavers))choose(0);
 isolated=!isolated;stand.visible=plinth.visible=isolated;groups.slice(1).forEach(g=>g.visible=!isolated);syncParking();
 renderer.shadowMap.needsUpdate=true;lightScene();drawLabels();
});
document.addEventListener('visibilitychange',()=>schedule());
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||$('info').open)return;
 const key=e.key.toLowerCase();
 if(/^[1-6]$/.test(key))choose(+key-1);
 else if(key==='arrowleft')choose(idx-1);else if(key==='arrowright')choose(idx+1);
 else if(key==='+'||key==='=')zoom(1.3);else if(key==='-')zoom(1/1.3);
 else if(key==='v'&&!photos)$('parked').click();
 else if(key==='r')$('home').click();else if(key==='f')fullscreen();
 else if(key==='h')quiet(!document.body.classList.contains('quiet'));
 else if(key==='escape'){panelOpen(false);quiet(false);spin(false);if(photos)resetImg()}
});
new ResizeObserver(resize).observe(view);
function fallback(msg){
 ready=false;$('model').disabled=true;$('model').style.opacity='.45';$('model').title='3D 不可用';
 $('loading').hidden=true;mode(true);tip(msg,5500);document.body.dataset.ready='gallery'
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback('3D 显示已中断，已切换至高清图集')});
async function init(){
 controlsText();drawLabels();
 const content=bytes('glb');
 const file=new Blob([content]);
 const stream=file.stream().pipeThrough(new DecompressionStream('gzip'));
 const raw=await new Response(stream).arrayBuffer();
 modelURL=URL.createObjectURL(new Blob([raw],{type:'model/gltf-binary'}));$('download').href=modelURL;
 if(!window.WebGL2RenderingContext){
    fallback('此设备未开启 WebGL 2，已切换至高清图集');return
 }
 $('progress').textContent='正在准备树木、光照与建筑';
 const gltf=await new GLTFLoader().parseAsync(raw,'');setup(gltf.scene);
}
requestAnimationFrame(()=>init().catch(err=>{console.error(err);fallback('暂时无法显示 3D，已打开高清图集')}));
