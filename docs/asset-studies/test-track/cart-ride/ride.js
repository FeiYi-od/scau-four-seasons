// SPDX-License-Identifier: GPL-3.0-only
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import model from 'original-cart';
import {campus} from '../campus.js';
import {Ride,scale,wheelSet} from './motion.js';
import {mounts} from './mounts.js';

const $=id=>document.getElementById(id);
const V=THREE.Vector3;
const {sin,cos,PI,min,max,exp,abs}=Math;
const clamp=(x,lo,hi)=>min(hi,max(lo,x));

async function run() {
  const canvas=$('screen');
  const scene=new THREE.Scene();
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'default'});
  const camera=new THREE.PerspectiveCamera(43,1,.037,300);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  scene.fog=new THREE.FogExp2(0xe5eee0,.013);
  scene.background=new THREE.Color(0xcde0ea);
  const sky=new THREE.Mesh(new THREE.SphereGeometry(204,36,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 vDir;',
      'void main(){ vec3 d=normalize(vDir);',
      'float t=smoothstep(-.04,.55,d.y);',
      'vec3 col=mix(vec3(.92,.94,.83),vec3(.24,.57,.89),t);',
      'col+=.29*pow(max(0.,dot(d,normalize(vec3(.87,.44,.41)))),12.);',
      'gl_FragColor=vec4(col,1.);',
      '#include <colorspace_fragment>',
      '}'
    ].join('\n')
  }));
  sky.renderOrder=-1;
  scene.add(sky);
  const env=new THREE.HemisphereLight(0xe0f4ff,0xffead5,1.86);
  const sun=new THREE.DirectionalLight(0xffebc8,2.05);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1536,1536);
  Object.assign(sun.shadow.camera,{left:-3.8,right:3.8,bottom:-3.8,top:3.8,near:.16,far:33});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.0002;
  sun.shadow.normalBias=.006;
  scene.add(env,sun,sun.target);
  const map=campus(scene);
  // The campus has pre-baked tree contact shadows. Limit the expensive
  // small-scale shadow pass to the moving vehicle.
  map.traverse(n=>{n.castShadow=false;});
  const group=new THREE.Group();
  group.name='购物车兜风';
  scene.add(group);
  const {scene:cart}=await new GLTFLoader().parseAsync(model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength),'');
  cart.rotation.y=-PI/2;
  cart.scale.setScalar(scale);
  const materials=new Set();
  cart.traverse(n=>{
    if(n.isMesh) {
      n.castShadow=true;n.receiveShadow=true;
      materials.add(n.material);
    }
  });
  // Use sky fill instead of a packaged HDR image for polished parts.
  for(const mat of materials) {
    if(mat.metalness>.6) mat.metalness=.42;
    mat.roughness=max(mat.roughness,.30);
  }
  group.add(cart);
  const wheels=wheelSet(cart);
  const anchors=mounts(group);
  const ride=new Ride();
  function contact(x,z,w,d,opacity) {
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.ShaderMaterial({
      uniforms:{alpha:{value:opacity}},transparent:true,depthWrite:false,
      vertexShader:'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 vP;uniform float alpha;void main(){gl_FragColor=vec4(.09,.14,.13,alpha*(1.-smoothstep(.02,1.,length(vP))));}'
    }));
    floor.rotation.x=-PI/2;floor.position.set(x,.016,z);
    group.add(floor);
  }
  contact(0,0,1.48,2.02,.27);

  for(const {caster} of wheels)contact(-caster.position.z*scale,(caster.position.x-.025)*scale,.24,.30,.32);
  const held=new Set(), touches=new Map();
  let view=2,orbit=0,pitch=0,scaleView=1,drag=null;
  let toastUntil=0,dirty=true,lap=0,last=0;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  function notify(message) {
    $('notice').textContent=message;
    $('notice').dataset.show=true;
    toastUntil=performance.now()+1700;
  }
  const views=Array.from(document.querySelectorAll('[data-view]'));
  function setView(i) {
    view=i;

    orbit=0;pitch=0;scaleView=1;dirty=true;
    views.forEach((e,k)=>e.setAttribute('aria-pressed',String(i===k)));
  }
  function setAuto(v) {
    ride.auto=v;
    $('auto').setAttribute('aria-pressed',String(v));
    $('auto').firstElementChild.textContent=v?'自动推行':'手动推行';
  }
  function toggleAuto() {
    setAuto(!ride.auto);
    notify(ride.auto?'已沿环线自动推行':'按住 ↑ 或「推行」前进');
  }
  function pause(value) {
    ride.paused=value;
    $('pauseIcon').setAttribute('d',value?'M7 5v14l11-7z':'M8 5v14M16 5v14');
    $('pause').setAttribute('aria-label',value?'继续':'暂停');
    $('pause').setAttribute('aria-pressed',String(value));
    dirty=true;
    if(value) notify('已暂停 · 可拖动查看小车');
    else $('notice').dataset.show=false;
  }
  function clear() {
    held.clear();touches.clear();drag=null;
    document.querySelectorAll('.held').forEach(e=>e.classList.remove('held'));
  }
  function reset(){
    clear();ride.reset();wheels.forEach(w=>w.reset());
    setView(2);setAuto(true);pause(false);lap=0;
    notify('已回到环线起点');
  }
  views.forEach((e,i)=>e.onclick=()=>setView(i));
  $('pause').onclick=()=>pause(!ride.paused);
  $('reset').onclick=reset;
  $('auto').onclick=toggleAuto;
  const aliases={KeyW:'ArrowUp',KeyS:'ArrowDown',KeyA:'ArrowLeft',KeyD:'ArrowRight'};
  function press(key) {
    if(key==='ArrowDown')setAuto(false);
    if(key==='ArrowUp'&&ride.paused)pause(false);
    held.add(key);
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey || e.metaKey || e.altKey)return;
    const key=aliases[e.code]||e.code;
    if(!key.startsWith('Arrow')&&!['Space','KeyF','KeyV','KeyR'].includes(key))return;
    e.preventDefault();
    if(e.repeat)return;
    if(key==='Space')pause(!ride.paused);
    else if(key==='KeyV')setView((view+1)%3);
    else if(key==='KeyF')toggleAuto();
    else if(key==='KeyR')reset();
    else press(key);
  });
  window.addEventListener('keyup',e=>held.delete(aliases[e.code]||e.code));
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',()=>{last=0;clear();});
  for(const button of document.querySelectorAll('[data-key]')) {
    button.onpointerdown=e=>{
      e.preventDefault();button.setPointerCapture(e.pointerId);
      touches.set(e.pointerId,button.dataset.key);
      press(button.dataset.key);button.classList.add('held');
    };
    button.onlostpointercapture=e=>{
      const key=touches.get(e.pointerId);
      touches.delete(e.pointerId);
      if(!Array.from(touches.values()).includes(key)){
        held.delete(key);button.classList.remove('held');
      }
    };
  }
  canvas.onpointerdown=e=>{
    if(drag!==null)return;
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY,e.pointerId];
  };
  canvas.onpointermove=e=>{
    if(!drag||e.pointerId!==drag[2])return;
    orbit-=(e.clientX-drag[0])*.007;
    pitch=clamp(pitch+(e.clientY-drag[1])*.0045,view===2?-.53:-.16,view===2?.5:.91);
    if(view===2)orbit=clamp(orbit,-1.32,1.32);
    drag[0]=e.clientX;drag[1]=e.clientY;dirty=true;
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    scaleView=clamp(scaleView*exp(e.deltaY*.001),.71,1.75);
    dirty=true;
  },{passive:false});
  function resize(){
    camera.aspect=innerWidth/innerHeight;
    renderer.setPixelRatio(min(window.devicePixelRatio||1,1.65,2100/innerWidth));
    renderer.setSize(innerWidth,innerHeight,false);
    dirty=true;
  }
  window.addEventListener('resize',resize);
  resize();setView(2);
  const pos=new V(), look=new V(), offset=new V();
  function frame() {
    const a=ride.pose.a+ride.angle;
    const gait=reduced ? 0 : min(1,ride.speed);
    const sway=sin(ride.steps)*gait, bob=sin(ride.steps*2)*gait;
    group.position.set(ride.pose.x,.003,ride.pose.z);
    group.rotation.y=a;

    group.updateMatrixWorld(true);
    if(view===2){
      // Seat-mounted view: keep the basket lip visible below the horizon.
      const down=.179+pitch+.0026*bob, b=a+orbit+.002*sway;
      pos.copy(anchors.eye.position).add(offset.set(.009*sway,.006*bob,.004*sway)).applyMatrix4(group.matrixWorld);
      look.set(sin(b)*cos(down),-sin(down),cos(b)*cos(down)).add(pos);
      camera.fov=clamp(78*scaleView,56,96);
    }else{
      const following=view===1;
      const b=a+(following?3.37:1.002)+orbit+.002*sway;
      const down=(following ? .39 : .31)+pitch;
      const portrait=max(1,(following ? .63 : .805)/camera.aspect);
      const distance=(following ? 3.93 : 3.54)*scaleView*portrait;
      look.set(0,following ? .696 : .698,following ? .135 : -.073).applyMatrix4(group.matrixWorld);
      pos.set(sin(b)*cos(down),sin(down),cos(b)*cos(down)).multiplyScalar(distance).add(look);
      camera.fov=following?48:43;
    }
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    sky.position.copy(pos);
    sun.position.set(6.8,10.2,3.2).add(group.position);
    sun.target.position.copy(group.position);
    renderer.render(scene,camera);
    $('speed').textContent=(ride.speed*3.6).toFixed(1);
    $('distance').textContent=Math.floor(ride.m)+' m';
    $('progress').value=ride.fraction;
    if(ride.fraction<lap-.5)notify('完成一圈 · 继续兜风');
    lap=ride.fraction;
  }
  function animate(now) {
    if(!ride.paused) {
      let remaining=last?min(max((now-last)*.001,0),.12):0;
      const actions={walk:held.has('ArrowUp'),stop:held.has('ArrowDown'),
        steer:Number(held.has('ArrowLeft'))-Number(held.has('ArrowRight'))};
      while(remaining>1e-8) {
        const dt=min(remaining,1/120);
        const prev=ride.speed;
        ride.step(dt,actions);
        wheels.forEach(w=>w.roll((prev+ride.speed)*.5,ride.yawRate,dt));
        remaining-=dt;
      }
      dirty=true;
    }
    if(dirty){frame();dirty=false;}
    if(now>toastUntil&&$('notice').dataset.show==='true')$('notice').dataset.show=false;
    last=now;
    requestAnimationFrame(animate);
  }
  if(reduced)pause(true);
  frame();$('loading').hidden=true;
  requestAnimationFrame(animate);
}
run().catch(error=>{
  console.error(error);
  $('loading').textContent='画面未能加载，请使用支持 WebGL 2 的现代浏览器。\n'+error.message;
});
