// SPDX-License-Identifier: GPL-3.0-only
import {makeInstruments} from './instruments.js';
import {soundControls} from './sound-controls.js';
import {RoadVehicle,makeContact} from './road-test.js';
import sceneData from 'campus-data';
import {chooseSeat} from './choose-seat.js';
import {fareCard} from './fare-card.js';
import {makeRiders} from './riders.js';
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
resize();
if(__CAMPUS__){
  el('hud').classList.add('campus');
  el('venue').textContent='泰山九栋　/　实景路测';
}else campus(scene,baysPerSide);

function board(place,i) {
  const sign=new T.Group();
  sign.position.set(Math.sign(place.x)*29.78,.115,place.z-cos(place.a)*3.55);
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
const bays=__CAMPUS__?[]:stops.map(board);
const loader=new GLTFLoader();
async function start(){
  const terrain=__CAMPUS__?await (await import('./campus-mesh.js')).mountCampus(scene,sceneData,loader):null;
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
  const bus=node('Zijing.04'),car=terrain?new RoadVehicle(bus.userData,terrain.height):new Vehicle(bus.userData);
  scene.add(gltf.scene);
  const contact=terrain?makeContact(scene,car):null;
  const wheels=['FL','FR','RL','RR'].map(k=>node('Hub.'+k)),steer=['FL','FR'].map(k=>node('Steer.'+k));
  const hand=node('SteeringWheel'),q=new T.Quaternion();
  // Put the third spoke below the hub. Set the neutral pose before binding the driver's hands.
  hand.position.y-=.035;hand.position.z-=.055;hand.rotateY(PI);
  const base=hand.quaternion.clone(),instruments=makeInstruments(bus,node);
  const seatCount=bus.userData.passenger_capacity;
  if(seatCount!==16)throw Error('座位版本不一致');
  const seats=Array.from({length:seatCount},(_,i)=>node('Seat.'+String(i+1).padStart(2,'0')));
  const driver=node('Driver'),updateDriver=makeDriver(bus,node);
  await updateDriver.ready;
  const keys=new Set(),run=new ShuttleService(car,seats);
  let seatNumber=0,auto=false,view=2,drag=null,az=0,elev=0,zoom=1,wall=0;
  const radio=radioControls({node,run,canvas,cam,el,view:()=>view});
  const cameraNames=['车后','驾驶位','车外','乘客位','副驾','手咪','安全带','驾驶侧'];
  const firstPerson=el('firstPerson'),thirdPerson=el('thirdPerson');
  const cameraDriver=v(.36,1.56,1.68);
  let panelView=false,charge=.87,vehicle;
  const layout=el('layout');
  const entries=Array.from({length:6},(_,i)=>node('Entry.0'+(i+1)));
  const belts=[driver,...seats].map((anchor,pos)=>{
    const {row,entry,rear_facing}=anchor.userData;
    if(!entries[row-1]||entry!=='Entry.0'+row||!!rear_facing!==(pos>=14))throw Error('座位挂点不匹配 '+pos);
    const id=String(pos).padStart(2,'0');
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
    return {anchor,cell,label};
  });
  function releaseInputs(){
    keys.clear();drag=null;radio.cancel();
  }
  const roles=chooseSeat({el,seats,pause:releaseInputs,select(number){
    fare.reset();sound.reset();charge=.87;
    seatNumber=number;
    run.beginRide(number);
    auto=!!number;
    wall=brakeMix=acceleration=time=0;
    el('hud').classList.toggle('riding',!!number);
    el('chooseRole').textContent=number?'P　换座 / 驾驶':'P　切换身份';
    firstPerson.title=number?'1　回到我的座位':'1　驾驶位第一视角';
    cameraNames[3]=number?String(number).padStart(2,'0')+' 号座':'乘客位';
    for(const [i,b] of belts.entries())b.cell.toggleAttribute('data-own',i===number);
    syncBus();
    drivingView(number?3:0);
    draw();
  }});
  const fare=fareCard({node,el,cam,canvas,view:()=>view,seatNumber:()=>seatNumber});
  // Inspecting the code in the passenger seat never stops the driver.
  const paused=()=>roles.dialog.open;
  const sound=soundControls({el,canvas,cam,hand,dialog:roles.dialog,
    canHonk:()=>!seatNumber&&!run.parked&&!run.door,driverView:()=>view===1&&!panelView});
  const drawRiders=await makeRiders(bus,node,run,belts);
  let follow=true,shot=2,focus=0;
  const shotLabel=['司机进出','乘客进出','扣带特写'];
  function setTracking(enabled){
    follow=enabled;
    el('track').setAttribute('aria-pressed',String(follow));
    el('track').textContent='跟拍 · '+(follow?'开':'关');
    az=0;elev=0;zoom=1;
  }
  function tracking(){
    setTracking(!follow);
    if(follow&&view!==0&&view!==2)switchView(0);
  }
  el('track').onclick=tracking;
  function updateBelts(){
    belts.forEach(({anchor,cell,label,stats},pos)=>{
      const rider=pos?run.riders.find(r=>r.seat===anchor):run.driver;
      const occupied=rider?.board===1;
      const belted=occupied&&rider.belted;
      const active=!!rider&&(rider.board!==1||stats.stage==='moving')&&(pos||!!run.door||run.adjust?.r===rider);
      const style=active?'moving':!occupied?'free':belted?'taken':'unbelted';
      cell.disabled=!occupied||!run.canToggleBelt||(!pos&&radio.inUse());
      if(cell.className===style)return;
      cell.setAttribute('aria-pressed',String(!!belted));
      cell.className=style;
      cell.title=label+' · '+(active?'动作中':!occupied?'空位':belted?'已系安全带':'未系安全带');
      cell.setAttribute('aria-label',cell.title);
      if(occupied)cell.title+=' · 停稳后点击切换';
      if(!pos)cell.textContent=occupied||active?'驾':'空';
    });
  }
  function currentShot(){
    if(!follow||!(view===0||view===2))return view;
    if(run.door||run.parked)return 8;
    if(run.adjust){
      focus=run.adjust.r===run.driver?0:1+seats.indexOf(run.adjust.r.seat);
      return 10;
    }
    if(run.busy)return 9;
    return view;
  }
  function movementCamera(i){
    let target,offset,fov;
    if(i===8){
      target=v(.94,.805,1.85);offset=v(3.66,.68,1.12);fov=48;
    }else if(i===9){
      target=v(-.82,.82,.18);offset=v(-5.64,.90,1.53);fov=49;
    }else{
      const anchor=belts[focus].anchor,sign=anchor.userData.rear_facing?-1:1;
      target=anchor.position.clone().add(v(0,.12,sign*.085));
      const side=anchor.position.x>0?-1:1;
      offset=focus<2?v(side*.53,.40,sign*.36):v(side*.195,.45,sign*.285);
      fov=58;
    }
    offset.applyAxisAngle(Y,az);offset.y+=elev*offset.length();
    offset.multiplyScalar(zoom*Math.max(1,1.5/cam.aspect));
    const eye=target.clone().add(offset);
    cam.fov=fov;cam.near=.04;cam.updateProjectionMatrix();
    cam.position.copy(bus.localToWorld(eye));
    cam.lookAt(bus.localToWorld(target));
  }
  function switchView(i){
    panelView=false;
    el('hud').classList.remove('inspect');
    el('cluster').setAttribute('aria-pressed','false');
    view=i;drag=null;az=0;elev=0;zoom=1;
    el('cam').textContent='C　'+cameraNames[view];
  }
  function drivingView(i){
    // An explicit choice stays in control during a stop, including belt close-ups.
    setTracking(false);
    switchView(i);
  }
  function inspect(){
    const open=!panelView;
    drivingView(1);
    panelView=open;
    el('hud').classList.toggle('inspect',open);
    el('cluster').setAttribute('aria-pressed',String(open));
  }
  function mode(on){
    if(on&&(!run.secured||run.parked))return;
    auto=on;
    if(on){keys.clear();if(view===2)switchView(0)}
  }
  function parking(){
    if(radio.inUse()||!run.toggleParking())return;
    keys.clear();mode(false);
    switchView(2);
  }
  function buckle(){
    if(radio.inUse()||!run.toggleBelt())return;
    keys.clear();
    if(!run.driverBelt)mode(false);
  }
  function syncBus(){
    if(terrain)car.place(bus);
    else {bus.position.set(car.x,0,car.z);bus.rotation.y=car.a}
    for(let i=0;i<4;i++){
      wheels[i].rotation.x=car.roll[i];if(i<2)steer[i].rotation.y=car.yaw[i];
    }
    hand.quaternion.copy(base).multiply(q.setFromAxisAngle(Y,car.steer*bus.userData.steering_ratio));
    bus.updateMatrix();
  }
  const handset=node('Radio.Handset');
  function camera(){
    const nextShot=currentShot();
    if(shot!==nextShot&&follow&&(shot>=8||nextShot>=8)){az=0;elev=0;zoom=1}
    if(shot!==nextShot){
      el('hud').classList.toggle('tracking',nextShot>=8);
      firstPerson.setAttribute('aria-pressed',String(nextShot===(seatNumber?3:1)));
      thirdPerson.setAttribute('aria-pressed',String(nextShot===0));
    }
    shot=nextShot;
    el('cam').textContent='C　'+(shot>=8?shotLabel[shot-8]:cameraNames[shot]);
    if(shot>=8)return movementCamera(shot);
    if(panelView){
      cam.near=.035;
      cam.fov=max(53,2*Math.atan(.343/(.395*cam.aspect))*180/PI);
      cam.updateProjectionMatrix();
      cam.position.copy(bus.localToWorld(v(.302,1.418,1.965)));
      cam.lookAt(bus.localToWorld(v(.302,1.123,2.228)));
      return;
    }
    const fov=view===3&&seatNumber>=14?clamp(84*zoom,38,93):view===7?clamp(68*zoom,31,83):view===5?clamp(33*zoom,24,48):view===6?clamp(64*zoom,50,81):view===1?clamp(83*zoom,62,94):view>=3?clamp(73*zoom,34,86):clamp(45+(1.55-cam.aspect)*17,view===0?50:44,72);
    const near=terrain&&(view===0||view===2)?.45:view===1?.135:view===3&&seatNumber>=14?.15:view===3||view===4?.115:.035;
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
      const number=view===4?1:seatNumber||6;
      const rear=view===3&&number>=14;
      const p=view===1?cameraDriver.clone():seats[number-1].position.clone().add(v(0,rear?.703:.673,rear?-.072:.119));
      cam.position.copy(bus.localToWorld(p));
      const pitch=view===1?-.385:number===1?-.47:rear?-.72:-.545;
      const yaw=view===1?az-.035:rear?PI+az:az;
      const dir=v(sin(yaw),pitch+elev,cos(yaw)).applyQuaternion(bus.quaternion);
      cam.lookAt(cam.position.clone().add(dir));
    }else{
      const angle=car.a+(view===0?PI:terrain?-1.31:-.96)+az;
      const radius=(view===0?8.6:8.24)*zoom*max(1,.81/cam.aspect);
      const target=bus.localToWorld(v(0,.86,view===0?1.15:0));
      const ex=car.x+radius*sin(angle),ez=car.z+radius*cos(angle);
      cam.position.set(ex,(terrain?max(bus.position.y,terrain.height(ex,ez)):0)+max(.32,(view===0?3.85:2.98)+elev*8)*zoom,ez);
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
    const alighting=busy&&busy.t<busy.dwell;
    const action=busy?.actions.find(a=>a.started&&!a.done&&a.out===alighting);
    const m=run.adjust,door=run.door;
    const layover=near&&p.terminal&&hold>0;
    el('speed').textContent=Math.round(kmh);
    el('gear').textContent=parked?'P':kmh<.28?'N':car.v>0?'D':'R';
    el('power').style.width=(kmh/40*100)+'%';
    el('count').textContent=riders.filter(r=>r.board>.3).length+' / '+seatCount;
    el('delivered').textContent=delivered;
    updateBelts();
    el('stop').textContent=p.name;
    el('dist').textContent=(near?0:Math.round(car.distance(p)))+' m';
    el('status').textContent=(near?'当前站点':'下一站')+(p.terminal?' · 端点':' · 中途站');
    firstPerson.disabled=thirdPerson.disabled=el('cluster').disabled=el('cam').disabled=!!door||parked;
    el('action').disabled=!ok;
    el('action').textContent=busy?(alighting?'下车中':'上车中'):'E　上下客';
    el('park').disabled=!!door||radio.inUse()||(!parked&&!run.canPark);
    el('park').textContent=parked?'F　返回驾驶':'F　离车停放';
    el('park').classList.toggle('on',parked);
    el('reset').disabled=!run.available;
    el('radio').disabled=!run.driverFree;
    el('belt').disabled=!run.canToggleBelt||radio.inUse();
    el('belt').textContent=m?.r===run.driver?(m.closing?'正在系带':'正在解带'):driverBelt?'B　解开安全带':'B　系上安全带';
    el('belt').classList.toggle('on',driverBelt);
    el('belt').setAttribute('aria-pressed',String(driverBelt));
    el('event').textContent=seatNumber?cameraNames[3]+' · 自动行驶':door?(door.entering?'司机上车':'司机离车'):m?(m.closing?'系安全带':'解安全带'):parked?'无人停放':busy?'下车 '+busy.exit+' 人　上车 '+busy.board+' 人':
        (auto?'自动驾驶':'手动驾驶')+'　·　'+cameraNames[view];
    let notice;
    if(door)notice=door.entering?'驾驶员上车　·　踏入驾驶位':'驾驶员离车　·　请等站稳';
    else if(parked)notice='端点停放　·　按 F 上车';
    else if(m){
      const who=m.r===run.driver?'驾驶位':String(1+seats.indexOf(m.r.seat)).padStart(2,'0')+' 号';
      const stage=m.closing?(m.t<.78?'拉出腰带':'插入锁扣'):(m.t<.3?'按下锁扣':'收回腰带');
      notice=who+'　·　'+stage;
    }else if(busy){
      const r=action?.r;
      const seat=r?'　·　'+String(1+seats.indexOf(r.seat)).padStart(2,'0')+' 号座':'';
      const step=alighting?(!r?'等待下车':r.strap>0?'解开安全带':r.board<0?'走向站台':'起身下车'):
        (!r?'等待上车':r.board<0?'走向小巴':r.board<.6?'踏上车厢':r.board<1?'转身入座':'扣好安全带');
      notice=step+seat+'　·　'+Math.max(1,Math.ceil((alighting?busy.dwell:busy.duration)-busy.t))+' 秒';
    }else if(!driverBelt&&radio.inUse())notice='对讲结束后可系安全带';
    else if(!driverBelt)notice=run.canPark?'B 系好安全带后发车　·　F 离车停放':'按 B 系好驾驶位安全带后发车';
    else if(!run.secured){
      const id=seats.indexOf(riders.find(r=>!r.belted).seat)+1;
      notice='请点座位图 '+String(id).padStart(2,'0')+' 号系好安全带';
    }
    else if(layover&&seatNumber)notice='端点停靠　·　'+Math.ceil(hold)+' 秒后继续接客';
    else if(layover)notice='B 解带后按 F 停放　·　'+Math.ceil(hold)+' 秒后'+(auto?'自动接客':'可按 E 接客');
    else if(wall>0)notice='已到路缘，倒车调整或按 R 回站';
    else if(run.emptyEndpoint)notice='E 接客　·　离车前按 B 解带';
    else if(near)notice=ok?(auto?'已停稳，准备接客':'已停稳，按 E 上下客'):'按空格刹车，停稳后按 E';
    else notice=auto?'自动行驶　·　下一站 '+p.name:'沿外侧车道行驶，进入绿色停车区';
    if(terrain){
      const slope=Math.round(car.grade*1000)/10;
      el('status').textContent='泰山九栋站距离　·　坡度 '+(slope>0?'+':'')+slope+'%';
      el('stop').textContent='紫荆路';
      el('dist').textContent=Math.round(car.distance(stops[0]))+' m';
      if(driverBelt&&!m&&!door&&!parked)notice=wall>0?'路测边界　·　倒车或按 R 回站':'紫荆路实景路测　·　按 R 回到泰山九栋';
    }
    el('notice').textContent=notice;
    el('carpoint').setAttribute('cx',120+car.z*1.25);
    el('carpoint').setAttribute('cy',37.5+car.x*27.5/R);
    bays.forEach((b,i)=>{b.outline.visible=i===station;b.dot.setAttribute('fill',i===station?'#efbd43':'#fff9eb')});
  }
  function reset(){
    if(!run.available)return;
    mode(false);keys.clear();wall=0;sound.reset();brakeMix=acceleration=0;
    car.reset(run.lastServed);syncBus();setTracking(true);switchView(2);
  }
  const handles={
    Digit1:()=>drivingView(seatNumber?3:1),Digit3:()=>drivingView(0),
    KeyI:inspect,KeyH:sound.press,KeyT:tracking,KeyC:()=>{if(seatNumber)return drivingView(view===3?0:3);if(shot>=8)setTracking(false);switchView((view+1)%cameraNames.length)},
    KeyE:()=>run.service(),KeyR:reset,KeyF:parking,KeyB:buckle
  };
  function down(k){
    if(k==='KeyM')return sound.toggle();
    if(terrain&&['KeyP','KeyQ','KeyE'].includes(k))return;
    if(panelView&&k==='Escape')return inspect();
    if(k==='KeyQ')return fare.toggle();
    if(k==='Escape')return fare.close();
    if(k==='KeyP'){fare.close();return roles.show()}
    if(fare.seat&&['KeyC','Digit1','Digit3','KeyT','KeyR','KeyF'].includes(k))fare.close();
    if(seatNumber&&!['Digit1','Digit3','KeyC','KeyT'].includes(k))return;
    if((run.parked||run.door)&&!['KeyF','KeyT'].includes(k))return;
    if(handles[k])return handles[k]();
    if(!['KeyW','KeyS','KeyA','KeyD','Space'].includes(k))return;
    if(!run.secured||run.locked)return;
    if(auto)mode(false);
    keys.add(k);if(view===2&&k==='KeyW'&&!run.busy)switchView(0);
  }
  const arrow={ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowDown:'KeyS',ArrowUp:'KeyW',Numpad1:'Digit1',Numpad3:'Digit3'};
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Space'||arrow[e.code])e.preventDefault();
    if(!e.repeat)down(arrow[e.code]||e.code);
  });
  addEventListener('keyup',e=>keys.delete(arrow[e.code]||e.code));
  addEventListener('blur',()=>keys.clear());
  for(const [id,k] of Object.entries({cluster:'KeyI',firstPerson:'Digit1',thirdPerson:'Digit3',chooseRole:'KeyP',cam:'KeyC',reset:'KeyR',action:'KeyE',park:'KeyF',belt:'KeyB'}))el(id).onclick=()=>down(k);
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);down(b.dataset.key)};
    b.onpointerup=b.onlostpointercapture=b.onpointercancel=()=>keys.delete(b.dataset.key);
  }
  canvas.onpointerdown=e=>{if(fare.seat||panelView)return;drag=[e.clientX,e.clientY,az,elev];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag){az=drag[2]+(e.clientX-drag[0])*.006;elev=clamp(drag[3]+(e.clientY-drag[1])*.002,-.33,.72)}};
  canvas.onpointerup=canvas.onlostpointercapture=()=>drag=null;
  canvas.onwheel=e=>{if(fare.seat)return;zoom=clamp(zoom+e.deltaY*.001,.65,1.65)};
  let brakeMix=0,time=0,acceleration=0;
  function tick(dt){
    if(paused())return;
    wall=max(0,wall-dt);
    let input={auto,lock:run.locked,drive:+keys.has('KeyW')-keys.has('KeyS'),
               turn:+keys.has('KeyA')-keys.has('KeyD'),brake:keys.has('Space')};
    const speed=car.v,before=abs(speed);time+=dt;
    car.step(dt,input,run.stop);syncBus();
    acceleration=(car.v-speed)/dt;
    // Illustrative 80 km range, with extra draw when accelerating.
    charge=max(0,charge-abs(car.v)*dt*(1+.12*max(0,Math.sign(car.v)*acceleration))/80000);
    const brake=input.brake||input.lock||(auto&&abs(car.v)<before);
    brakeMix=clamp(brakeMix+(brake?1:-1)*dt*5,0,1);
    if(car.blocked){wall=1.5;if(auto&&!seatNumber)mode(false)}
    if(auto&&run.boardable&&abs(car.v)<.01)run.service();
    run.exchange(dt);radio.tick(dt);
  }
  // Keep both equipment inspection views unobstructed.
  function draw(dt=1/60,framing,cameraDt=dt){
    contact?.();
    bus.updateWorldMatrix(true,false);
    const mic=radio.pose();
    updateDriver(dt,view!==5,mic.lift>0,view===1,brakeMix,run.driver.board,car.v,acceleration,time);
    drawRiders(dt,time,view,updateDriver.avatar);
    camera();fare.frame(cameraDt);updateUI();
    if(framing){
      const {eye,target,fov}=framing;
      cam.fov=fov;cam.near=.035;cam.updateProjectionMatrix();
      cam.position.copy(bus.localToWorld(v(...eye)));cam.lookAt(bus.localToWorld(v(...target)));
    }
    vehicle={speed:car.v,acceleration,brake:brakeMix,steer:car.steer,parked:run.parked,
      belted:Number(run.driverBelt)+run.riders.filter(r=>r.belted).length,secured:run.secured,
      stopping:!!run.busy,interior:shot===1||(shot>=3&&shot<=6),charge};
    instruments(vehicle,dt);sound.update(vehicle,dt);
    sun.position.set(car.x-17,bus.position.y+32,car.z+16);sun.target.position.copy(bus.position);
    renderer.render(scene,cam);
  }
  let last=performance.now();
  function loop(now){
    if(paused()){last=now;requestAnimationFrame(loop);return}
    const elapsed=clamp((now-last)/1000,0,.16);last=now;let delta=elapsed;
    while(delta>0){const h=Math.min(delta,1/90);tick(h);delta-=h}
    draw(elapsed);requestAnimationFrame(loop);
  }
  switchView(2);syncBus();draw();el('load').hidden=true;
  roles.init(!!terrain||location.hash==='#test');
  if(location.hash==='#test'){
    window.rideTest={demoRoute(){if(!terrain&&!seatNumber)mode(!auto)},advance(seconds,until,framing){
      for(let i=0;i<Math.round(seconds*60);i++){
        tick(1/60);
        if(until==='alighting'&&run.busy?.exit&&!run.stop.terminal)break;
        if(until==='layover'&&run.emptyEndpoint&&run.hold>0)break;
        if(until==='bend'&&run.riders.length===8&&abs(car.steer)>.063)break;
      }
      draw(clamp(seconds,1/120,.1),framing,seconds);
      const dial=key=>bus.getObjectByName(key).rotation.z;
      return {vehicle,panelView,needles:[dial('Speed.Needle'),dial('Motor.Needle')],sound:sound.status(),grade:car.grade,terrain:!!terrain,
        name:run.stop.name,terminal:run.stop.terminal,parked:run.parked,canPark:run.canPark,
        driverBelt:run.driverBelt,secured:run.secured,locked:run.locked,
        belts:belts.map(({stats})=>stats.stage==='closed'),
        stages:belts.map(({stats})=>stats),door:run.door,driverStep:run.driver.board,shot,
        people:run.riders.map(r=>({id:r.id,seat:seats.indexOf(r.seat)+1,t:r.board,belt:r.strap,out:r.leaving})),
        dwell:run.busy?max(0,run.busy.dwell-run.busy.t):0,speed:car.v,steer:car.steer,roll:wheels[0].rotation.x,
        wheel:steer[0].rotation.y,passengers:run.riders.length,delivered:run.delivered,view,auto,busy:!!run.busy,
        seatNumber,fareSeat:fare.seat,radio:radio.pose(),seatCount,pose:updateDriver.inspect(),driverMount:driver.name,xyz:bus.position.toArray(),draws:renderer.info.render.calls}},
      view(i){switchView(i);draw()}};
  }else requestAnimationFrame(loop);
}
start().catch(e=>{console.error(e);el('load').textContent='无法启动试驾　'+e.message});
