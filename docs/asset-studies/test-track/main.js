// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {campus} from './campus.js';
import {Vehicle,stops,clamp,R} from './drive.js';
import model from 'bus.glb';

const el=id=>document.getElementById(id);
const {abs,PI,sin,cos,min,max}=Math;
const v=(...a)=>new T.Vector3(...a);
const Y=v(0,1,0),X=v(1,0,0);
const scene=new T.Scene();
const cam=new T.PerspectiveCamera(52,1,.035,255);
const canvas=el('road');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.0;
scene.background=new T.Color(0xbddfee);
scene.fog=new T.Fog(0xd9ecec,45,205);
const hemi=new T.HemisphereLight(0xfffdf2,0xcbb9a1,1.13);
const sun=new T.DirectionalLight(0xffefd3,2.37);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{top:22,bottom:-22,left:-22,right:22,near:2,far:100});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias=.012;sun.shadow.bias=-.00021;
scene.add(hemi,sun,sun.target);
const pm=new T.PMREMGenerator(renderer);
const room=new RoomEnvironment();
scene.environment=pm.fromScene(room,.035).texture;
scene.environmentIntensity=.41;
room.dispose();pm.dispose();
function resize(){
  const w=innerWidth,h=innerHeight;
  cam.aspect=w/h;cam.updateProjectionMatrix();
  renderer.setPixelRatio(min(1.5,devicePixelRatio));renderer.setSize(w,h,false);
}
addEventListener('resize',resize);
resize();campus(scene);

