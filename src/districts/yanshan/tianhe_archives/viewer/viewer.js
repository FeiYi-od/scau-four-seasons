// SPDX-License-Identifier: MIT
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import views from './views.json';
const $=s=>document.querySelector(s),canvas=$('canvas'),shot=$('#shot'),load=$('#load');
const items=[
 ['front','南立面','按实拍校对门廊、立柱和窗格，层高为估算。'],
 ['street','沿街','翼楼与屋面细部为推定。'],
 ['aerial','鸟瞰','主楼与两翼依规划核实图建模，屋面设备为示意。'],
 ['roads','周边路网','紫薇路、玉泉南路及院道参照总图，标线和树位为示意。'],
 ['gate','院门','门岗与伸缩门参照正面照片，开合程度为演示。'],
 ['detail','门廊','参考华农校医院参观照，含两侧坡道与四级踏步。'],
 ['lobby','一楼前台','前台与查阅大厅楼层有据，布局、饰面与导视为推定。'],
 ['reading','查阅区','查阅终端、书架、座席按功能示意。'],
 ['prelude','抗战展序厅','2025 年二楼 3 号厅，展板内容以图形示意。'],
 ['gallery','抗战展厅','2025 年二楼 3 号厅，参考实拍复原吊饰和展柜。'],
 ['kapok','红棉展','2026 年同一展厅的另一套展陈，画作为程序绘制的示意。'],
 ['family','家风展','按实拍复原展墙，具体厅号未核实，借用二楼空间展示。'],
 ['lecture','九楼报告厅','层位和舞台有公开依据，座席及尺度为示意。']
];
const plates=JSON.parse($('#plates').textContent),V=([x,y,z])=>new T.Vector3(x,z,-y);
let active=0,live=false,model,controls,renderer,camera,scene,sun,sky,ready,resetting=false,offset=0;
const buttons=items.map(([key,title],i)=>{
 const b=document.createElement('button');b.textContent=title;b.onclick=()=>select(i);$('nav').append(b);return b;
});
function select(i){
 active=(i+items.length)%items.length;
 const [key,title,note]=items[active];
 buttons.forEach((b,i)=>b.classList.toggle('sel',i===active));buttons[active].scrollIntoView({block:'nearest',inline:'nearest'});
 $('#num').textContent=String(active+1).padStart(2,'0');$('h2').textContent=title;$('#note').textContent=note;
 shot.src='data:image/jpeg;base64,'+plates[key];shot.alt=title+' · 模型渲染';
 if(model&&live)place();
}
function draw(){
 if(!(live&&model&&!resetting))return;
 const near=Math.max(.04,Math.min(6,(camera.position.y-49)*.067));
 if(camera.near!==near){
   camera.near=near;camera.updateProjectionMatrix();
   camera.projectionMatrix.elements[9]=offset*2*Math.min(1.7,camera.aspect);
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 }
 renderer.render(scene,camera)
}
function resize(){
 if(!model||!live)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(w*h===0)return;
 renderer.setSize(w,h,false);camera.aspect=w/h;
 const focal=views[items[active][0]][2];
 camera.fov=360/Math.PI*Math.atan(18/(Math.min(1.70,Math.max(.87,camera.aspect))*focal));
 camera.updateProjectionMatrix();camera.projectionMatrix.elements[9]=offset*2*Math.min(1.70,camera.aspect);
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();draw();
}
function place(){
 resetting=true;
 const key=items[active][0],[eye,target,lens,shift]=views[key],indoor=active>=6;
 const set=key==='kapok'?'EX26':key==='family'?'EXF':'EX25';
 for(const obj of model.children){
   if(obj.name.startsWith('EX')){
     obj.visible=obj.name.startsWith(set);
     if(obj.name==='EX26'||obj.name==='EXF')obj.scale.setScalar(1);
   }
   if(obj.name.includes('树形'))obj.visible=!indoor;
 }
 sun.intensity=indoor?1.1:2.34;sky.intensity=indoor?1.31:1.03;
 scene.environmentIntensity=indoor?.62:.29;
 renderer.shadowMap.needsUpdate=true;
 controls.target.copy(V(target));camera.position.copy(V(eye));controls.update();
 offset=shift;resetting=false;resize();
}
async function init(){
 if(!window.DecompressionStream)throw Error('请使用新版 Edge 或 Chrome');
 renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 scene=new T.Scene();camera=new T.PerspectiveCamera(46,1,.041,801);
 const env=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
 scene.environment=pmrem.fromScene(env,.05).texture;env.dispose();pmrem.dispose();
 controls=new OrbitControls(camera,canvas);controls.minDistance=.11;controls.maxDistance=310;
 controls.addEventListener('change',draw);controls.addEventListener('start',()=>{if(offset){offset=0;resize()}});
 sky=new T.HemisphereLight(0xfff7e9,0xdcd3c4,1.6);scene.add(sky);
 sun=new T.DirectionalLight(0xffefd8,2.7);sun.position.set(-59,95,65);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-58,right:58,top:58,bottom:-58,near:.5,far:256});
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0002;sun.shadow.normalBias=.033;
 scene.add(sun);scene.fog=new T.FogExp2(0xd5dddc,.00168);
 const raw=atob($('#glb').textContent.trim()),arr=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);
 const bin=await new Response(new Blob([arr]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const gltf=await new GLTFLoader().parseAsync(bin,'');model=gltf.scene;
 model.traverse(o=>{if(!o.isMesh)return;
  const tree=(o.parent.name+o.name).includes('树形');
  o.castShadow=!tree&&!o.material.transparent;o.receiveShadow=true;
  if(o.material.transparent)o.material.depthWrite=false;
 });
 scene.add(model);window.addEventListener('resize',resize);
}
async function mode(x){
 live=x;canvas.hidden=!x;shot.hidden=x;
 $('#still').classList.toggle('sel',!x);$('#space').classList.toggle('sel',x);
 $('#hint').textContent=x?'拖动旋转 · 滚轮缩放 · 右键平移 · WASD 移动 · QE 升降':'← → 切换视角';
 if(!live){load.hidden=true;return}
 load.hidden=false;
 try{await (ready??=init());if(live)place();load.hidden=true}
 catch(e){console.error(e);mode(false);load.textContent='三维加载失败，请使用支持 WebGL 2 的新版浏览器。';load.hidden=false}
}
$('#still').onclick=()=>mode(false);$('#space').onclick=()=>mode(true);$('#home').onclick=()=>select(active);
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(active+(e.key==='ArrowRight'?1:-1));return}
 if(!model||!live)return;const k=e.key.toLowerCase();
 if(k==='r'){place();return}
 const f=camera.getWorldDirection(new T.Vector3());f.y=0;f.normalize();
 const r=new T.Vector3(-f.z,0,f.x),d={w:f,s:f.clone().negate(),a:r.clone().negate(),d:r,q:new T.Vector3(0,-1,0),e:new T.Vector3(0,1,0)}[k];
 if(!d)return;d.multiplyScalar((active>=6?.18:.56)*(e.shiftKey?3:1));camera.position.add(d);controls.target.add(d);controls.update();draw();
});
select(0);
