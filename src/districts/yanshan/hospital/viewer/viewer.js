// SPDX-License-Identifier: MIT
import registeredRoutes from '../out/routes.json';
import interiorViews from '../out/interior.json';
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const el = id => document.getElementById(id);
const canvas = el('model');
const views = [...document.querySelectorAll('[data-view]')];
const gallery = el('gallery');
const roadViews = new Set(['roads','dropoff','southwest','courtyard']);
const roomSelect = el('insideSelect');
const indoor = new Set(['lobby',...Object.keys(interiorViews)]);
const vec = (east, north, height) => new T.Vector3(east,height,-north);
const isMobile = matchMedia('(pointer:coarse)').matches;
const motion = !matchMedia('(prefers-reduced-motion:reduce)').matches;
const rad = T.MathUtils.degToRad;
const lens = mm => T.MathUtils.radToDeg(2*Math.atan(18/mm));
const poses = {
  // Camera, target in the Blender local frame; horizontal FOV on desktop.
  overview:  [[-64,-129,51], [2,-3.7,9.5], 57],
  front:     [[1.5,-69,7.8], [.5,-12,11.6], 78],
  emergency: [[-46,-40,2.2], [-31.2,-18,5.0], 71],
  rear:      [[64,106,80], [0,-3,9], 61],
  // Site plan uses an orthographic projection, centered on the extended site.
  roads:     [[-16.7,-15.6,300],[-16.7,-15.6,0],0],
  dropoff:   [[-6.5,-56,27.5],[0,-32.3,.5],57],
  southwest: [[-63,-69,41],[-40.5,-40.3,.2],54],
  courtyard: [[39.43,-30.33,1.92],[39.52,1,3.15],49],
  // Match the eight numbered architectural frames in the Blender project.
  // The two overlapping names use unique IDs so old page links keep their framing.
  south:     [[-2.95,-90.4,20.5],[-2.95,0,11.2],lens(24.25)],
  west:      [[-56,-88.5,24.2],[-3,-7.6,11.63],lens(28.9)],
  sign:      [[-56.85,-37.7,2.12],[-41.9,-17,7.72],lens(22.4)],
  entrance:  [[-8.4,-38.3,2.39],[1,-17.52,5.15],lens(26)],
  plan:      [[44,-118,91],[1,0,6],lens(26)],
  detail:    [[-49,-46,12.13],[-24,-13,15.24],lens(33.5)],
};
for (const [name,[label,eye,look,mm]] of Object.entries(interiorViews)) {
  poses[name]=[eye,look,lens(mm)];
  roomSelect.add(new Option(label,name));
}
poses.lobby=poses.hall;

