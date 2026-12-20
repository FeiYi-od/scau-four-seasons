// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
const $=id=>document.querySelector(id),main=$('main'),hint=$('#hint'),mode=$('#mode'),still=$('#still');
const {views,images}=JSON.parse($('#views').textContent);
const sections=[
 ['西湖 · 实拍对照',{nightdorm:'宿舍楼间夜景',balcony:'弧廊与停车区',plaza:'分类驿站与华山路',nightlake:'西湖夜景',bridge:'石拱桥',stands:'西看台正面',fieldback:'运动场后三栋楼'}],
 ['新学活 · 华山学生活动中心',{activity:'圆厅与折形侧翼',rear:'宿舍区方向',AC1:'圆厅 · 揭顶俯视',fair:'招聘会与舞台',career:'109 · 业问就业大厅',talk:'107 · 宣讲室'}],
 ['利寅楼与标本园',{li:'利寅楼 · 平顶',porch:'前廊与栏杆',study:'首层内景',proposal:'攒尖顶 · 修缮方案',garden:'标本园',LY1:'一层 · 办公室与后院',LY2:'二层 · 露台',LY3:'三层 · 方塔'}],
 ['原农林化学馆与原农学馆',{pair:'两馆前庭',chem:'二号楼',agro:'三号楼',hall:'二号楼门厅',office:'三号楼办公室'}],
 ...['C2','C3'].map((p,i)=>[(i?'三':'二')+'号楼 · 分层',Object.fromEntries(['首层','二层','三层','四层'].map((s,k)=>[p+(k+1),s+'俯视']))]),
 ['场地与楼群',{track:'华山运动场',pool:'双泳池与看台',west:'华山路与宿舍',lake:'西湖沿岸',court:'12、13 栋内院',north:'北部院落',south:'工程楼群',teach1:'教一 · 南立面',teach2:'教二 · 北侧窗墙',wood:'木材实践基地',campus:'全区总览'}]];
