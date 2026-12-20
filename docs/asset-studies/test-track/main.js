// SPDX-License-Identifier: GPL-3.0-only
import {makeDriver} from './driver.js';
import {radioControls} from './radio.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {campus} from './campus.js';
import {Vehicle,ShuttleService,stops,baysPerSide,clamp,R} from './drive.js';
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
resize();campus(scene,baysPerSide);

function board(place,i) {
  const sign=new T.Group();
  sign.position.set(Math.sign(place.x)*29.35,.115,place.z-cos(place.a)*2.53);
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
  g.font='48px sans-serif';g.fillText(place.terminal?'端点 · 可停放':'中途 · 上下客',475,415);
  const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(new T.BoxGeometry(1.51,.944,.052),new T.MeshStandardMaterial({map:tx,roughness:.67}));
  plate.position.y=2.04;sign.add(plate);
  const pole=new T.Mesh(new T.CylinderGeometry(.046,.062,1.68,16),new T.MeshStandardMaterial({color:0x28655e}));
  pole.position.set(0,.84,-.09);pole.castShadow=true;sign.add(pole);
  const dot=document.createElementNS('http://www.w3.org/2000/svg',place.terminal?'rect':'circle');
  const x=120+place.z*1.25,y=place.x<0?10:65;
  const attrs=place.terminal?{x:x-7,y:y-7,width:14,height:14,rx:2}:{cx:x,cy:y,r:5.4};
  for(const [k,v] of Object.entries(attrs))dot.setAttribute(k,v);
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
  if(seatCount!==16)throw Error('座位版本不一致');
  const seats=Array.from({length:seatCount},(_,i)=>node('Seat.'+String(i+1).padStart(2,'0')));
  const driver=node('Driver'),updateDriver=makeDriver(bus,node);
  await updateDriver.ready;
  const keys=new Set(),run=new ShuttleService(car,seats);
  let auto=false,view=2,drag=null,az=0,elev=0,zoom=1,wall=0;
  const radio=radioControls({node,run,canvas,cam,el,view:()=>view});
  const cameraNames=['跟车','驾驶位','车外','乘客位','副驾','手咪','安全带','驾驶侧'];
  const cameraDriver=node('Camera.Driver').position.clone().add(v(0,0,.045));
  const layout=el('layout');
  const entries=Array.from({length:6},(_,i)=>node('Entry.0'+(i+1)));
  const belts=[driver,...seats].map((anchor,pos)=>{
    const {row,entry,rear_facing}=anchor.userData;
    if(!entries[row-1]||entry!=='Entry.0'+row||!!rear_facing!==(pos>=14))throw Error('座位挂点不匹配 '+pos);
    const id=String(pos).padStart(2,'0');
    const open=node('Belt.'+id+'.Open'),closed=node('Belt.'+id+'.Closed');
    // Closed groups are exported at near-zero scale so generic GLB viewers show an empty bus.
    closed.scale.setScalar(1);closed.visible=false;
    const cell=document.createElement('button');
    cell.onclick=()=>{
      if(!pos)return buckle();
      if(!run.togglePassengerBelt(anchor))return;
      keys.clear();if(!run.secured)mode(false);
    };
    cell.textContent=pos?id:'驾';
    cell.style.gridColumn=row;
    cell.style.gridRow=2-Math.sign(anchor.position.x);
    layout.appendChild(cell);
    const label=(pos?id+' 号座':'驾驶位')+' · 第 '+row+' 排 · '+(rear_facing?'朝后':'朝前');
    return {anchor,open,closed,cell,label};
  });
  // The engine's seated student has a raised thigh. Ease the centre of the
  // webbing over the lap, preserving the rigid tongue, reel and stitching.
  belts[0].closed.traverse(part=>{
    if(!part.isMesh||!/^seat_(thread|webbing)/.test(part.material.name))return;
    const g=part.geometry=part.geometry.clone();
    const p=g.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const gap=T.MathUtils.smoothstep(p.getZ(i),.071,.146);
      p.setY(i,p.getY(i)+.042*gap);
      p.setZ(i,p.getZ(i)+.009*gap);
    }
    g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
  });
  function updateBelts(){
    belts.forEach(({anchor,open,closed,cell,label},pos)=>{
      const rider=pos&&run.riders.find(r=>r.seat===anchor);
      const occupied=pos?!!rider:!run.parked;
      const belted=occupied&&(pos?rider.belted:run.driverBelt);
      open.visible=!belted;closed.visible=belted;
      const style=!occupied?'free':belted?'taken':'unbelted';
      cell.disabled=!occupied||!run.canToggleBelt||!!(pos&&run.busy);
      if(cell.className===style)return;
      cell.setAttribute('aria-pressed',String(belted));
      cell.className=style;
      cell.title=label+' · '+(!occupied?'空位':belted?'已系安全带':'未系安全带');
      cell.setAttribute('aria-label',cell.title);
      if(occupied)cell.title+=' · 停稳后点击切换';
      if(!pos)cell.textContent=occupied?'驾':'空';
    });
  }
  function switchView(i){
    view=i;az=0;elev=0;zoom=1;
    el('cam').textContent='C　'+cameraNames[view];
  }
  function mode(on){
    if(on&&(!run.secured||run.parked))return;
    auto=on;el('auto').classList.toggle('on',on);
    el('auto').textContent=on?'P　接管驾驶':'P　自动驾驶';
    if(on){keys.clear();if(view===2)switchView(0)}
  }
  function parking(){
    if(!run.toggleParking())return;
    keys.clear();mode(false);
    if(run.parked)switchView(2);
  }
  function buckle(){
    if(!run.toggleBelt())return;
    keys.clear();
    if(!run.driverBelt)mode(false);
  }
  function syncBus(){
    bus.position.set(car.x,0,car.z);bus.rotation.y=car.a;
    for(let i=0;i<4;i++){
      wheels[i].rotation.x=car.roll[i];if(i<2)steer[i].rotation.y=car.yaw[i];
    }
    hand.quaternion.copy(base).multiply(q.setFromAxisAngle(Y,car.steer*bus.userData.steering_ratio));
    bus.updateMatrixWorld(true);
  }
  const handset=node('Radio.Handset');
  function camera(){
    const fov= view===7?clamp(68*zoom,31,83):view===5?clamp(33*zoom,24,48):view===6?clamp(64*zoom,50,81):view===1?83:view>=3?73:clamp(45+(1.55-cam.aspect)*17,44,72);
    const near=view===1?.135:.035;
    if(cam.fov!==fov||cam.near!==near){cam.fov=fov;cam.near=near;cam.updateProjectionMatrix()}
    if(view===7){
      const target=v(.395,1.245,1.79);
      const offset=v(-1.04,.17,.507).applyAxisAngle(Y,az);offset.y+=elev*.8;
      cam.position.copy(bus.localToWorld(target.clone().add(offset)));
      cam.lookAt(bus.localToWorld(target));
    }else if(view===5||view===6){
      const mic=view===5;
      const lift=mic?Math.min(1,Math.max(0,(handset.position.y-.9385)/.4695)):0;
      const target=mic?handset.position.clone():v(.05,.865,1.645);
      const offset=mic?v(.052,.31,-.257).lerp(v(.025,.113,-.285),lift):v(.04,.66,.46);
      offset.applyAxisAngle(Y,az);offset.y+=elev*.36;
      cam.position.copy(bus.localToWorld(target.clone().add(offset)));
      cam.lookAt(bus.localToWorld(target));
    }else if(view===1||view>=3){
      const p=view===1?cameraDriver.clone():seats[view===4?0:5].position.clone().add(v(0,.673,.119));
      cam.position.copy(bus.localToWorld(p));
      const pitch=view===1?-.36:view===4?-.47:-.545;
      const yaw=view===1?az-.11:az;
      const dir=v(sin(yaw),pitch+elev,cos(yaw)).applyAxisAngle(Y,car.a);
      cam.lookAt(cam.position.clone().add(dir));
    }else{
      const angle=car.a+(view===0?PI+.13:-.96)+az;
      const radius=(view===0?8.6:8.24)*zoom*max(1,.81/cam.aspect);
      const target=bus.localToWorld(v(0,view===0?.95:.86,view===0?1.32:0));
      cam.position.set(car.x+radius*sin(angle),max(.32,(view===0?3.85:2.98)+elev*8)*zoom,car.z+radius*cos(angle));
      if(view===2&&innerWidth>=1000){
        // Leave room for the passenger diagram without changing the orbit pivot.
        const shift=v(cos(angle),0,-sin(angle)).multiplyScalar(.59*zoom);
        cam.position.add(shift);target.add(shift);
      }
      cam.lookAt(target);
    }

  }
  function updateUI(){
    const {stop:p,busy,parked,riders,station,delivered,hold,driverBelt}=run;
    const near=car.at(p),ok=run.boardable,kmh=abs(car.v)*3.6;
    const action=busy?.actions[busy.step],alighting=busy&&busy.t<busy.dwell;
    const layover=near&&p.terminal&&hold>0;
    el('speed').textContent=Math.round(kmh);
    el('gear').textContent=parked?'P':kmh<.28?'N':car.v>0?'D':'R';
    el('power').style.width=(kmh/40*100)+'%';
    el('count').textContent=riders.length+' / '+seatCount;
    el('delivered').textContent=delivered;
    updateBelts();
    el('stop').textContent=p.name;
    el('dist').textContent=(near?0:Math.round(car.distance(p)))+' m';
    el('status').textContent=(near?'当前站点':'下一站')+(p.terminal?' · 端点':' · 中途站');
    el('action').disabled=!ok;
    el('action').textContent=busy?(alighting?'下车中':'上车中'):'E　上下客';
    el('park').disabled=!parked&&!run.canPark;
    el('park').textContent=parked?'F　返回驾驶':'F　离车停放';
    el('park').classList.toggle('on',parked);
    el('reset').disabled=parked||!!busy;
    el('auto').disabled=parked||(!auto&&!run.secured);
    el('radio').disabled=parked;
    el('belt').disabled=!run.canToggleBelt;
    el('belt').textContent=driverBelt?'B　解开安全带':'B　系上安全带';
    el('belt').classList.toggle('on',driverBelt);
    el('belt').setAttribute('aria-pressed',String(driverBelt));
    el('event').textContent=parked?'无人停放':busy?'下车 '+busy.exit+' 人　上车 '+busy.board+' 人':
        (auto?'自动驾驶':'手动驾驶')+'　·　'+cameraNames[view];
    let notice;
    if(parked)notice='已在端点停放　·　按 F 返回驾驶';
    else if(busy){
      const seat=action&&(!alighting||action.out)?'　·　'+String(1+seats.indexOf(action.r.seat)).padStart(2,'0')+' 号座':'';
      const step=action?.started?(alighting?'已解带，正在下车':'正在系安全带'):(alighting?'等候下车':'上车');
      notice=step+(alighting?' '+Math.ceil(busy.dwell-busy.t)+' 秒':'')+seat;
    }else if(!driverBelt)notice=run.canPark?'B 系好安全带后发车　·　F 离车停放':'按 B 系好驾驶位安全带后发车';
    else if(!run.secured){
      const id=seats.indexOf(riders.find(r=>!r.belted).seat)+1;
      notice='请点座位图 '+String(id).padStart(2,'0')+' 号系好安全带';
    }
    else if(layover)notice='B 解带后按 F 停放　·　'+Math.ceil(hold)+' 秒后'+(auto?'自动接客':'可按 E 接客');
    else if(wall>0)notice='已到路缘，倒车调整或按 R 回站';
    else if(run.emptyEndpoint)notice='E 接客或 P 自动驾驶　·　离车前按 B 解带';
    else if(near)notice=ok?(auto?'已停稳，准备接客':'已停稳，按 E 上下客'):'按空格刹车，停稳后按 E';
    else notice=auto?'自动沿模拟环线行驶　·　按 P 接管':'沿外侧车道行驶，进入绿色停车区';
    el('notice').textContent=notice;
    el('carpoint').setAttribute('cx',120+car.z*1.25);
    el('carpoint').setAttribute('cy',37.5+car.x*27.5/R);
    bays.forEach((b,i)=>{b.outline.visible=i===station;b.dot.setAttribute('fill',i===station?'#efbd43':'#fff9eb')});
  }
  function reset(){
    if(run.busy||run.parked)return;
    mode(false);keys.clear();wall=0;
    car.reset(run.lastServed);syncBus();switchView(2);
  }
  const handles={KeyC:()=>switchView((view+1)%cameraNames.length),KeyP:()=>mode(!auto),KeyE:()=>run.service(),KeyR:reset,KeyF:parking,KeyB:buckle};
  function down(k){
    if(run.parked&&k!=='KeyF'&&k!=='KeyC')return;
    if(handles[k])return handles[k]();
    if(!['KeyW','KeyS','KeyA','KeyD','Space'].includes(k))return;
    if(!run.secured)return;
    if(auto)mode(false);
    keys.add(k);if(view===2&&k==='KeyW'&&!run.busy)switchView(0);
  }
  const arrow={ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowDown:'KeyS',ArrowUp:'KeyW'};
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Space'||arrow[e.code])e.preventDefault();
    if(!e.repeat)down(arrow[e.code]||e.code);
  });
  addEventListener('keyup',e=>keys.delete(arrow[e.code]||e.code));
  addEventListener('blur',()=>keys.clear());
  for(const [id,k] of Object.entries({auto:'KeyP',cam:'KeyC',reset:'KeyR',action:'KeyE',park:'KeyF',belt:'KeyB'}))el(id).onclick=()=>down(k);
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);down(b.dataset.key)};
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=()=>keys.delete(b.dataset.key);
  }
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,az,elev];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag){az=drag[2]+(e.clientX-drag[0])*.006;elev=clamp(drag[3]+(e.clientY-drag[1])*.002,-.33,.72)}};
  canvas.onpointerup=canvas.onlostpointercapture=()=>drag=null;
  canvas.onwheel=e=>{zoom=clamp(zoom+e.deltaY*.001,.65,1.65)};
  let brakeMix=0;
  function tick(dt){
    wall=max(0,wall-dt);
    let input={auto,lock:run.locked,drive:+keys.has('KeyW')-keys.has('KeyS'),
               turn:+keys.has('KeyA')-keys.has('KeyD'),brake:keys.has('Space')};
    const before=abs(car.v);
    car.step(dt,input,run.stop);syncBus();
    const brake=input.brake||input.lock||(auto&&abs(car.v)<before);
    brakeMix=clamp(brakeMix+(brake?1:-1)*dt*5,0,1);
    if(car.blocked){wall=1.5;if(auto)mode(false)}
    if(auto&&run.boardable&&abs(car.v)<.01)run.service();
    run.exchange(dt);radio.tick(dt);
  }
  // Keep both equipment inspection views unobstructed.
  function draw(dt=1/60){
    const mic=radio.pose();
    updateDriver(dt,!run.parked&&view!==5&&view!==6,mic.lift>0,view===1,brakeMix);
    camera();updateUI();
    sun.position.set(car.x-17,32,car.z+16);sun.target.position.copy(bus.position);
    renderer.render(scene,cam);
  }
  let last=performance.now();
  function loop(now){
    const elapsed=clamp((now-last)/1000,0,.16);last=now;let delta=elapsed;
    while(delta>0){const h=Math.min(delta,1/90);tick(h);delta-=h}
    draw(elapsed);requestAnimationFrame(loop);
  }
  switchView(2);syncBus();draw();el('load').hidden=true;
  if(location.hash==='#test'){
    window.rideTest={advance(seconds,until){
      for(let i=0;i<Math.round(seconds*60);i++){
        tick(1/60);
        if(until==='alighting'&&run.busy?.exit&&!run.stop.terminal)break;
        if(until==='layover'&&run.emptyEndpoint&&run.hold>0)break;
      }
      draw();
      return {name:run.stop.name,terminal:run.stop.terminal,parked:run.parked,canPark:run.canPark,
        driverBelt:run.driverBelt,secured:run.secured,locked:run.locked,
        belts:belts.map(({open,closed})=>open.visible===closed.visible||closed.scale.x!==1||closed.children.some(c=>c.scale.x<.99)?null:closed.visible),
        dwell:run.busy?max(0,run.busy.dwell-run.busy.t):0,speed:car.v,steer:car.steer,roll:wheels[0].rotation.x,
        wheel:steer[0].rotation.y,passengers:run.riders.length,delivered:run.delivered,view,auto,busy:!!run.busy,
        radio:radio.pose(),seatCount,pose:updateDriver.inspect(),driverMount:driver.name,xyz:bus.position.toArray(),draws:renderer.info.render.calls}},
      view(i){switchView(i);draw()}};
  }else requestAnimationFrame(loop);
}
start().catch(e=>{console.error(e);el('load').textContent='无法启动试驾　'+e.message});
