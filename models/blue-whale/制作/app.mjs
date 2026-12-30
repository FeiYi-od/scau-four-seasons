// SPDX-License-Identifier: MIT
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createAvatar} from 'wushan-avatar'
import {Motion} from './motion.mjs'
import {makeTrack} from './track.mjs'
import {registration,printQR} from './markings.cjs'
import {model,body,sounds,rows} from 'embedded'
const $=id=>document.getElementById(id),clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n))
const V=(...a)=>new T.Vector3(...a),ease=n=>clamp(n)**2*(3-2*clamp(n))
const icons={
 sun:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2 M17 12a5 5 0 1 0-10 0a5 5 0 0 0 10 0',
 moon:'M21 14A9.5 9.5 0 0 1 10 3 9.5 9.5 0 1 0 21 14Z',
 orbit:'M9 4a8.5 8.5 0 1 1-5 7M2 7l2 4 4-2 M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
 focus:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4M16 12a4 4 0 1 0-8 0a4 4 0 1 0 8 0',
 view:'M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
 bike:'M9 16a3.5 3.5 0 1 0-7 0a3.5 3.5 0 1 0 7 0M22 16a3.5 3.5 0 1 0-7 0a3.5 3.5 0 1 0 7 0M5 16l4-7h7l-5 7-3-9H6m12 9-3-11h3',
 helmet:'M2 15v-3a10 10 0 0 1 20 0v1h-8v4h4l-2 4H7Q2 20 2 15ZM8 15h1',
 power:'M12 2v9M6 5a9 9 0 1 0 12 0',bell:'M3 18h18l-2-4v-4a7 7 0 0 0-14 0v4ZM10 21q2 2 4 0M12 3V1',
 lamp:'M15 4q-5 8 0 16 8-2 7-8Q22 5 15 4ZM2 7h8M2 12h7M2 17h8',
 reset:'M3 4v6h6M3 10a9 9 0 1 1 2 9'}
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[el.dataset.icon]+'"/></svg>')
const raw=b64=>Uint8Array.from(atob(b64),x=>x.charCodeAt(0)).buffer
const motion=new Motion(),buttons=new Set()
let phase=0,to=0,mode='orbit',sky='auto',night=0,trip=false,time=0,ringT=-1,timer,ctx,buffer,seq=0,notes=0
const notice=msg=>{clearTimeout(timer);$('notice').textContent=msg;$('notice').classList.add('show');timer=setTimeout(()=>$('notice').classList.remove('show'),2000)}
const powered=()=>phase===3&&to===3
const dark=()=>sky==='night'||sky==='auto'&&(new Date().getHours()>=18||new Date().getHours()<6)
async function sound(multi){
  try{
    if(!ctx){ctx=new AudioContext();buffer=sounds.map(b=>ctx.decodeAudioData(raw(b)))}
    await ctx.resume()
    const node=ctx.createBufferSource()
    node.buffer=await buffer[multi?2:seq++%2]
    const gain=ctx.createGain();gain.gain.value=.74;node.connect(gain).connect(ctx.destination)
    node.start();ringT=0;notes=multi?3:1
  }catch(e){console.warn(e);notice('未能打开音频，请检查浏览器声音权限')}
}
async function boot(){
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false})
  const canvas=renderer.domElement
  document.body.prepend(canvas)
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(38,1,.016,220)
  const room=new RoomEnvironment(),pm=new T.PMREMGenerator(renderer)
  scene.environment=pm.fromScene(room,.04).texture;room.dispose();pm.dispose()
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const rig=new T.Group(),base=new T.Group(),world=new T.Group()
  scene.add(base,world);base.add(rig)
  const gltf=await new GLTFLoader().parseAsync(raw(model),'')
  const bike=gltf.scene;rig.add(bike)
  const actor=createAvatar(raw(body));rig.add(actor.root)
  await actor.ready
  const find=n=>bike.getObjectByName(n)
  const hat=find('Helmet'),strap=find('Chinstrap'),helmPos=hat.position.clone(),helmQ=hat.quaternion.clone()
  const steering=find('Steering'),axis=V(0,.94676665,.32192066),bell=find('Bell')
  const head=actor.rig.helmet
  const wheelF=find('FrontWheel'),wheelR=find('RearWheel'),stand=find('RunStand')
  const grips=['PalmL','PalmR','SoleL','SoleR','Sit'].map(find)
  const mats=new Map()
  bike.traverse(o=>{if(o.isMesh){
    o.castShadow=o.receiveShadow=true
    const m=o.material;mats.set(m.name,m)
    if(m.name.startsWith('Ink.')){m.transparent=false;m.alphaTest=.4;m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;o.castShadow=false}
  }})
  // The prefix is constant. Assign exactly one number per instance at load.
  const plate=document.createElement('canvas')
  plate.width=1260;plate.height=570
  const code='HL'+String(Math.floor(Math.random()*1e6)).padStart(6,'0')
  registration(plate.getContext('2d'),code,rows)
  const plateMap=new T.CanvasTexture(plate)
  plateMap.colorSpace=T.SRGBColorSpace;plateMap.anisotropy=8;plateMap.flipY=false
  find('Plate').material.map=plateMap
  find('Plate').material.color.set(0xffffff)
  $('magnify').onclick=()=>$('magnify').hidden=true
  printQR($('qr').getContext('2d'),rows,0,0,16)
  const rearMap=new T.CanvasTexture($('qr'));rearMap.colorSpace=T.SRGBColorSpace
  rearMap.flipY=false;rearMap.anisotropy=16
  find('QR').material=new T.MeshBasicMaterial({map:rearMap,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,toneMapped:false})
  const sun=new T.DirectionalLight(0xfff4de,2.1),skyLight=new T.HemisphereLight(0xebf6ff,0xc3c3cc,1.6)
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00012;sun.shadow.normalBias=.006;sun.shadow.radius=3
  Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.2,far:23});sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target,skyLight)
  const light=new T.SpotLight(0xfff6de,0,14,.42,.6,1.84)
  light.position.set(0,.548,-.78);light.target.position.set(0,-.12,-4.8);rig.add(light,light.target)
  const stop=new T.PointLight(0xff2222,0,1.1);stop.position.set(0,.56,.587);rig.add(stop)
  const studio=new T.Mesh(new T.PlaneGeometry(400,400),new T.MeshStandardMaterial({color:0xc8d8e1,roughness:.8}))
  studio.rotation.x=-Math.PI/2;studio.receiveShadow=true;scene.add(studio)
  // Short contact gradients at the wheels avoid the appearance of a hovering tyre.
  const tex=document.createElement('canvas');tex.width=tex.height=96
  const pen=tex.getContext('2d'),grad=pen.createRadialGradient(48,48,1,48,48,48)
  grad.addColorStop(0,'rgba(0,0,0,.62)');grad.addColorStop(.45,'rgba(0,0,0,.18)');grad.addColorStop(1,'rgba(0,0,0,0)')
  pen.fillStyle=grad;pen.fillRect(0,0,96,96)
  const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
  for(const [z,xlen,zlen] of [[.529,.264,.406],[-.511,.264,.406],[0,.6,1.59]]){
    const o=new T.Mesh(new T.PlaneGeometry(xlen,zlen),shadow.clone());o.rotation.x=-Math.PI/2;o.position.set(0,.003,z)
    if(!z)o.material.opacity=.34
    base.add(o)
  }
  const track=makeTrack(world)
  scene.background=new T.Color();scene.fog=new T.Fog(0xd8edfa,24,155)
  const cday=new T.Color(0xc9e5ff),cblue=new T.Color(0x142640)
  const dash=document.createElement('canvas');dash.width=512;dash.height=384
  const g=dash.getContext('2d'),map=new T.CanvasTexture(dash);map.flipY=false;map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  find('DashFace').material=new T.MeshBasicMaterial({map,toneMapped:false})
  let prev='',distance=0,theta=2.14,pitch=.277,mag=1,still=1,force=true
  function panel(on,lit,brake,speed){
    const key=[on,lit,brake,speed].join()
    if(prev===key)return
    prev=key
    g.fillStyle='#071221';g.fillRect(0,0,512,384)
    if(on){
      g.fillStyle='#7be5ff';g.fillRect(48,38,106,39);g.fillRect(157,48,8,20)
      for(let n=0;n<5;n++){g.fillStyle=n===4?'#283742':'#e7fffb';g.fillRect(54+19.5*n,44,16,27)}
      g.font='bold 34px Arial';g.fillStyle=brake?'#ff573d':'#3df1ad';g.fillText(brake?'STOP':'READY',329,73)
      g.font='700 222px Arial';g.fillStyle='#ebffff';g.fillText(String(speed).padStart(2,'0'),65,278)
      g.font='bold 39px Arial';g.fillStyle='#8ddffc';g.fillText('km/h',341,274)
      if(lit){g.strokeStyle='#67fcbe';g.lineWidth=8;g.beginPath();g.arc(407,154,33,-Math.PI/2,Math.PI/2);g.closePath();g.stroke();for(let j=0;j<3;j++)g.fillRect(362,134+j*17,30,7)}
      for(let n=0;n<25;n++){g.fillStyle=n<speed?'#23ddff':'#1c384a';g.fillRect(52+16.5*n,324,12,16)}
    }
    map.needsUpdate=true
  }
  function resize(){renderer.setPixelRatio(Math.min(devicePixelRatio*1.16,2));renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();force=true}
  resize();window.addEventListener('resize',resize)
  const closeups={
    cluster:[0,1.06,-.186,.422,0,.816],
    plate:[0,.797,-.466,.253,Math.PI,.79],
    graphic:[.145,.453,.255,.84,1.41,.46],
    rear:[0,.396,.605,.287,.13,1.015]
  }
  const view=n=>{
    mode=n;theta=n==='near'?-1.07:n==='orbit'?2.13:0
    pitch=n==='near'?.68:n==='orbit'?.26:n==='first'?.63:.27;mag=1;force=true
    if(closeups[n]){theta=closeups[n][4];pitch=closeups[n][5]}
    $('details').hidden=n!=='near'&&!closeups[n]
    for(let c of ['orbit','near','first','follow',...Object.keys(closeups)])$(c).classList.toggle('on',n===c||c==='near'&&!!closeups[n])
  }
  for(let n of ['orbit','near','first','follow',...Object.keys(closeups)])$(n).onclick=()=>view(n)
  const skyMode=n=>{sky=n;for(let c of ['auto','day','night'])$(c).classList.toggle('on',c===n)}
  for(let n of ['auto','day','night'])$(n).onclick=()=>skyMode(n)
  skyMode(sky)
  function store(){
    if(to===3||motion.speed>.001){notice('停车并关闭电源后再还盔');return}
    view('orbit');to=0
  }
  function equip(){
    if(to===3||motion.speed>.001){notice('停车并关闭电源后再摘盔');return}
    if(phase!==to)return
    if(!to){view('orbit');to=1}
    else to=to===1?2:1
  }
  function power(){
    if(motion.speed>.001){notice('请先刹车停稳');return}
    if(phase!==to)return
    if(to===3){to=2;view('orbit');clearInput()}
    else if(to===2){to=3;trip=true;view('follow')}
    else notice(to===1?'请先佩戴头盔':'请先从前篮取出头盔并佩戴')
  }
  function reset(){
    $('magnify').hidden=true;phase=to=0;trip=false;motion.reset();still=1;clearInput();view('orbit')
    $('notice').classList.remove('show')
  }
  $('store').onclick=store;$('equip').onclick=equip;$('power').onclick=power
  $('bell').onclick=()=>sound(false);$('trill').onclick=()=>sound(true);$('reset').onclick=reset
  const actions={KeyB:()=>sound(false),KeyH:equip,KeyE:power,KeyR:reset,KeyV:()=>view(mode==='follow'?'first':'follow'),Digit1:()=>view('first'),Digit3:()=>view('follow')}
  const drive=['KeyW','KeyS','KeyA','KeyD','Space','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey)return
    if(e.code==='Escape')$('magnify').hidden=true
    if(e.code in actions){if(!e.repeat)actions[e.code]();return}
    if(drive.includes(e.code)){
      e.preventDefault();if(!e.repeat)buttons.add(e.code)
      if(!e.repeat&&!powered()&&e.code==='KeyW')notice('戴盔并按 E 启动后可骑行')
    }
  })
  window.addEventListener('keyup',e=>buttons.delete(e.code))
  // Multiple fingers can hold the same control, independently of a keyboard.
  const touches=new Map()
  let drag
  function release(e){
    const b=touches.get(e.pointerId)
    if(!b)return
    touches.delete(e.pointerId)
    for(const other of touches.values())if(b===other)return
    b.classList.remove('down')
  }
  function clearInput(){
    buttons.clear()
    for(const b of touches.values())b.classList.remove('down')
    touches.clear();drag=null
  }
  window.addEventListener('blur',clearInput)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput()})
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{
      if(e.button!==0)return
      b.setPointerCapture(e.pointerId);touches.set(e.pointerId,b);b.classList.add('down')
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=release
  }
  const ray=new T.Raycaster()
  function hit(e){
    ray.setFromCamera({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2},camera)
    for(let o=ray.intersectObject(bike,true)[0]?.object;o;o=o.parent){
      if(['QR','Console','Plate','DashFace'].includes(o.name))return ()=>{$('magnify').hidden=false}
      if(o===hat)return equip
      if(o===bell)return ()=>sound(false)
    }
  }
  canvas.onpointerdown=e=>{
    if(drag||e.button!==0)return
    canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,d:0}
  }
  canvas.onpointermove=e=>{
    if(drag){
      if(drag.id!==e.pointerId)return
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.d+=Math.abs(dx)+Math.abs(dy)
      drag.x=e.clientX;drag.y=e.clientY
      theta-=dx*.007;pitch=clamp(pitch+dy*.006,mode==='first'?-.82:.03,1.47)
      if(mode==='first')theta=clamp(theta,-1.8,1.8)
    }else canvas.style.cursor=hit(e)?'pointer':'grab'
  }
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return
    if(drag.d<6)hit(e)?.()
    drag=null
  }
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
  canvas.onwheel=e=>{e.preventDefault();mag=clamp(mag*Math.exp(.001*e.deltaY),.36,2.45) }
  function localNode(ob,parent){
    return parent.worldToLocal(ob.getWorldPosition(V()))
  }
  // Hands follow one helmet. Its basket, hand and worn poses share one transform.
  function pose(dt,braking){
    const show=phase>0
    actor.root.visible=show
    strap.visible=phase>=1.87
    if(!show){hat.position.copy(helmPos);hat.quaternion.copy(helmQ);hat.scale.setScalar(1);hat.visible=true;return}
    const gear=phase<1?.454*phase:Math.min(1,.454+.546*(phase-1))
    const walk=ease((phase-2)/.48),mount=clamp((phase-2.48)/.52)
    const settle=ease((mount-.08)/.80)
    const a=actor.root
    a.position.set((-.372-.075*Math.sin(walk*Math.PI))*(1-settle),0,(-.598+.79*walk)*(1-settle))
    a.rotation.y=-Math.PI*.5*(1-walk)
    a.updateMatrixWorld()
    const at=v=>v.sub(a.position).applyQuaternion(a.quaternion.clone().invert()).toArray()
    const [leftGrip,rightGrip,leftRest,rightRest,seat]=grips.map(o=>localNode(o,a).toArray())
    seat[1]-=.017
    const p=at(helmPos.clone().add(V(0,-.031,0)))
    const q=a.quaternion.clone().invert().multiply(helmQ).toArray()
    const f={dt,time,speed:motion.speed,grounded:true,vertical:0,strafe:0,charge:0,release:0,steer:motion.steer,pitch:0,carry:null,held:null,side:-1,
      action:'ride',acceleration:motion.acceleration,contact:settle,still:phase<3?1:still,
      ride:{seat,leftGrip,rightGrip,leftRest,rightRest,hat:{p,q,palm:[.12,.12]},brake:braking},
      transfer:phase<3?{stage:mount,gear,via:mount?at(V(-.372,0,.192)):[0,0,0],dock:at(V())}:undefined}
    if (phase>=1.95&&phase<2.41){
      f.action='free';f.ride=null;f.transfer=undefined;f.wearHelmet=true
      f.speed=(walk>0&&walk<1)?1:0
    }
    actor.update(f)
    head.visible=false
    a.updateMatrixWorld()
    hat.quaternion.copy(a.quaternion).multiply(head.quaternion)
    const lift=ease((gear-.24)/.16),worn=ease((gear-.57)/.2)
    hat.quaternion.multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),.126*worn))
    strap.scale.set(1,1+.15*worn,1)
    const target=head.position.clone().applyQuaternion(a.quaternion).add(a.position)
    const offset=V(0,.031+.06*worn,.001*worn).applyQuaternion(hat.quaternion)
    hat.position.copy(target.add(offset))
    if(lift<1){hat.position.x=T.MathUtils.lerp(helmPos.x,hat.position.x,lift);hat.position.z=T.MathUtils.lerp(helmPos.z,hat.position.z,lift)}
    hat.scale.setScalar(1+.058*worn)
    const fp=mode==='first'&&phase===3
    hat.visible=!fp;actor.firstPerson(fp)
    head.visible=false
  }

  const anchor=V(),eye=V(),aim=V()
  function cam(dt){
    const party=ease(phase*3),small=innerWidth<700
    let fov=38
    if(closeups[mode]){
      const [x,y,z,dist]=closeups[mode]
      const r=dist*mag*Math.max(1,.856/camera.aspect)
      aim.set(x,y,z)
      eye.set(Math.sin(theta)*Math.cos(pitch),Math.sin(pitch),Math.cos(theta)*Math.cos(pitch)).multiplyScalar(r).add(aim)
    }else if(mode==='first'){
      fov=small?86:79
      eye.set(0,1.551,.182);aim.set(-Math.sin(theta),-Math.sin(pitch)*mag,-Math.cos(theta)).add(eye)
    }else{
      const chase=mode==='follow',near=mode==='near'
      fov=chase?53:38
      const r=(near?1.19:chase?4.31:2.86+party*1.14)*mag*Math.max(1,(near?.97:chase?.64:party?.835:1.07)/camera.aspect)
      aim.set(near?0:chase?0:-party*.12,near?.85:chase?.685:.531+party*.326,near?-.447:chase?-.44:-.06)
      eye.set(Math.sin(theta)*Math.cos(pitch),Math.sin(pitch),Math.cos(pitch)*Math.cos(theta)).multiplyScalar(r).add(aim)
    }
    base.localToWorld(eye);base.localToWorld(aim)
    const follow=force||mode==='first'?1:1-Math.exp(-dt*(mode==='follow'?11:17))
    camera.position.lerp(eye,follow);anchor.lerp(aim,follow)
    camera.lookAt(anchor)
    camera.near=mode==='first'?.295:.016
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    force=false
  }
  let last=performance.now(),hudKey='',braking=false,darken=0,lit=false
  function hud(on){
    const sp=Math.round(motion.speed*3.6)
    $('speed').textContent=sp;document.querySelector('.bar i').style.width=sp*4+'%'
    $('odo').textContent=Math.floor(motion.distance)+' m'
    const busy=phase!==to
    const about=[mode,busy,to,on,lit,braking,sky,dark()].join()
    if(about===hudKey)return
    hudKey=about
    $('state').classList.toggle('ready',on)
    $('powerText').textContent=on?braking?'制动':'行驶就绪':busy?'准备中':'未启动'
    $('power').querySelector('span').textContent=to===3?'熄火':'启动'
    $('helmet').querySelector('span').textContent=busy?'调整中':['头盔在前篮','头盔在手','已戴头盔','已戴头盔'][to]
    $('lamp').querySelector('span').textContent=lit?'自动灯 · 开启':'自动灯 · 关闭'
    $('lamp').style.color=lit?'#52dfff':''
    $('equip').querySelector('span').textContent=['取头盔','戴好头盔','摘下头盔','已佩戴'][to]
    $('equip').disabled=busy||to===3;$('power').disabled=busy
    $('equip').classList.toggle('main',to<2)
    $('power').classList.toggle('main',to>=2)
    $('store').hidden=busy||to===0||to===3
    const touch=matchMedia('(pointer:coarse)').matches
    $('help').textContent=(touch?['滑动环看 · 点头盔取盔','戴上头盔或放回前篮','点启动开始试骑 · 夜间自动亮灯','长按加速 · 松手减速 · 左右转向']:['拖动环看 · 滚轮缩放 · 点选头盔或按 H 取盔','H 戴好头盔 · 可直接放回前篮','按 E 启动 · 夜间自动亮灯','W 加速 · S 或空格刹车 · A D 转向 · V 切视角'])[to]
    if(['plate','cluster','rear'].includes(mode))$('help').textContent='点按二维码放大 · 再次点按收起'
    document.body.classList.toggle('powered',on)
  }
  function step(dt){
    time+=dt
    if(phase!==to){
      const rate=phase>2||to===3?.52:phase>1||to===2?1.03:.97
      phase+=clamp(to-phase,-dt*rate,dt*rate)
    }
    const on=powered()
    const key=(...k)=>{
      if(k.some(n=>buttons.has(n)))return 1
      for(const b of touches.values())if(k.includes(b.dataset.key))return 1
      return 0
    }
    const advance=key('KeyW','ArrowUp'),turn=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')
    braking=on&&!!key('KeyS','Space','ArrowDown')
    motion.step(dt,{power:on,throttle:advance,brake:+braking,steer:turn})
    if(Math.abs(motion.x)>34.8||Math.abs(motion.z)>79.8){
      motion.x=clamp(motion.x,-34.5,34.5);motion.z=clamp(motion.z,-79.5,79.5)
      motion.yaw+=Math.PI;motion.speed=motion.steer=motion.lean=0;clearInput()
      force=true;notice('已到试骑区边界，自动调头')
    }
    base.position.set(motion.x,0,motion.z);base.rotation.y=-motion.yaw;rig.rotation.z=-motion.lean
    wheelF.rotation.x=wheelR.rotation.x=-motion.distance/.19
    steering.quaternion.setFromAxisAngle(axis,-motion.steer)
    find('LeverL').rotation.y=braking?.19:0;find('LeverR').rotation.y=braking?-.19:0
    stand.quaternion.setFromAxisAngle(V(.45,-.884,.13).normalize(),-1.6*ease((phase-2.51)/.39))
    if(ringT>=0){ringT+=dt;const j=ringT%.17;bell.rotation.x=ringT<notes*.17?Math.sin(Math.PI*j/.17)*.69:0}
    still+=(ease(1-motion.speed/1.45)-still)*(1-Math.exp(-dt*8))
    base.updateMatrixWorld(true);pose(dt,braking)
    lit=on&&dark()
    const showroom=!trip
    const nightGoal=dark()?(showroom&&sky==='auto'?.07:1):0
    night+=(nightGoal-night)*(1-Math.exp(-dt*5))
    document.body.classList.toggle('night',night>.47)
    world.visible=!showroom;studio.visible=showroom
    if(trip)track.update(motion.x,motion.z,night)
    scene.background.copy(cday).lerp(cblue,night)
    scene.fog.color.copy(scene.background);scene.fog.near=showroom?3:24-9*night;scene.fog.far=showroom?18:155-28*night
    sun.position.copy(base.position).add(V(3.2,7,3));sun.target.position.copy(base.position)
    sun.intensity=2.1-1.86*night;skyLight.intensity=1.6-1.26*night
    sun.color.set(0xfff4de).lerp(new T.Color(0x8bcfff),night)
    scene.environmentIntensity=.63-.51*night
    studio.material.color.set(0xc9d8df).lerp(new T.Color(0x274463),night)
    light.intensity=lit?48:0
    stop.intensity=braking?.33:lit?.085:0
    mats.get('Headlight').emissive.set(0xfff9ea).multiplyScalar(lit?4:0)
    mats.get('TailLight').emissive.set(0xff0613).multiplyScalar(braking?4:lit?1.15:0)
    panel(on,lit,braking,Math.round(motion.speed*3.6))
    hud(on);cam(dt)
  }
  const loop=t=>{step(Math.min(.10,Math.max(.001,(t-last)*.001)));last=t;renderer.render(scene,camera);requestAnimationFrame(loop)}
  loop(performance.now())
  $('loader').remove()
  if(location.hash==='#test')window.qa={bike,motion,rig,base,actor,renderer,hat,camera,step,view,skyMode,equip,power,reset,store,
    read:()=>({phase,to,mode,night,code,lit,power:powered(),stand:stand.rotation.x,braking,hat:hat.position.toArray(),scale:hat.scale.x,lamp:light.intensity,strap:strap.visible,notes,sound:ctx?.state})}
}
boot().catch(e=>{$('loader').textContent='加载中断 · '+e.message;console.error(e)})