// Walkable footprints in Blender XY metres, with clearance for the camera.
// Each connected plan is selected once at the original eye position. Changing
// floors or entering a detached room is done through the interior selector.
function makeWalkPlan([east,north,height]){
  const paths=[],solids=[];
  const floor=(x0,x1,y0,y1)=>paths.push([x0,x1,y0,y1]);
  const block=(x0,x1,y0,y1)=>solids.push([x0,x1,y0,y1]);
  const avoid=(x,y,rx,ry)=>block(x-rx,x+rx,y-ry,y+ry);
  const signs=[-1,1];
  if(height<4 && east<-40){
    // West annex. Closed consulting-room doors, window seating and sofa.
    floor(-48.13,-44.96,-15.2,6.37);
    for(const y of [-10.66,-2.98,4.7])avoid(-45.3,y,.77,1.68);
    avoid(-48.02,-9.05,.62,1.02);
  }else if(height<4 && east>7.9 && north>=-1.4){
    floor(8.27,16.32,-1.08,8.25);
    avoid(12.3,4.85,1.37,.8); // CT gantry
    avoid(12.3,2.98,.67,1.51);
    avoid(8.12,4.03,.45,2.06);
    avoid(16.48,5.72,.49,1.31);
  }else if(height<4){
    // Atrium, service wings and the open approach to the nurses' station.
    floor(-7.1,7.1,-15.17,5.62);
    floor(-1.85,1.85,-15.32,-14.8); // recessed entrance threshold
    floor(-34.47,34.47,-11,-8.13);
    floor(-34.47,-7.98,-14.98,-8.19);
    floor(7.98,34.47,-14.98,-8.19);
    floor(-24.31,-9.39,-8.69,-3.78);
    floor(-23.32,-11.08,-4.11,8.01);
    block(-3.71,-.62,-7.08,-1.3);
    avoid(-2.99,-8.11,.46,.48);
    avoid(5.11,-8.44,.58,.53);
    // Two west-facing visitors' positions share the east edge of the
    // registration counter. Also close its staff room to the west passage.
    block(-10.75,-6.44,-15.5,-11.02);
    // The pharmacy faces the entrance, centred on the lobby axis.
    block(-3.68,3.68,5.06,6);
    for(const x of [4,6.72])for(const y of [-4.625,-.901,2.824])avoid(x,y,.55,1.77);
    avoid(10.05,-13.26,1.8,.53); // east waiting seats only
    for(const side of signs){
      avoid(side*3.9,-7.42,.76,1.05);
      avoid(side*4.137,-8.74,.69,.67);
      for(const x of [11.16,19,26.8,34.55])avoid(side*x,-11.6,.57,.57);
      for(const x of [22.49,30.91])avoid(side*x,-13.26,1.8,.53);
      for(const y of [-1.118,.515])avoid(-17.2+side*3.428,y,1.46,.51);
      avoid(-17.2+side*5.64,-2.254,.48,.48);
    }
    block(-22.56,-12.47,4.81,6.61);
    avoid(-20.22,4.815,.48,.49);
    block(25.73,32.08,-8.72,-7);
    block(-33.44,-25.76,-8.45,-7);
  }else if(height<16){
    // Floors 2–4 share the corridor. Only the modelled open doors bridge
    // the wall at y=1.62. Leave enough space to pass the swung door leaf.
    const door=(x,hinge=-1)=>{
      floor(x-.42,x+.42,1.03,2.08);
      avoid(x+hinge*.61,2.27,.18,.85);
    };
    const office=(x,ent)=>{
      floor(x-3.56,x+3.56,1.93,8.12);door(x);
      avoid(x-.82,5.45,1.08,.65);avoid(x-.58,4.5,.49,.45);
      avoid(x-.42,6.23,.48,.47);avoid(x+2.21,5.53,.74,1.27);
      avoid(x+1.45,6.36,.37,.43);avoid(x-2.07,7.98,1.87,.58);
      if(ent)avoid(x+.76,6.44,.71,.61);
      else avoid(x-3.56,4.77,.51,1.93);
    };
    floor(-34.51,34.51,-1.12,1.16);
    for(const x of [-23.4,-7.8,7.8,23.4])avoid(x,-1.03,1.79,.52);
    if(height<8){
      floor(-3.6,3.6,-2.1,-.95);
      floor(-7.15,7.15,-7.46,-1.89);
      for(const s of signs)avoid(s*3.9,-7.42,.77,1.05);
      office(-23.4,true);
      for(let i=0;i<7;i++){
        const x=5.85+i*3.9;
        floor(x-1.64,x+1.64,1.93,8.12);door(x);
        avoid(x,5.2,.57,1.49);avoid(x-.66,5.32,.5,.61);
        avoid(x+.65,4.78,.52,.58);avoid(x+.66,6.29,.54,.55);
        avoid(x,7.88,1.88,.57);
      }
    }else if(height<12){
      office(-15.6,false);
      floor(-26.96,-19.84,1.93,8.12);door(-23.4);
      for(const s of signs){
        for(const y of [3.397,6.567])avoid(-23.4+s*2.48,y,1.27,.7);
        for(const y of [4.3,7.45])avoid(-23.4+s*2.54,y,1.19,.51);
        avoid(-23.4+s*2.44,5.1,1.32,.3);
        for(const y of [2.35,4.86,7.82])avoid(-23.4+s*1.095,y,.31,.38);
      }
      avoid(-25.04,7.48,.61,.48);
    }else{
      avoid(-11.24,.91,.7,.55);
      for(const s of signs){
        const x=-7.8+s*1.96;
        floor(x-1.6,x+1.6,1.93,8.12);door(-7.8+s*.911,-s);
        avoid(x,5.18,1.05,.7);avoid(x-.455,4.17,.44,.43);
        avoid(x+s*1.28,7.53,.37,.87);
      }
    }
  }else if(height<19.9){
    // Fifth-floor reception, with two short corridors around the backdrop.
    floor(-7.61,7.61,-3.64,.39);
    floor(-4.86,4.86,.15,2.27);
    for(const s of signs){
      const x=s*4.21;
      floor(x-.64,x+.64,1.98,5.44);
      avoid(s*3.46,-1.73,.55,2.07);
      avoid(s*7.65,-1.71,.45,2.1);
      avoid(s*2.63,1.97,.48,.47);
    }
    block(-2.47,2.47,.26,2.55);
  }else{
    // Meeting room is rotated 90 degrees. Keep all three aisles open.
    floor(-25.97,-5.91,-1.82,7.87);
    for(const s of signs)avoid(-16.02,3.03+s*2.62,6.78,1.97);
    avoid(-24.98,-.03,.71,.82);
  }
  return (x,y)=>{
    const contains=r=>x>=r[0]&&x<=r[1]&&y>=r[2]&&y<=r[3];
    return paths.some(contains)&&!solids.some(contains);
  };
}