function board(place,i) {
  const sign=new T.Group();
  sign.position.set(Math.sign(place.x)*29.35,.115,place.z-cos(place.a)*4.26);
  sign.rotation.y=place.a-.38;
  scene.add(sign);
  const c=document.createElement('canvas'); c.width=768;c.height=480;
  const g=c.getContext('2d');
  g.fillStyle='#fffcf1';g.fillRect(0,0,768,480);
  g.fillStyle='#0b6e60';g.fillRect(0,0,768,211);
  g.fillStyle='#fffdf2';g.font='bold 104px sans-serif';g.textAlign='center';g.fillText(place.name+'站',384,142);
  g.fillStyle='#d67838';g.fillRect(0,211,188,269);
  g.fillStyle='#fffaf0';g.font='bold 181px sans-serif';g.fillText('4',94,414);
  g.font='bold 65px sans-serif';g.fillStyle='#0a504a';g.fillText('紫荆小巴',475,326);
  g.font='48px sans-serif';g.fillText('试驾环线  →',475,415);
  const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(new T.BoxGeometry(1.51,.944,.052),new T.MeshStandardMaterial({map:tx,roughness:.67}));
  plate.position.y=2.04;sign.add(plate);
  const pole=new T.Mesh(new T.CylinderGeometry(.046,.062,1.68,16),new T.MeshStandardMaterial({color:0x28655e}));
  pole.position.set(0,.84,0);pole.castShadow=true;sign.add(pole);
  const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
  dot.setAttribute('cx',120+place.z*1.25);dot.setAttribute('cy',place.x<0?10:65);dot.setAttribute('r',5.4);
  el('markers').appendChild(dot);
  const outline=new T.Group();outline.position.set(place.x,.028,place.z);
  const mat=new T.MeshBasicMaterial({color:0x38c999,transparent:true,opacity:.83});
  for(const a of [-1,1])for(const b of [-1,1]){
    for(const [x,z,w,d] of [[.94,4.7,.56,.065],[1.22,4.2,.065,1.06]]){
      let line=new T.Mesh(new T.BoxGeometry(w,.006,d),mat);
      line.position.set(a*x,0,b*z);outline.add(line);
    }
  }
  scene.add(outline);
  return {outline,dot};
}
const bays=stops.map(board);
const loader=new GLTFLoader();
async function start(){
  const gltf=await loader.parseAsync(model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength),'');
  const nodes={};
  gltf.scene.traverse(o=>{
    nodes[o.userData.name||o.name]=o;
    if(o.isMesh){
      o.receiveShadow=true;o.castShadow=!o.material.transparent;
      if(o.material.transparent)o.material.depthWrite=false;
    }
  });
  const node=k=>{const o=nodes[k]||nodes[k.replaceAll('.','')];if(!o)throw Error('缺少 '+k);return o};
  const bus=node('Zijing.04'),car=new Vehicle(bus.userData);
  scene.add(gltf.scene);
  const wheels=['FL','FR','RL','RR'].map(k=>node('Hub.'+k)),steer=['FL','FR'].map(k=>node('Steer.'+k));
  const hand=node('SteeringWheel'),base=hand.quaternion.clone(),q=new T.Quaternion();
  const seatCount=bus.userData.passenger_capacity;
  if(seatCount!==17)throw Error('座位版本不一致');
  const seats=Array.from({length:seatCount},(_,i)=>node('Seat.'+String(i+1).padStart(2,'0')));
  const driver=node('Driver');
  const keys=new Set(),riders=[],waiting=stops.map(()=>[]);
  let auto=false,station=0,delivered=0,lastServed=-1,elapsed=0,busy=null;
  let view=2,drag=null,az=0,elev=0,zoom=1,wall=0,hold=0;
  const cameraNames=['跟车','驾驶位','车外','乘客位'];
  const cameraDriver=node('Camera.Driver').position.clone();
  const driverSeat=seats[6];
  const layout=el('layout');
  for(let pos=0;pos<18;pos++){
    const cell=document.createElement('span');
    cell.textContent=pos?String(pos).padStart(2,'0'):'驾';
    cell.className=pos?'free':'pilot';
    layout.appendChild(cell);
  }
  let nextId=0;
  function stock(i){
    while(waiting[i].length<4)waiting[i].push({goal:(i+1+(nextId++%3))%4});
  }
  stops.forEach((_,i)=>stock(i));
  function switchView(i){
    view=i;az=0;elev=0;zoom=1;
    el('cam').textContent='C　'+cameraNames[view];
  }
  function mode(on){
    auto=on;el('auto').classList.toggle('on',on);
    el('auto').textContent=on?'P　接管驾驶':'P　自动驾驶';
    if(on){keys.clear();if(view===2)switchView(0)}
  }
  function boardable(){return !busy&&car.at(stops[station])&&abs(car.v)<.09;}
  function service(){
    if(!boardable())return;
    car.v=0;hold=0;
    const off=riders.filter(r=>r.goal===station);
    const free=seats.filter(s=>!riders.some(r=>r.seat===s&&!off.includes(r)));
    const on=waiting[station].splice(0,min(free.length,4));
    let available=free.slice();
    for(const r of on){
      const prior=on.slice(0,on.indexOf(r));
      // Prefer different aisles to let multiple people board in sequence.
      const seat=available.find(s=>!prior.some(o=>o.seat.userData.row===s.userData.row))||available[0];
      available=available.filter(s=>s!==seat);r.seat=seat;
    }
    const actions=[...off.map(r=>({r,out:true})),...on.map(r=>({r,out:false}))];
    busy={actions,step:0,t:0,board:on.length,exit:off.length};

    startAction();
  }
  function startAction(){
    if(!busy.actions[busy.step]){
      lastServed=station;station=(station+1)%4;busy=null;hold=.65;
      stock((station+2)%4);
    }
  }
  function exchange(dt){
    if(!busy)return;
    busy.t+=dt;
    if(busy.t<.98)return;
    const {r,out}=busy.actions[busy.step];
    if(out){riders.splice(riders.indexOf(r),1);delivered++}else riders.push(r);
    busy.step++;busy.t=0;startAction();
  }
  function syncBus(){
    bus.position.set(car.x,0,car.z);bus.rotation.y=car.a;
    for(let i=0;i<4;i++){
      wheels[i].rotation.x=car.roll[i];if(i<2)steer[i].rotation.y=car.yaw[i];
    }
    hand.quaternion.copy(base).multiply(q.setFromAxisAngle(Y,car.steer*bus.userData.steering_ratio));
    bus.updateMatrixWorld(true);
  }
  function camera(){
    const fov= view===1?77:view===3?73:clamp(45+(1.55-cam.aspect)*17,44,72);
    if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix()}
    if(view===1||view===3){
      const p=view===1?cameraDriver.clone():driverSeat.position.clone().add(v(0,.673,.119));
      cam.position.copy(bus.localToWorld(p));
      const dir=v(sin(az),view===1?-.235+elev:-.405+elev,cos(az)).applyAxisAngle(Y,car.a);
      cam.lookAt(cam.position.clone().add(dir));
    }else{
      const angle=car.a+(view===0?PI+.13:-.96)+az;
      const radius=(view===0?8.6:8.24)*zoom*max(1,.81/cam.aspect);
      const target=bus.localToWorld(v(0,view===0?.95:.86,view===0?1.32:0));
      cam.position.set(car.x+radius*sin(angle),max(.32,(view===0?3.85:2.98)+elev*8)*zoom,car.z+radius*cos(angle));
      cam.lookAt(target);
    }

  }
  function updateUI(){
    const p=stops[station],near=car.at(p),ok=boardable(),kmh=abs(car.v)*3.6;
    el('speed').textContent=Math.round(kmh);
    el('gear').textContent=kmh<.28?'P':car.v>0?'D':'R';
    el('power').style.width=(kmh/40*100)+'%';
    el('count').textContent=riders.length+' / '+seatCount;
    el('delivered').textContent=delivered;
    seats.forEach((seat,index)=>{
      const target=busy&&busy.actions[busy.step].r.seat===seat;
      layout.children[index+1].className=target?'changing':riders.some(r=>r.seat===seat)?'taken':'free';
    });
    el('stop').textContent=p.name;
    el('dist').textContent=(near?0:Math.round(car.distance(p)))+' m';
    el('status').textContent=near?'当前站点':'下一站';
    el('action').disabled=!ok;
    el('action').textContent=busy?'上下客中':'E　上下客';
    el('event').textContent=busy?'下车 '+busy.exit+' 人　上车 '+busy.board+' 人':
        (auto?'自动驾驶':'手动驾驶')+'　·　'+cameraNames[view];
    el('notice').textContent=busy?(busy.actions[busy.step].out?'下车':'上车')+'　·　'+String(1+seats.indexOf(busy.actions[busy.step].r.seat)).padStart(2,'0')+' 号座':wall>0?'已到路缘，倒车调整或按 R 回站':
        near?(ok?(auto?'已停稳，准备接客':'已停稳，按 E 上下客'):'按空格刹车，停稳后按 E'):
        auto?'自动沿模拟环线行驶　·　按 P 接管':'沿外侧车道行驶，进入绿色停车区';
    el('carpoint').setAttribute('cx',120+car.z*1.25);
    el('carpoint').setAttribute('cy',37.5+car.x*27.5/R);
    bays.forEach((b,i)=>{b.outline.visible=i===station;b.dot.setAttribute('fill',i===station?'#efbd43':'#fff9eb')});
  }
  function reset(){
    if(busy)return;
    mode(false);keys.clear();wall=0;
    car.reset(lastServed<0?0:lastServed);syncBus();switchView(2);
  }
  const handles={KeyC:()=>switchView((view+1)%4),KeyP:()=>mode(!auto),KeyE:service,KeyR:reset};
  function down(k){
    if(handles[k])return handles[k]();
    if(!['KeyW','KeyS','KeyA','KeyD','Space'].includes(k))return;
    if(auto)mode(false);
    keys.add(k);if(view===2&&k==='KeyW'&&!busy)switchView(0);
  }
  const arrow={ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowDown:'KeyS',ArrowUp:'KeyW'};
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Space'||arrow[e.code])e.preventDefault();
    if(!e.repeat)down(arrow[e.code]||e.code);
  });
  addEventListener('keyup',e=>keys.delete(arrow[e.code]||e.code));
  addEventListener('blur',()=>keys.clear());
  for(const [id,k] of Object.entries({auto:'KeyP',cam:'KeyC',reset:'KeyR',action:'KeyE'}))el(id).onclick=()=>down(k);
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);down(b.dataset.key)};
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=()=>keys.delete(b.dataset.key);
  }
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,az,elev];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag){az=drag[2]+(e.clientX-drag[0])*.006;elev=clamp(drag[3]+(e.clientY-drag[1])*.002,-.33,.72)}};
  canvas.onpointerup=canvas.onlostpointercapture=()=>drag=null;
  canvas.onwheel=e=>{zoom=clamp(zoom+e.deltaY*.001,.65,1.65)};
  function tick(dt){
    hold=max(0,hold-dt);wall=max(0,wall-dt);
    let input={auto,lock:!!busy||hold>0,drive:+keys.has('KeyW')-keys.has('KeyS'),
               turn:+keys.has('KeyA')-keys.has('KeyD'),brake:keys.has('Space')};
    car.step(dt,input,stops[station]);syncBus();
    if(car.blocked){wall=1.5;if(auto)mode(false)}
    if(auto&&!busy&&boardable()&&abs(car.v)<.01)service();
    exchange(dt);elapsed+=dt;
  }
  function draw(){
    camera();updateUI();
    sun.position.set(car.x-17,32,car.z+16);sun.target.position.copy(bus.position);
    renderer.render(scene,cam);
  }
  let last=performance.now();
  function loop(now){
    let delta=Math.min(.16,(now-last)/1000);last=now;
    while(delta>0){const h=Math.min(delta,1/90);tick(h);delta-=h}
    draw();requestAnimationFrame(loop);
  }
  switchView(2);syncBus();draw();el('load').hidden=true;
  if(location.hash==='#test'){
    window.rideTest={advance(seconds){for(let i=0;i<Math.round(seconds*60);i++)tick(1/60);draw();
      return {name:stops[station].name,speed:car.v,steer:car.steer,roll:wheels[0].rotation.x,
        wheel:steer[0].rotation.y,passengers:riders.length,delivered,view,auto,busy:!!busy,
        seatCount,driverMount:driver.name,xyz:bus.position.toArray(),draws:renderer.info.render.calls}},
      view(i){switchView(i);draw()}};
  }else requestAnimationFrame(loop);
}
start().catch(e=>{console.error(e);el('load').textContent='无法启动试驾　'+e.message});
