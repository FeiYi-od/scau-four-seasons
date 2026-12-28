// SPDX-License-Identifier: MIT
import {lakeTrial} from './lakeside.mjs';
import {sailing} from './sail.js';
import * as T from 'three';
import {readRigs,createRig} from './rig.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {createLake} from './lake.js';
import {paintFinish,illumination} from './finish.js';

const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const byId=id=>document.getElementById(id);
const view=$('#view'),progress=$('#progress'),stage=$('#stage'),credits=$('#credits');
const v=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=T.MathUtils.clamp;
let lighting,sail,scene,camera,renderer,controls,rig,model,lake,keyLight;
let width=0,height=0,frame=0,tween=null,atPreset=true,mode='full';
let lost=false,busy=true,wet=false;
const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
function press(attr,value){
  $$('[data-'+attr+']').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset[attr]===value)));
}

function notice(text,failed=false){
  progress.hidden=!text;
  $('.loader').hidden=failed;
  $('#progress p').textContent=text||'';
  busy=!!text;
  for(const b of $$('main button,footer button,[data-view],select,input')) b.disabled=busy;
  if(controls)controls.enabled=!busy;
}

function init(){
  renderer=new T.WebGLRenderer({canvas:view,alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.setClearColor(0,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  camera=new T.OrthographicCamera(-1,1,1,-1,.1,740);
  camera.position.set(0,20,250);
  scene=new T.Scene();

  const studio=new RoomEnvironment();
  const pmrem=new T.PMREMGenerator(renderer);
  scene.environment=pmrem.fromScene(studio,.034).texture;
  scene.environmentIntensity=.36;
  studio.dispose();pmrem.dispose();
  keyLight=new T.DirectionalLight(0xffe6c9,2.42);
  keyLight.castShadow=true;
  keyLight.shadow.mapSize.set(2048,2048);
  keyLight.shadow.bias=-.00016;
  keyLight.shadow.normalBias=.024;
  scene.add(keyLight,keyLight.target);
  lighting=illumination(scene,renderer,keyLight);
  lake=createLake(scene);
  controls=new OrbitControls(camera,view);
  controls.zoomToCursor=true;
  controls.zoomSpeed=1.16;
  controls.rotateSpeed=.64;
  controls.panSpeed=.9;
  controls.enableDamping=false;
  controls.screenSpacePanning=true;
  rig=createRig({scene,camera,view,stage,press,redraw:invalidate,
    onboard:()=>sail?.active(),authorized:r=>sail?.hasSeat(r),onShot:(tip,main,picked)=>sail.shot(tip,main,picked),
    focus(next){
      if(sail?.active())return;
      mode=next;atPreset=true;
      const goal=preset();
      shadows(goal);
      fly(goal,!busy);
    },
    follow(){if(!sail?.active()&&atPreset)fly(preset(),false)}
  });
  let interacting=false;
  controls.addEventListener('start',()=>{interacting=true;tween=null});
  controls.addEventListener('end',()=>{interacting=false});
  controls.addEventListener('change',()=>{if(interacting)manual();invalidate()});
  view.addEventListener('webglcontextlost',e=>{
    e.preventDefault();lost=true;notice('显卡连接暂时中断，正在恢复…');
  });
  view.addEventListener('webglcontextrestored',()=>{
    lost=false;if(model){notice(null);controls.enabled=!sail?.active();shadows(preset());invalidate()}
  });
  new ResizeObserver(resize).observe(stage);
  resize();
}
function shadows({target},override=0){
  const size=override?override:mode==='full'||!atPreset?69:mode==='bridge'||mode==='stern'?30:14;
  const center=size===69?v(0,7,0):target;
  keyLight.position.copy(center).add(v(-74,134,86));
  keyLight.target.position.copy(center);
  Object.assign(keyLight.shadow.camera,{left:-size,right:size,top:size,bottom:-size,near:9,far:285});
  keyLight.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.needsUpdate=true;
}
// Local GLB payloads use gzip. No fetch, file server, CDN or worker needed.
async function inflate(id){
  const str=byId(id).textContent;
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(str);
  else{
    bytes=new Uint8Array(Math.floor(str.length/4)*3-(str.endsWith('==')?2:str.endsWith('=')?1:0));
    for(let i=0;i<str.length;i+=262144){
      const block=atob(str.slice(i,i+262144));
      for(let j=0;j<block.length;j++)bytes[i*3/4+j]=block.charCodeAt(j);
    }
  }
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
async function unpack(id){
  const glb=await inflate(id);
  const data=await new GLTFLoader().parseAsync(glb,'');

  const seen=new Set(),weather=paintFinish();
  data.scene.updateMatrixWorld(true);
  data.scene.traverse(obj=>{
    obj.matrixAutoUpdate=false;
    if(!obj.isMesh)return;
    if(!obj.geometry.boundingSphere)obj.geometry.computeBoundingSphere();
    obj.castShadow=obj.receiveShadow=true;
    const mats=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const m of mats){
      if(seen.has(m))continue;
      seen.add(m);
      if(m.isMeshStandardMaterial)weather(m);
      if(m.map)m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      m.roughness=Math.max(.17,m.roughness);
      m.side=T.DoubleSide;
      m.shadowSide=T.FrontSide;
    }
  });
  return data.scene;
}
async function load(){
  notice('正在读取雪风号…');
  try{
    const body=await unpack('model');
    const rigs=readRigs(body);
    model=body;scene.add(model);
    rig.enable(rigs);
    const trial=byId('survey')?await lakeTrial(inflate):null;
    sail=sailing({trial,scene,model,rig,rigs,view,controls,renderer,shadows,redraw:invalidate,press,lake,wet:()=>wet,cancel:()=>{tween=null}});
    if(__CHECK__)window.inspectModel={sail,rigs,model,camera,controls,scene,renderer,rig,ray:new T.Raycaster()};
    if(!lost)notice(null);
    if(location.hash==='#chase'||(trial&&!location.hash))sail.setMode('chase');
    if(location.hash==='#helm')sail.setMode('helm');
    if(location.hash==='#aboard')sail.setMode('walk');
    if(location.hash==='#ensign')rig.show('ensign');
  }catch(error){
    console.error(error);
    notice('无法读取模型。请在较新版本的 Chrome 或 Edge 中打开完整的离线文件。',true);
  }
}
function preset(){
  const wide=width/height>1.04;
  let target,dir,span,minHeight;
  const detail=rig.preset(wide);
  if(detail)({target,dir,span,minHeight}=detail);
  else if(mode==='ensign'){
    target=v(26.1,19.75,.59);dir=v(.24,.08,1);
    span=wide?7.5:5.6;minHeight=4.7;
  }else if(mode==='bridge'){
    target=v(-21,9.2,0);dir=v(-.71,.25,1);
    span=wide?35:20;minHeight=17;
  }else if(mode==='stern'){
    target=v(43.8,3.4,0);dir=v(.76,.38,1);
    span=wide?39:30;minHeight=20;
  }else{
    target=v(0,wet?8.6:7.5,0);
    dir=wide?v(-.32,.304,1):v(-1.68,.68,1);
    span=wide?122:77;
    minHeight=wide?34:68;
  }
  const margin=$('.zoom').getBoundingClientRect().top-stage.getBoundingClientRect().top;
  const usable=Math.max(height*.55,margin-20);
  span=Math.max(span,minHeight*width/usable);
  dir.normalize();
  const offset=wide?(mode==='full'?0:-14):mode==='full'?28:-18;
  if(offset)target.addScaledVector(v(0,1,0).projectOnPlane(dir).normalize(),offset*span/width);
  return {target,dir,zoom:width/span};
}
function resize(){
  const old=width;
  width=Math.max(1,stage.clientWidth);height=Math.max(1,stage.clientHeight);
  renderer.setSize(width,height,false);
  camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;
  controls.minZoom=width/222;
  controls.maxZoom=Math.max(width/1.14,height/.89);
  if(sail?.active()){invalidate();return}
  if(atPreset&&model)fly(preset(),false);
  else{
    if(old)camera.zoom=clamp(camera.zoom*width/old,controls.minZoom,controls.maxZoom);
    camera.updateProjectionMatrix();
    controls.update();invalidate();
  }
}
function manual(){
  if(atPreset&&mode!=='full'){atPreset=false;shadows(preset())}
  tween=null;atPreset=false;
  $('#pin').hidden=true;
}
function pose(target,dir,zoom){
  camera.zoom=clamp(zoom,controls.minZoom,controls.maxZoom);
  camera.updateProjectionMatrix();
  controls.target.copy(target);
  camera.position.copy(target).addScaledVector(dir,250);
  controls.update();
}
function fly(to,animate=true){
  tween=null;
  if(!animate||motion.matches||document.hidden){
    pose(to.target,to.dir,to.zoom);
  }else{
    const start=camera.position.clone().sub(controls.target).normalize();
    const rotation=new T.Quaternion().setFromUnitVectors(start,to.dir);
    tween={begin:performance.now(),origin:controls.target.clone(),start,rotation,z:camera.zoom,to};
  }
  invalidate();
}
function invalidate(){
  if(!frame)frame=requestAnimationFrame(render);
}
function render(now){
  frame=0;
  if(!model||lost)return;
  if(tween){
    const {begin,origin,start,rotation,z,to}=tween;
    const t=clamp((now-begin)/520,0,1);
    const k=t*t*(3-2*t);
    const zoom=z*Math.pow(to.zoom/z,k);
    // Move faster in the wide part of the transition.
    const f=k*to.zoom/((1-k)*z+k*to.zoom);
    pose(origin.clone().lerp(to.target,f),start.clone().applyQuaternion(new T.Quaternion().slerp(rotation,k)),zoom);
    if(t>=1)tween=null;
    else invalidate();
  }

  const changed=rig.tick(now);
  if(changed)renderer.shadowMap.needsUpdate=true;
  if(sail?.active()){
    const eye=sail.frame(now);
    lighting(true,sail.state.heading,false,eye);
    renderer.render(scene,eye);
    invalidate();return;
  }
  lighting(false,0,wet,camera);
  lake.update(renderer,now,camera,motion.matches,changed);
  if(wet&&!motion.matches)invalidate();
  renderer.render(scene,camera);
  const full=mode==='full'&&atPreset;
  stage.classList.toggle('close',!full);
  rig.label(full&&!busy&&!tween);
}
function zoom(factor){
  manual();
  camera.zoom=clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom);
  camera.updateProjectionMatrix();controls.update();invalidate();
}

function water(show){
  wet=show;lake.show(wet);
  $('#water').setAttribute('aria-pressed',String(wet));
  stage.classList.toggle('wet',wet);
  controls.maxPolarAngle=wet?Math.PI*.498:Math.PI;
  if(atPreset)fly(preset());
  else {controls.update();invalidate()}
}
function bind(){
  $('#water').onclick=()=>water(!wet);
  $('#minus').onclick=()=>zoom(1/1.32);
  $('#plus').onclick=()=>zoom(1.32);
  $('#reset').onclick=()=>{if(wet)water(false);sail.reset()};
  document.addEventListener('keydown',e=>{
    if(sail?.active()||busy||credits.open||e.altKey||e.ctrlKey||e.metaKey)return;
    if(!e.target.matches('select,input')&&['Digit1','Digit2','Digit3'].includes(e.code)){
      sail.setMode(['helm','walk','chase'][Number(e.code.slice(-1))-1]);
    }
    if(e.key==='+'||e.key==='=')zoom(1.32);
    if(e.key==='-')zoom(1/1.32);
    if(e.key.toLowerCase()==='r')$('#reset').click();
  });
}
$('#info').onclick=()=>credits.showModal();
$('#close').onclick=()=>credits.close();
credits.addEventListener('click',e=>{if(e.target===credits)credits.close()});
$('#wide').hidden=!document.fullscreenEnabled;
$('#wide').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{$('#wide').hidden=true}
};
document.addEventListener('fullscreenchange',()=>{
  const full=!!document.fullscreenElement;
  const title=full?'退出全屏':'全屏';
  $('#wide').title=title;$('#wide').setAttribute('aria-label',title);
  $('#wide use').setAttribute('href',full?'#i-shrink':'#i-wide');
});

try{
  init();bind();load();
}catch(error){
  console.error(error);
  notice('三维显示启动失败。请在支持 WebGL 2 的 Chrome 或 Edge 中打开，并启用图形加速。',true);
}