// Resolve axes separately so oblique movement slides along a wall. Short
// substeps prevent diagonal jumps through door frames after slow frames.
function walkWithin(pos,dx,dy,accept){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.04));
  for(let i=0;i<steps;i++){
    const x=pos.x+dx/steps,y=-pos.z+dy/steps;
    if(accept(x,-pos.z))pos.x=x;
    if(accept(pos.x,y))pos.z=-y;
  }
}

// Light gradients in linear HDR, with distinct areas of sky, distant trees, and ground.
// Reflection and visible background are independent so the horizon stays quiet.
function sky(reflections) {
  const w=512,h=256, data = new Float32Array(4*w*h);
  const lerp = (u,v,t)=>u+(v-u)*Math.min(1,Math.max(0,t));
  const color = (a,b,t)=>a.map((e,k)=>lerp(e,b[k],t));
  const high=[.28,.58,1.12], haze=[1.29,1.50,1.70], low=[.76,.83,.81];
  for (let j=0;j<h;j++) {
    const v = Math.sin(Math.PI*((j+.5)/h-.5));
    for(let i=0;i<w;i++) {
      const a=Math.PI*2*(i+.5)/w;
      const hill=.022+.017*Math.sin(a*7)+.018*Math.cos(a*11+.5)+.005*Math.sin(a*45);
      let c = v<0 ? color(haze,low,Math.pow(-v,.35)) : color(haze, high, Math.pow(v,.68));
      if (reflections) {
        if(v<hill) c=color([.075,.118,.114],[.38,.36,.33],(hill-v)*2.1);
        const spec = Math.max(0,Math.cos(a-2.44)*Math.cos(v-.48));
        const bands = Math.pow(Math.max(0,Math.sin(a*4+v*8)),5);
        c = c.map((k,n)=>(k + bands*.14 + Math.pow(spec,46)*[3.1,2.8,2.3][n])*.82);
      }
      data.set([c[0],c[1],c[2],1],(j*w+i)*4);
    }
  }
  const map = new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  map.mapping=T.EquirectangularReflectionMapping;
  map.colorSpace=T.LinearSRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

async function unpack() {
  if (!globalThis.DecompressionStream)
    throw Error('此浏览器无法解压内嵌模型，请改用新版 Chrome、Edge 或 Safari。');
  const tag=el('binary'), data=tag.textContent;
  tag.remove();
  // Limit peak memory by decoding bounded chunks and passing them to the native inflater.
  let offset=0;
  const encoded = new ReadableStream({
    pull(target) {
      if(offset>=data.length){target.close();return;}
      const hi=Math.min(offset+262144,data.length);
      const s=data.slice(offset,hi);
      offset=hi;
      if(Uint8Array.fromBase64) target.enqueue(Uint8Array.fromBase64(s));
      else {
        const raw=atob(s), chunk=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)chunk[i]=raw.charCodeAt(i);
        target.enqueue(chunk);
      }
    }
  });
  return await new Response(encoded.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function addLighting(scene,renderer) {
  const env=sky(true);
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromEquirectangular(env).texture;
  pmrem.dispose();env.dispose();
  scene.environmentIntensity=.72;
  scene.background=sky(false);
  const sun=new T.DirectionalLight(0xffeed6,2.32);
  sun.position.copy(vec(-93,-110,155));
  sun.castShadow=true;
  const mapSize=isMobile?2048:Math.min(renderer.capabilities.maxTextureSize,4096);
  sun.shadow.mapSize.set(mapSize,mapSize);
  Object.assign(sun.shadow.camera,{left:-157,right:157,bottom:-121,top:121,near:25,far:390});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00011;
  sun.shadow.normalBias=.038;
  scene.add(sun, new T.HemisphereLight(0xe3efff,0xffe7d5,1.07));
  // Local bounced light at the counter. No tracking lights or re-rendered shadow maps.
  for(const x of [-3.3,3.3]){
    const lamp=new T.PointLight(0xfff6e8,14,10,2);
    lamp.position.copy(vec(x,-8.4,3.42));scene.add(lamp);
  }
  const ground=new T.Mesh(new T.PlaneGeometry(440,440),new T.ShadowMaterial({opacity:.16}));
  ground.rotation.x=-Math.PI/2;
  ground.position.y=-.06;
  ground.receiveShadow=true;
  scene.add(ground);
  return ground;
}

// Preserve material assignments, the architectural/site split and world transforms.
// Reduce draw calls for the repeated louvers, posts, plants and window bays.
// Transparent panes are kept separate for correct back-to-front sorting.
function batch(root) {
  root.updateMatrixWorld(true);
  const architecture=new T.Group(), site=new T.Group();
  architecture.name='医院';site.name='场地';
  const bins=new Map(), adjusted=new Set();
  const bucket = (o,ground,level)=>{
    const g=o.geometry, m=o.material;
    if(!adjusted.has(m)) {
      adjusted.add(m);
      if (/^(tint|pane)(?:$|[ ._\-\d])/i.test(m.name)) {
        // Blender may encode dithered glass as MASK or leave an opaque fallback.
        if ('transmission' in m) m.transmission=0;
        if(m.opacity>.98) m.opacity = /tint/i.test(m.name) ? .28 : .37;
        m.transparent=true;m.depthWrite=false;m.alphaTest=0;
        m.side=T.DoubleSide;m.forceSinglePass=true;
      }
      if(/glass[0-7]/i.test(m.name)){
        m.transparent=false;m.opacity=1;m.depthWrite=true;
        if('transmission' in m)m.transmission=0;
        m.envMapIntensity=1.3;
      }
    }
    // Keep floors spatially separate for frustum culling at eye level.
    const key=[ground,level,m.id,!!g.index,Object.keys(g.attributes).sort().map(a=>{
      const v=g.attributes[a];return a+v.itemSize+v.normalized+v.array.constructor.name;
    }).join('_')].join('/');
    if(!bins.has(key))bins.set(key,{m,group:ground?site:architecture,items:[]});
    bins.get(key).items.push(o);
  };
  const visit=(o,ground=false,parentLevel=0)=>{
    if(!o.visible)return;
    const flag=ground || /^SITE_/i.test(o.name) || /^SITE_/i.test(o.userData?.name||'');
    const floor=/^IN([1-6])_/i.exec(o.name) || /^IN([1-6])_/i.exec(o.userData?.name||'');
    const level=floor ? Number(floor[1]) : parentLevel;
    if(o.isMesh)bucket(o,flag,level);
    for(const child of o.children) visit(child,flag,level);
  };
  visit(root);
  function put(group,o){
    o.castShadow=!o.material.transparent;
    o.receiveShadow=true;
    o.matrixAutoUpdate=false;
    group.add(o);
  }
  for(const {m,group,items} of bins.values()){
    const byGeometry = new Map();
    const copy = o=>{
      const obj=o.isInstancedMesh?o.clone(false):new T.Mesh(o.geometry,m);
      obj.matrix.copy(o.matrixWorld);
      put(group,obj);
    };
    for(const o of items){
      if(m.transparent || o.isInstancedMesh || o.matrixWorld.determinant()<0){
        copy(o);continue;
      }
      if(!byGeometry.has(o.geometry))byGeometry.set(o.geometry,[]);
      byGeometry.get(o.geometry).push(o);
    }
    let pending=[], vertices=0;
    const flush = () => {
      if(pending.length<=2)pending.forEach(copy);
      else {
        const geometries=pending.map(o=>o.geometry.clone().applyMatrix4(o.matrixWorld));
        const joined=mergeGeometries(geometries,false);
        if(joined)put(group,new T.Mesh(joined,m));
        else pending.forEach(copy);
        for (const g of geometries) g.dispose();
      }
      vertices=0;pending=[];
    };
    for(const [g,list] of byGeometry){
      if(list.length>3) {
        const obj=new T.InstancedMesh(g,m,list.length);
        list.forEach((o,i)=>obj.setMatrixAt(i,o.matrixWorld));
        obj.instanceMatrix.needsUpdate=true;
        put(group,obj);
      } else {
        for(const o of list){
          const count=g.attributes.position.count;
          if(count>56000){copy(o);continue;}
          if(vertices+count>112000)flush();
          pending.push(o);vertices+=count;
        }
      }
    }
    flush();
  }
  return {architecture,site};
}

function reportError(err) {
  console.error(err);
  document.body.classList.add('loading');
  el('loading').hidden=false;
  el('progress').hidden=true;
  el('status').textContent='三维视图未能打开';
  el('error').hidden=false;
  el('error').textContent=(err?.message || '无法载入模型') + '。请使用开启硬件加速的新版浏览器，在本机直接打开完整 HTML 文件。';
}

async function start() {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.04;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();reportError(Error('显卡连接已中断，刷新后可重试'));
  });
  canvas.addEventListener('webglcontextrestored',()=>location.reload());

  let binary=await unpack();
  el('status').textContent='正在装配建筑与场地';
  await new Promise(done=>setTimeout(done,0));
  let gltf=await new GLTFLoader().parseAsync(binary,'');
  binary=null;
  const {architecture,site}=batch(gltf.scene);
  gltf=null;
  const scene=new T.Scene();
  scene.add(architecture,site);
  const ground=addLighting(scene,renderer);
  ground.visible=site.children.length===0;
  el('grounds').hidden=site.children.length===0;
  const perspective=new T.PerspectiveCamera(41,1,.085,1800);
  const mapCamera=new T.OrthographicCamera(-125,125,95,-95,.5,1100);
  let camera=perspective;
  const controls=new OrbitControls(camera,canvas);
  controls.screenSpacePanning=true;
  controls.zoomToCursor=true;
  controls.rotateSpeed=.64;
  controls.panSpeed=.80;
  controls.zoomSpeed=.83;
  controls.minDistance=.35;
  controls.maxDistance=930;
  controls.minZoom=.38;
  controls.maxZoom=76;
  controls.maxPolarAngle=rad(100);
  const north=el('north');
  const focus=new T.Raycaster();
  const dialog=el('about');
  let current='overview',dirty=false,fly=null,drawn=false,moved=false;
  let walking=false,lastWalk=0,canWalk=null;
  const keys=new Set(),fingers=new Map(),padTouches=new Map();
  const walkHint=el('walkHint'),walkPad=el('walkPad');
  function clearWalk() {
    keys.clear();fingers.clear();padTouches.clear();lastWalk=0;
    for(const b of walkPad.querySelectorAll('button'))b.classList.remove('held');
  }
  function walkStep(){
    const now=performance.now(),dt=Math.min(.075,(now-lastWalk)/1000);
    lastWalk=now;
    const held=new Set([...keys,...padTouches.values()]);
    const ahead=Number(held.has('w'))-Number(held.has('s'));
    const right=Number(held.has('d'))-Number(held.has('a'));
    const yaw=camera.rotation.y;
    const speed=dt*1.64/Math.max(1,Math.hypot(ahead,right));
    walkWithin(camera.position,speed*(right*Math.cos(yaw)-ahead*Math.sin(yaw)),
      speed*(right*Math.sin(yaw)+ahead*Math.cos(yaw)),canWalk);
    moved=true;invalidate();
  }
  function engage(){
    if(!lastWalk)lastWalk=performance.now()-16;
    invalidate();
  }
  function finishKey(){
    if(!keys.size&&!padTouches.size)lastWalk=0;
  }
  const angleLimit=rad(83);
  function changeLens(factor){
    if(!Number.isFinite(factor))return;
    camera.zoom=T.MathUtils.clamp(camera.zoom*factor,.78,3.5);
    camera.updateProjectionMatrix();moved=true;invalidate();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!walking||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,[e.clientX,e.clientY]);
    if(document.activeElement instanceof HTMLSelectElement)document.activeElement.blur();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!walking||!fingers.has(e.pointerId))return;
    const [x,y]=fingers.get(e.pointerId);
    if(fingers.size===1){
      const sensitivity=1.75/(Math.max(300,Math.min(canvas.clientWidth,canvas.clientHeight))*camera.zoom);
      camera.rotation.y-=(e.clientX-x)*sensitivity;
      camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-(e.clientY-y)*sensitivity,-angleLimit,angleLimit);
    }else if(fingers.size===2){
      const [u,v]=[...fingers].find(([id])=>id!==e.pointerId)[1];
      changeLens(Math.hypot(e.clientX-u,e.clientY-v)/Math.max(1,Math.hypot(x-u,y-v)));
    }
    fingers.set(e.pointerId,[e.clientX,e.clientY]);
    moved=true;invalidate();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>fingers.delete(e.pointerId));
    walkPad.addEventListener(event,e=>{
      padTouches.delete(e.pointerId);finishKey();
      const active=new Set(padTouches.values());
      for(const b of walkPad.querySelectorAll('button'))b.classList.toggle('held',active.has(b.dataset.move));
    });
  }
  canvas.addEventListener('wheel',e=>{
    if(!walking)return;
    e.preventDefault();
    changeLens(Math.exp(-e.deltaY*(e.deltaMode===1 ? .04 : .0013)));
  },{passive:false});
  for(const b of walkPad.querySelectorAll('button')){
    b.onpointerdown=e=>{
      if(!walking)return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      padTouches.set(e.pointerId,b.dataset.move);
      b.classList.add('held');engage();
    };
    b.oncontextmenu=e=>e.preventDefault();
  }
  window.addEventListener('keyup',e=>{keys.delete(e.key.toLowerCase());finishKey();});
  window.addEventListener('blur',clearWalk);
  document.addEventListener('visibilitychange',clearWalk);

  // Project the same centre samples used by road_check.py. The graphic
  // stays on the plan, including segments hidden under the two canopies.
  const traceCanvas=el('traces'), traceCtx=traceCanvas.getContext('2d');
  const traceSwitch=el('traceSwitch');
  const routes=Object.entries(registeredRoutes).map(([name,pts])=>({
    type:name.includes('横过')?2:name==='北门校道内侧'?1:0, pts:pts.map(([x,y])=>vec(x,y,.016))
  }));
  const scratch=new T.Vector3();
  function paintTrace(){
    const allowed=site.visible && current==='roads';
    el('keybox').hidden=!allowed;
    const active=allowed && traceSwitch.getAttribute('aria-pressed')==='true';
    traceCanvas.hidden=el('traceLegend').hidden=!active;
    if(!active)return;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(traceCanvas.width!==canvas.width || traceCanvas.height!==canvas.height) {
      traceCanvas.width=canvas.width;traceCanvas.height=canvas.height;
    }
    const ctx=traceCtx;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.lineJoin='round';ctx.lineCap='round';
    const w=Math.min(5,Math.max(1.8,width/420)*Math.pow(camera.zoom,.34));
    for(const outline of [true,false]){
      for(const route of routes){
        ctx.beginPath();
        route.pts.forEach((p,i)=>{
          const v=scratch.copy(p).project(camera), x=(v.x+1)*width/2,y=(1-v.y)*height/2;
          if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        });
        ctx.lineWidth=w*(outline?1.68:1);
        ctx.strokeStyle=outline?'rgba(255,255,252,.95)':['#13b8a4','#ff9842','#9674ff'][route.type];
        ctx.stroke();
      }
    }
  }
  traceSwitch.onclick=()=>{traceSwitch.setAttribute('aria-pressed',String(traceSwitch.getAttribute('aria-pressed')!=='true'));invalidate();};
  function draw(){
    dirty=false;
    if(walking&&(keys.size||padTouches.size))walkStep();
    if(fly){
      const f=Math.min(1,(performance.now()-fly.start)/fly.duration);
      const t=f*f*(3-2*f);
      controls.target.lerpVectors(fly.a,fly.b,t);
      camera.position.lerpVectors(fly.from,fly.to,t);
      controls.update();
      if(f<1)invalidate();else fly=null;
    }
    // North is 20.8 degrees left of the building's +Y in the local frame.
    north.style.transform='rotate('+(T.MathUtils.radToDeg(walking?camera.rotation.y:controls.getAzimuthalAngle())-20.8)+'deg)';
    // Preserve separation of asphalt, paint and curbs at campus scale.
    if(camera===perspective){
      const near=walking ? .021 : Math.min(3,Math.max(.035,controls.getDistance()*.007));
      if(Math.abs(camera.near-near)>.001){camera.near=near;camera.updateProjectionMatrix();}
    }
    renderer.render(scene,camera);
    paintTrace();
    if(!drawn) {
      drawn=true;document.body.classList.remove('loading');el('loading').hidden=true;
    }
  }
  function invalidate(){
    if(!dirty){dirty=true;requestAnimationFrame(draw);}
  }
  function stop(){fly=null;moved=true;}
  controls.addEventListener('change',invalidate);
  controls.addEventListener('start',stop);

  function position(name) {
    const [eye,look,angle]=poses[name];
    const target=vec(...look),pos=vec(...eye);
    const aspect=perspective.aspect;
    // Portrait framing favours the double window. Landscape sees both counters.
    if(name==='arrival' && aspect<.98)target.copy(vec(-7.28,-11.84,1.91));
    let horizontal=rad(angle);
    if(aspect<1.35 && !indoor.has(name) && name!=='courtyard') {
      const k=Math.min(1.68,Math.sqrt(1.35/aspect));
      pos.sub(target).multiplyScalar(k).add(target);
      horizontal=2*Math.atan(Math.tan(horizontal/2)/k);
    }
    const vertical=2*Math.atan(Math.tan(horizontal/2)/aspect);
    const vfov=Math.max(29,Math.min(indoor.has(name)?100:80,T.MathUtils.radToDeg(vertical)));
    return {pos,target,vfov};
  }
  function frameMap(w,h) {
    const top=el('head').getBoundingClientRect().bottom;
    const bottom=h-el('bottom').getBoundingClientRect().top;
    const available=Math.max(h*.34,h-2*Math.max(top,bottom)-18);
    const scale=Math.max(253/w,170/available);
    Object.assign(mapCamera,{left:-w*scale/2,right:w*scale/2,top:h*scale/2,bottom:-h*scale/2});
    mapCamera.updateProjectionMatrix();
  }
  function select(name,refit=false) {
    fly=null;current=name;moved=false;
    clearWalk();walking=indoor.has(name);
    controls.enabled=!walking;
    document.body.classList.toggle('walking',walking);
    const room=name==='lobby'?'hall':name;
    canWalk=walking ? makeWalkPlan(interiorViews[room][1]) : null;
    roomSelect.value=walking?room:'';
    el('insideName').textContent=walking?interiorViews[room][0]:'进入室内';
    el('insidePicker').title=walking?interiorViews[room][0]+' · 切换室内空间':'选择室内空间';
    el('insidePicker').dataset.active=String(walking);
    walkHint.hidden=walkPad.hidden=!walking;
    const nearCounters=['hall','arrival','service','pharmacy','triage'].includes(room);
    el('counterNav').hidden=!nearCounters;
    el('walkNote').hidden=nearCounters;
    walkHint.classList.toggle('counters',nearCounters);
    for(const b of el('counterNav').children)b.setAttribute('aria-pressed',String(b.dataset.room===room));
    el('grounds').title=walking?'显示或隐藏场地（Shift + S）':'显示或隐藏场地（S）';
    renderer.toneMappingExposure=walking?1.17:1.04;
    scene.environmentIntensity=walking ? .88 : .72;
    if(!refit && roadViews.has(name) && !site.visible && site.children.length)toggleSite();
    camera=name==='roads'?mapCamera:perspective;
    controls.object=camera;
    camera.zoom=1;
    const {pos,target,vfov}=position(name);
    controls.target.copy(target);
    camera.position.copy(pos);
    if(camera===perspective)camera.fov=vfov;
    camera.updateProjectionMatrix();
    if(walking){
      camera.rotation.order='YXZ';camera.lookAt(target);
    }else controls.update();
    for(const b of views)b.setAttribute('aria-current',String(b.dataset.view===current));
    const selected=Array.from(gallery.options).find(o=>o.value===current);
    gallery.value=selected?current:'';
    el('galleryLabel').textContent=selected?selected.dataset.short:'图集';
    el('galleryPicker').setAttribute('aria-current',String(!!selected));
    invalidate();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(3300000/(w*h)));
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
    perspective.aspect=w/h;
    frameMap(w,h);
    if(!moved) select(current,true);
    else {
      if(camera===perspective)camera.fov=position(current).vfov;
      camera.updateProjectionMatrix();invalidate();
    }
  }
  function toggleSite(){
    site.visible=!site.visible;
    ground.visible=!site.visible || site.children.length===0;
    el('grounds').setAttribute('aria-pressed',String(site.visible));
    renderer.shadowMap.needsUpdate=true;
    invalidate();
  }
  function fullscreen(){
    if(!document.fullscreenEnabled)return;
    const req=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
    req?.catch(()=>{el('full').hidden=true;});
  }
  el('grounds').onclick=toggleSite;
  el('reset').onclick=()=>select(current);
  el('help').onclick=()=>{clearWalk();dialog.showModal();};
  el('close').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
  });
  el('full').hidden=!document.fullscreenEnabled;el('full').onclick=fullscreen;
  views.forEach(b=>b.onclick=()=>select(b.dataset.view));
  gallery.onchange=()=>{if(gallery.value)select(gallery.value);gallery.blur();};
  for(const b of el('counterNav').children)b.onclick=()=>{ select(b.dataset.room); b.blur(); };
  roomSelect.onchange=()=>{if(roomSelect.value)select(roomSelect.value);roomSelect.blur();};
  window.addEventListener('keydown',event=>{
    if(dialog.open||event.altKey||event.ctrlKey||event.metaKey||event.repeat)return;
    if(event.shiftKey && /^Digit[1-8]$/.test(event.code)){
      event.preventDefault();select(gallery.options[Number(event.code.at(-1))].value);return;
    }
    const key=event.key.toLowerCase();
    if(walking&&/^[wasd]$/.test(key)&&!event.shiftKey){
      event.preventDefault();keys.add(key);engage();return;
    }
    if(/^[1-9]$/.test(key)){event.preventDefault();select(views[+key-1].dataset.view);}
    if(key==='t' && current==='roads' && site.visible)traceSwitch.click();
    if(key==='s')toggleSite();
    if(key==='r')select(current);
    if(key==='f')fullscreen();
  });
  canvas.addEventListener('dblclick',event=>{
    if(walking)return;
    const rect=canvas.getBoundingClientRect();
    focus.setFromCamera(new T.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
    const hit=focus.intersectObjects(site.visible?[architecture,site]:[architecture],true)[0];
    if(!hit || hit.distance<.45)return;
    if(camera===mapCamera){
      const delta=hit.point.clone().sub(controls.target);
      camera.position.add(delta);
      controls.target.copy(hit.point);
      camera.zoom=Math.min(camera.zoom*2.2,controls.maxZoom);
      camera.updateProjectionMatrix();
      moved=true;controls.update();invalidate();return;
    }
    const next=hit.point.clone().lerp(camera.position,Math.max(.39,.42/hit.distance));
    moved=true;
    if(motion)fly={start:performance.now(),duration:390,from:camera.position.clone(),to:next,a:controls.target.clone(),b:hit.point};
    else {camera.position.copy(next);controls.target.copy(hit.point);controls.update();}
    invalidate();
  });
  window.addEventListener('resize',resize);
  const initial=location.hash.slice(1);
  if(Object.hasOwn(poses,initial))current=initial;
  window.addEventListener('hashchange',()=>{
    const next=location.hash.slice(1);
    if(Object.hasOwn(poses,next))select(next);
  });
  el('status').textContent='正在准备光照';
  resize();
}
start().catch(reportError);