const buttons=new Map(),keys=new Set(),layers=[];
let current='li',renderer,camera,controls,scene,ready=false,busy=false,live=false,dirty=false;
const vec=p=>new T.Vector3(p[0],p[2],-p[1]);
function resize(){
 if(!renderer)return;
 const w=main.clientWidth,h=main.clientHeight;
 camera.aspect=w/h;
 camera.fov=T.MathUtils.radToDeg(2*Math.atan(18/views[current][2]/Math.min(1.6,w/h)));
 camera.updateProjectionMatrix();
 renderer.setSize(w,h,false);dirty=true;
}
function show(key){
 current=key;buttons.forEach((b,k)=>b.setAttribute('aria-selected',String(k===key)));
 if(images[key])still.src='data:image/jpeg;base64,'+images[key];
 if(!busy)hint.textContent=live?'拖动旋转 · 右键平移 · 滚轮缩放 · WASD 移动 · Q/E 升降 · R 复位':'模型渲染　/　'+buttons.get(key).textContent;
 if(!ready)return;
 const night=key.startsWith("night");scene.background.set(night?0x354361:0xc1d9ea);scene.children.forEach(o=>{if(o.isHemisphereLight)o.intensity=night ? .53 : 1.99;if(o.isDirectionalLight)o.intensity=night ? .26 : 2.24;});
 for(const [tag,node] of layers){
  node.visible=tag==='ALT'?key==='proposal':!(tag.slice(0,2)===key.slice(0,2)&&tag>key);
 }
 const [eye,at]=views[key];camera.position.copy(vec(eye));controls.target.copy(vec(at));
 camera.near=key==='campus'?1:.055;resize();controls.update();dirty=true;
}
function simplify(root){
 root.updateMatrixWorld(true);
 const batches=new Map();
 root.traverse(o=>{
  const hit=o.name.match(/^(C[23][X1-4]|AC[1X]|LY[123]|ALT)_/);
  if(hit)layers.push([hit[1],o]);
  if(!o.isMesh)return;
  o.material.side=T.DoubleSide;
  const id=o.geometry.uuid+'_'+o.material.uuid;
  if(!batches.has(id))batches.set(id,[]);
  batches.get(id).push(o);
 });
 for(const items of batches.values()){
  if(items.length<7)continue;
  const groups=new Map();
  for(const item of items){
   const v=item.matrixWorld.elements,id=Math.floor(v[12]/138)+'/'+Math.floor(v[14]/138);
   if(!groups.has(id))groups.set(id,[]);groups.get(id).push(item);
  }
  for(const g of groups.values()){
   const m=new T.InstancedMesh(g[0].geometry,g[0].material,g.length);
   g.forEach((a,i)=>{m.setMatrixAt(i,a.matrixWorld);a.removeFromParent()});
   m.computeBoundingSphere();scene.add(m);
  }
 }
 scene.add(root);
}
async function load(){
 busy=true;mode.disabled=true;hint.textContent='正在解压本地模型…';
 try{
  await new Promise(r=>setTimeout(r,80));
  const encoded=$('#data').textContent,parts=[];
  for(let i=0;i<encoded.length;i+=524288){
   const s=atob(encoded.slice(i,i+524288)),bytes=new Uint8Array(s.length);
   for(let j=0;j<s.length;j++)bytes[j]=s.charCodeAt(j);
   parts.push(bytes);
  }
  const buf=await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.45));
  renderer.domElement.hidden=true;main.prepend(renderer.domElement);
  scene=new T.Scene();scene.background=new T.Color(0xc1d9ea);
  camera=new T.PerspectiveCamera(48,1,.05,2400);
  controls=new OrbitControls(camera,renderer.domElement);
  controls.minDistance=.15;controls.maxDistance=1470;controls.maxPolarAngle=Math.PI*.96;
  controls.addEventListener('change',()=>dirty=true);
  scene.add(new T.HemisphereLight(0xfff7ed,0xd3d7db,1.99));
  const sun=new T.DirectionalLight(0xffe2b7,2.24);sun.position.set(3,6,4);scene.add(sun);
  const gltf=await new GLTFLoader().parseAsync(buf,'');simplify(gltf.scene);
  ready=true;requestAnimationFrame(frame);
 }catch(e){console.error(e);hint.textContent='三维未能加载，请使用支持 WebGL 2 的桌面浏览器。可继续查看渲染图。'}
 finally{busy=false;mode.disabled=false}
}
let last=0;
function frame(now){
 const dt=Math.min(.045,(now-last)/1000);last=now;requestAnimationFrame(frame);
 if(!live)return;
 if(keys.size){
  const forward=camera.getWorldDirection(new T.Vector3()),right=new T.Vector3().crossVectors(forward,camera.up).normalize();
  const v=new T.Vector3().addScaledVector(forward,Number(keys.has('w'))-Number(keys.has('s'))).addScaledVector(right,Number(keys.has('d'))-Number(keys.has('a')));
  v.y+=Number(keys.has('e'))-Number(keys.has('q'));
  v.multiplyScalar(dt*Math.max(2,controls.getDistance()*.29));
  camera.position.add(v);controls.target.add(v);controls.update();dirty=true;
 }
 if(dirty){renderer.render(scene,camera);dirty=false}
}
for(const [title,items] of sections){
 const h=document.createElement('h3');h.textContent=title;$('nav').append(h);
 for(const [k,s] of Object.entries(items)){
  const b=document.createElement('button');b.textContent=s;b.dataset.key=k;b.onclick=()=>show(k);
  $('nav').append(b);buttons.set(k,b);
 }
}
mode.onclick=async()=>{
 if(!ready)await load();
 if(!ready)return;
 live=!live;renderer.domElement.hidden=!live;still.hidden=live;
 mode.textContent=live?'查看渲染':'进入三维';show(current);
};
addEventListener('keydown',e=>{if(live&&e.key.toLowerCase()==='r')show(current);if(/^[wasdqe]$/i.test(e.key))keys.add(e.key.toLowerCase())});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
addEventListener('blur',()=>keys.clear());addEventListener('resize',resize);
show('nightlake');
