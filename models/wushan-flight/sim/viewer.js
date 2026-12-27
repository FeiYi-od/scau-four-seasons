// SPDX-License-Identifier: MIT
import {refineSurfaces} from './detail.js'
import {installSnapshot} from './snapshot.js'
import {FlightPointer,delta} from './pointer.mjs'
import {courseDisplay} from './mouse-ui.js'
import {createCollisions} from './collisions.js'
import {createWreck} from './wreck.js'
import {combiner} from './glass.js'
import {installCrew} from './crew.js'
import {createFX} from './fx.js'
import {addAirfield} from './airfield.js'
import {start,stepFlight,sonic,onPad,sweepFlight} from './physics.mjs'
import {installGauges} from './live-gauges.js'
import {director} from './autopilot.js'
import {chartSystem} from './charts.js'
import {navigation,bladeSweep,installZDisplays} from './instruments.js'
import {labels} from './pins.js'
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {campus,route,sites} from './campus.js'
import {mount} from './rig.js'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const PI=Math.PI,D=PI/180,V=T.Vector3
const clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp
const wrap=x=>(x%1+1)%1
const smooth=(k,dt)=>1-Math.exp(-k*dt)
let helper=0
const note=msg=>{clearTimeout(helper);$('#hint').textContent=msg;$('#hint').hidden=false;helper=setTimeout(()=>$('#hint').hidden=true,2300)}
async function unpack(key){
 const s=window.assets[key]
 const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),v=>v.charCodeAt(0))
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
 return new Response(stream).arrayBuffer()
}
function hangar(){
 const world=new T.Group()
 const size=2048,c=document.createElement('canvas')
 c.width=c.height=size
 const a=c.getContext('2d');a.fillStyle='#4e595c';a.fillRect(0,0,size,size)
 a.lineWidth=3;a.strokeStyle='#404c50'
 for(let i=0;i<size;i+=256){a.beginPath();a.moveTo(i,0);a.lineTo(i,size);a.moveTo(0,i);a.lineTo(size,i);a.stroke()}
 const data=a.getImageData(0,0,size,size)
 let seed=42
 for(let k=0;k<data.data.length;k+=4){
    seed=(1664525*seed+1013904223)>>>0
    const u=(seed/4294967296-.5)*12
    for(let i=0;i<3;i++)data.data[k+i]+=u
 }
 a.putImageData(data,0,0)
 const texture=new T.CanvasTexture(c);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(8,8);texture.anisotropy=8;texture.colorSpace=T.SRGBColorSpace
 const floor=new T.Mesh(new T.PlaneGeometry(256,256),new T.MeshStandardMaterial({map:texture,roughness:.85}))
 floor.rotation.x=-PI/2;floor.position.y=-.006;floor.receiveShadow=true;world.add(floor)
 const decal=document.createElement('canvas');decal.width=decal.height=2048
 const p=decal.getContext('2d');p.translate(1024,1024)
 p.lineWidth=6;p.strokeStyle='#f9c75c'
 for(let i=0;i<4;i++){
   p.beginPath();p.arc(0,0,892,.08,PI/2-.08);p.stroke()
   p.fillStyle='#f5e8c3';p.fillRect(890,-2,105,5)
   p.save()
   for(let j=0;j<18;j++){p.fillRect(914,-1,j%3===0?29:12,2);p.rotate(PI/36)}
   p.restore();p.rotate(PI/2)
 }
 const map=new T.CanvasTexture(decal);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const disk=new T.Mesh(new T.PlaneGeometry(23,23),new T.MeshBasicMaterial({map,transparent:true,opacity:.68,depthWrite:false}))
 disk.rotation.x=-PI/2;world.add(disk);return world
}
async function main(){
 const cn=$('#scene')
 const renderer=new T.WebGLRenderer({canvas:cn,antialias:true,powerPreference:'high-performance',alpha:false,logarithmicDepthBuffer:true})
 renderer.setPixelRatio(Math.min(2,Math.max(devicePixelRatio,Math.min(1.35,Math.sqrt(3000000/(innerWidth*innerHeight))))))
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.025,110000)
 const skyFog=new T.FogExp2(0xdfecef,.00143),roomFog=new T.FogExp2(0x364449,.016)
 const sun=new T.DirectionalLight(0xffedcf,2.28)
 const hemi=new T.HemisphereLight(0xe5f2ff,0xe5dbc7,1.23)
 const fill=new T.DirectionalLight(0xd3e8ff,1.18)
 fill.position.set(-8,4,-6)
 scene.add(sun,hemi,fill,sun.target)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:63})
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.018;sun.shadow.bias=-.00009
 const env=new T.PMREMGenerator(renderer)
 const environment=new RoomEnvironment()
 scene.environment=env.fromScene(environment,.038).texture
 scene.environmentIntensity=.58
 env.dispose();environment.dispose()
 const school=new T.Group(),studio=hangar()
 scene.add(school,studio)
 const load=async key=>mount(await new GLTFLoader().parseAsync(await unpack(key),''),key!=='f')
 const [u,f,land]=await Promise.all([load(__LOCAL__?'z':'u'),__LOCAL__?null:load('f'),(async()=>campus(school,await unpack('plate'),await unpack('site')))()])
 scene.add(u.rig);if(f)scene.add(f.rig)
 const map=$('#map'),atlas=$('#atlas'),charts=chartSystem(land.bitmap,map,$('#bigMap'))
 const field=addAirfield(school),fx=createFX(scene,camera)
 delete window.assets
 const collision=createCollisions(land,field),wreck=createWreck(scene,collision)
 const hudGlass=f?combiner(f):null
 const within=(x,z)=>x>=-1600&&x<=1600&&z>=-1152&&z<=832
 const terrain={...collision,isWater:field.isWater,height:(x,z)=>within(x,z)?land.surface(x,z):field.ground(x,z)+field.obstacle(x,z,1.5),
    safe:(x,z)=>!within(x,z)&&(field.safe?.(x,z,8)??true)}
 for(const [plane,kind] of [[u,__LOCAL__?'z':'u'],[f,'f']])if(plane){
   plane.crew=installCrew(plane,kind);plane.kind=kind;refineSurfaces(plane)
   await plane.crew.ready
 }
 // Use wide turns beyond the edge of the campus for the faster fixed-wing aircraft.
 const jetRoute=new T.CatmullRomCurve3([
   [-1200,301,-417],[0,320,-512],[1200,338,-443],[2450,393,-300],[3220,446,410],
   [2780,408,1240],[1590,338,1090],[240,292,470],[-1180,295,292],
   [-2230,388,710],[-3120,452,510],[-3240,442,-465],[-2380,354,-818]
 ].map(v=>new V(...v)),true,'catmullrom',.55)
 jetRoute.arcLengthDivisions=1200
 const samples=curve=>Array.from({length:241},(_,i)=>curve.getPointAt(i/240))
 const heliTrail=samples(route),jetTrail=samples(jetRoute)
 const updateMFD=__LOCAL__?navigation(u,land.bitmap,heliTrail):null
 u.gauges=__LOCAL__?installZDisplays(u,charts.nav):installGauges(u,charts.nav,charts.overview)
 if(f)f.gauges=installGauges(f,charts.nav,charts.overview)
 const sweep=bladeSweep(u,__LOCAL__)
 let showPOI=false,sound=false,soundChosen=false,trigger=false,burst=0
 $('#poi').onclick=()=>{showPOI=!showPOI;active('#poi',showPOI)}
 const unlockSound=()=>{if(!soundChosen)$('#audio').click()}
 $('#audio').onclick=()=>{soundChosen=true;sound=!sound;fx.sound(sound);active('#audio',sound);$('#audio span').textContent=sound?'声音已开':'开启声音'}
 let unit=u,flight=true,view='out',paused=false,manual=false,rate=1,progress=.989
 let yaw=0,roll=0,pitch=0,speed=0,time=0,angle=0,elev=0,zoom=1,panX=0,panY=0,look=0
 let exercise='tour'
 let opts={},last=0,stamp=0,drag=null,motion=start(u.kind),seat=u.crew.seats[0],pilot=null
 const down=new Set(),pos=new V(),aim=new V()
 const held=k=>Number(down.has(k)),active=(id,v)=>$(id).classList.toggle('on',v)
 const inside=()=>['pilot','left','right','cabin'].includes(view)
 // Keep the rear blind spot outside even the edge of an ultrawide display.
 const limit=()=>{
    const half=Math.atan(Math.tan((jet()?73:71)*D*zoom/2)*camera.aspect)
    return Math.min((seat.pilot?(jet()?117:112):135)*D,178*D-Math.min(half,61*D))
 }
 const jet=()=>unit===f
 const driving=()=>flight&&manual&&!atlas.open&&seat.pilot&&!paused&&!motion.fault
 const mouse=new FlightPointer(),displayCourse=courseDisplay(camera)
 let lastPointer=null,centreEntry=false,orbiting=false,lookBack=false,offsetYaw=0,offsetPitch=0
 const locked=()=>document.pointerLockElement===cn
 const direct=()=>driving()&&view!=='down'
 // C and the right mouse button are independent. Never reset the flight
 // director when releasing either look input: it owns the current trim.
 let keyLook=false,returnView=null
 const flyingMouse=()=>direct()&&!keyLook&&!orbiting&&$('#keys').hidden
 function lookKey(held){
   if(held===keyLook)return
   keyLook=held;lastPointer=null
   if(held){
     if(jet()&&driving()){
       trigger=false;burst=0
       if(!motion.grounded)mouse.holdDirection(motion)
     }
     if(!direct()&&!returnView)returnView={angle,elev}
     lookBack=false
   }else{
     centreEntry=!locked()
     if(direct()&&!orbiting)lookBack=true
   }
   showHint()
 }
 // Keep looking even if an unlocked pointer crosses one of the HUD panels.
 document.addEventListener('pointermove',e=>{
   if(!keyLook||e.pointerType==='touch'||e.altKey)return
   const scale=clamp(850/innerHeight,.6,1.5)*Math.min(1,zoom)
   const dx=e.movementX*scale,dy=e.movementY*scale
   if(inside()){
      angle=clamp(angle-dx*.0044,-limit(),limit())
      elev=clamp(elev-dy*.0039,-78*D,(seat.pilot?70:65)*D)
   }else{
      angle-=dx*.005;elev=clamp(elev+dy*.005,-.4,1.564)
   }
 },true)
 const unlock=()=>{if(locked())document.exitPointerLock()}
 const recenter=()=>{mouse.reset(motion);lastPointer=null;centreEntry=true;offsetYaw=offsetPitch=0}
 const syncPointer=()=>{
   $('#lock').hidden=!direct()
   $('#lock span').textContent=locked()?'释放鼠标':'锁定鼠标'
   active('#lock',locked())
   document.body.classList.toggle('mouseLocked',locked())
   if(locked()&&!direct())unlock()
 }
 const lockFail=()=>note('浏览器未允许锁定，可直接移动鼠标控制飞机')
 $('#lock').onclick=()=>{
   if(locked()){unlock();return}
   if(!direct())return
   if(!cn.requestPointerLock){lockFail();return}
   try{cn.requestPointerLock()?.catch(lockFail)}catch{lockFail()}
 }
 document.addEventListener('pointerlockchange',()=>{
   lastPointer=null;centreEntry=!locked();orbiting=false;drag=null;trigger=false;burst=0
   syncPointer()
   if(locked())note('已锁定鼠标 · Esc 释放')
 })
 document.addEventListener('pointerlockerror',lockFail)
 const release=()=>{lookKey(false);returnView=null;recenter();orbiting=false;lookBack=false;unlock();down.clear();drag=null;trigger=false;burst=0;motion.afterburner=false;motion.braking=false}
 function paintMap(){
   const auto=motion.mode==='tour'
   const where=charts.update(motion,auto?(jet()?jetTrail:pilot.target&&!pilot.target.join?null:heliTrail):null,auto?pilot?.target:null,atlas.open)
   $('#where span').textContent=where
   $('#mapInfo').textContent=where+'　'+Math.round(speed*3.6)+' km/h　'+Math.round(pos.y)+' m'
   if(updateMFD)updateMFD(pos,yaw,speed,charts.layer==='street'?charts.nav:null,auto?pilot?.target:null)
 }
 function layers(mode=charts.layer,follow=charts.follow){
    charts.set(mode,follow)
    active('#track',follow);active('#aerial',mode==='aerial');active('#street',mode==='street')
    $('#track').textContent=follow?'回到全校':'跟随机位'
    paintMap()
 }
 function showMap(){
    if(atlas.open){atlas.close();return}
    lookKey(false);endLook();unlock();down.clear();trigger=false;burst=0;guide(false)
    $('#pickTip').textContent=(manual?'手动飞行已暂停　':'')+(jet()?'点击地图切到附近航段':'点击校内地点飞往上空悬停')+'　M 关闭'
    atlas.showModal();layers();syncPointer()
 }
 atlas.onclose=()=>{lastPointer=null;centreEntry=true;syncPointer()}
 $('#closeAtlas').onclick=()=>atlas.close()
 $('#aerial').onclick=()=>layers('aerial')
 $('#street').onclick=()=>layers('street')
 $('#track').onclick=()=>layers(charts.layer,!charts.follow)
 $('#where').onclick=map.onclick=showMap
 $('#bigMap').onclick=e=>{
    const r=e.target.getBoundingClientRect()
    const place=charts.pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
    if(!place){$('#pickTip').textContent='请选择校园范围内的地点';return}
    const [name,x,z]=place
    atlas.close();jump(x,z,name)
 }
 function resetView(){
   returnView=null
   zoom=1;panX=0;panY=0;look=0;lastPointer=null;orbiting=false;lookBack=false;drag=null;offsetYaw=offsetPitch=0
   angle=inside()?(view==='left'?PI/2:view==='right'?-PI/2:0):flight?(motion.mode==='tour'?(__LOCAL__?1.29:unit===u?1.48:-2.46):-PI):-.95
   elev=inside()?(view==='left'||view==='right'?-.41:seat.pitch):view==='down'?1.46:flight?(motion.mode==='tour'?.368:.217):.295
   if(keyLook&&!direct())returnView={angle,elev}
 }
 function setView(v,chosen=null){
   if(wreck.active)return
   if(!flight&&v==='down')v='out'
   if(jet()&&['left','right','cabin'].includes(v))v='pilot'
   if(['pilot','left','right','cabin'].includes(v)){
     const id=chosen||({pilot:'pilot',left:'aft1',right:'aft4',cabin:'front2'})[v]
     seat=unit.crew.seats.find(s=>s.id===id)??unit.crew.seats[0]
     if(!seat.pilot&&manual){
       manual=false;release()
       if(!jet()&&!motion.grounded&&!motion.fault)pilot.command(null)
       if(!motion.fault)note(motion.grounded?'已停稳 · 切换至乘员席':'驾驶员已接手')
     }
   }
   $('#seat').value=seat.id
   view=v;resetView();if(v==='down')recenter()
   if(inside()&&opts.section){opts.section=false;unit.cut(false)}
   for(const e of all('[data-view]')){
     e.hidden=jet()&&['left','right','cabin'].includes(e.dataset.view)
     e.classList.toggle('on',e.dataset.view===view)
   }
   updateLabels()
 }
 function showHint(){
   $('#mark').textContent=keyLook?'自由环视　松开 C 回正':flight&&manual?
     (jet()?'鼠标指向飞行　按住 C 环视　R 改平　左键机炮':'鼠标驾驶　按住 C 环视　Shift / Ctrl 升降　X 悬停'):
     inside()?'拖动环视　滚轮变焦　1 机外　2 回座':'拖动环视　滚轮缩放　右键平移'
 }
 function updateLabels(){
   active('#tour',flight&&motion.mode==='tour'&&!pilot?.target);
   $('#tour').textContent=flight&&pilot&&(pilot.target||manual||motion.mode!=='tour')?'返回环线':'校园巡游'
   $('#scenic').hidden=jet();active('#scenic',!!pilot?.slow)
   $('#destination').options[0].textContent=jet()?'前往航段':'飞往地标'
   $('#destination').title=jet()?'切换到附近航段':'飞到所选地标上空悬停'
   active('#shop',!flight);active('#manual',manual)
   document.body.classList.toggle('piloting',driving());syncPointer()
   for(const s of ['engine','doors','service','wing','gear','flaps','section'])active('#'+s,!!opts[s])
   $('#pause').textContent=paused?'▶　继续':'Ⅱ　暂停'
   $('#pause').disabled=!!motion.fault
   $('#rate').textContent=rate+'× 速度';$('#rate').hidden=motion.mode!=='tour'
   $('#manual').textContent=motion.fault?'重新练习':manual?'返回巡游':seat.pilot?'手动驾驶':'回驾驶位'
   showHint()
   $('#doors i').textContent='O'
   $('#doors span').textContent=jet()?'座舱盖':'侧滑门'
   $('#doors').hidden=flight&&jet()
   $('#engine span').textContent=unit===u?'旋翼演示':'涡扇演示'
   $('#wing').hidden=$('#gear').hidden=$('#flaps').hidden=unit===u
   $('#gear').lastChild.textContent=opts.gear?'放下起落架':'收起起落架'
   $('#flaps').lastChild.textContent=flight?'襟翼':'舵面演示'
   $('#variant').textContent=__LOCAL__?'直-20　通用直升机':unit===u?'UH-1H　休伊':'F-16C　战隼'
   $('#about').textContent=__LOCAL__?'打开两侧滑门参观客舱，展开机背检修罩查看双发舱。开启蒙皮透视可查看机身骨架和尾传动。':unit===u?'打开侧滑门观察双排帆布座，展开检修罩查看机顶传动和发动机。':'打开座舱盖、抬起机翼和发动机盖板，查看座舱、翼梁和发动机。'
   if(opts.section)$('#about').textContent=unit===u?'蒙皮透视 · 机舱地板下方是框梁，机顶传动机构沿尾梁通向尾桨。':'蒙皮透视 · 从机鼻向后可查看座舱、起落架舱、进气道和发动机。'
   refreshPanel()
 }
 function refreshPanel(){
   const m=motion,j=jet()
   if(!flight)return
   if(j){
     active('#gear',m.gearDown);active('#flaps',m.flapDown)
     $('#gear').lastChild.textContent=m.gear===1?'收起起落架':m.gear===0?'放下起落架':m.gearDown?'起落架放下中':'起落架收起中'
     $('#gear').disabled=m.grounded||!!m.fault
     $('#flaps').lastChild.textContent=m.flaps===1?'收起襟翼':m.flaps===0?'放下襟翼':m.flapDown?'襟翼放下中':'襟翼收起中'
   }else $('#gear').disabled=false
   const status=m.fault|| (m.stalled?'低速失速':m.afterburner?'加力中':m.grounded?(speed>.15?(m.braking?'着陆滑跑':'地面滑行'):j?'跑道 · 已停稳':onPad(m.x,m.z)?'停机坪 · 已停稳':'已落地'):m.braking?'减速中':m.mode==='tour'?(j?'校园巡游':pilot.label):m.mode==='approach'?'自动进近':manual?'手动飞行':'驾驶员接管')
   $('#phase').textContent=paused&&!m.fault?'已暂停':status+(jet()&&driving()&&(trigger||burst>0)?'　·　机炮':'')
   if(!j&&manual&&!m.fault&&!paused&&!m.grounded){
     const v=mouse.vertical?mouse.speedGoal:m.keyDrive&&m.braking?0:m.speed
     $('#phase').textContent=Math.abs(v)<.08?(Math.abs(m.speed)>.45?'悬停制动':'悬停'):(v<0?'后退':'前飞')+' · '+Math.round(Math.abs(v)*3.6)+' km/h'
     if(Math.abs(m.vs)>.65)$('#phase').textContent+=(m.vs>0?'　上升':'　下降')
   }
   $('#powerTitle').textContent=j?'油门':'总距'
   $('#power').textContent=Math.round(100*m.throttle)+'%'
   $('#bar').style.width=(100*m.throttle)+'%'
   $('#readout').classList.toggle('hot',!!(m.afterburner||m.stalled||m.fault))
   $('#mach').textContent=j?'M '+(speed/sonic(pos.y)).toFixed(2):seat.label
   $('#vertical').textContent=(m.vs>0?'+':'')+m.vs.toFixed(1)+' m/s'
   $('#height').textContent=Math.round(pos.y)
   $('#speed').textContent=Math.round(speed*3.6)
   $('#bearing').textContent=String(Math.round(wrap(.25-yaw/(2*PI))*360)%360).padStart(3,'0')
 }
 function enter(fly,which=unit,mode='tour'){
   wreck.clear();document.body.classList.remove('wrecked');exercise=mode
   release();unit=which;flight=fly;paused=false;manual=fly&&['start','high'].includes(mode);rate=1
   motion=start(unit.kind,mode==='land'?'approach':mode);if(!fly)Object.assign(motion,{mode:'hangar',speed:0,grounded:true,throttle:0});if(mode==='land'){manual=true;motion.mode='manual';motion.gear=motion.flaps=0;motion.gearDown=motion.flapDown=false}
   if(mode==='impact'){
     // This starts a real, recoverable flight segment. No scripted hit,
     // countdown, or hidden obstacle: the same swept volumes decide contact.
     manual=true
     Object.assign(motion,{mode:'manual',x:683,y:61,z:785,yaw:PI/2,speed:jet()?92:30,
       pitch:0,vs:0,gear:jet()?0:1,gearDown:!jet(),throttle:jet()?.6:.5})
   }
   pilot=jet()?null:director(motion,terrain)
   if(fly&&mode==='tour')pilot?.place()
   $('#destination').selectedIndex=0
   if(!fly){
     charts.update(motion,null,null,false)
     if(updateMFD)updateMFD(motion,0,0)
   }
   stamp=-Infinity
   progress=jet()?.048:.989
   // Spawning on an air corridor is not a flight through the scenery
   // between the default origin and the spawn point.
   if(fly&&jet()&&mode==='tour')Object.assign(motion,jetRoute.getPointAt(progress))
   document.body.classList.toggle('hangar',!fly)
   opts={};unit.reset(flight);unit.cut(false);school.visible=fly;studio.visible=!fly
   $('#keys').hidden=true;$('#gear').disabled=false;$('#credits').hidden=!jet()
   u.rig.visible=unit===u;if(f)f.rig.visible=unit===f
   scene.background=new T.Color(fly?0xdfecef:0x364449);scene.fog=fly?skyFog:roomFog
   $('#seat').replaceChildren(...unit.crew.seats.map(s=>new Option(s.label,s.id)))
   $('#seat').hidden=jet();seat=unit.crew.seats[0]
   $('#practice').options[1].textContent=jet()?'跑道起飞':'停机坪起飞'
   $('#practice').options[3].hidden=$('#practice').options[4].hidden=!jet()
   $('#practice').selectedIndex=0
   $('#hint').hidden=true
   setView('out')
   if(mode==='impact')note('碰撞演示 · 已进入近楼航段，可手动避让')
   if(mode==='start')note(jet()?'Shift 加速，约 260 km/h 后上移鼠标或按 S 抬头':'Shift 起飞 · 松开定高 · X 自动悬停')
   if(mode==='approach')note('自动着陆演示 · 可随时切换手动驾驶')
   if(mode==='land')note('手动进近 · G 放轮　F 放襟翼　接地后按 B')
   if(mode==='high')note('按住 Shift 开启加力')
 }
 function pilotControl(){
   if(!flight||motion.fault)return false
   if(!seat.pilot){note('请切换到驾驶位');return false}
   if(!manual){
     unlockSound()
     manual=true;rate=1;paused=false;motion.mode='manual';motion.yawRate=0;motion.keyDrive=false;motion.rollDemand=motion.roll;motion.pitchDemand=motion.pitch
     recenter();if(view==='out'||jet()){if(jet()&&view==='down')setView('out');else resetView()}
     updateLabels()
   }
   return true
 }
 function toggle(key){
   if(flight&&(key==='gear'||key==='flaps')){
     if(!jet()||motion.fault)return
     if(paused){note('已暂停 · 空格继续');return}
     if(key==='gear'&&motion.grounded){note('接地时起落架锁定');return}
     if(!pilotControl())return
     if(key==='gear')motion.gearDown=!motion.gearDown
     else motion.flapDown=!motion.flapDown
     refreshPanel();return
   }
      if(!flight&&key==='engine'&&opts.service&&unit===u)opts.service=false
   if(!flight&&key==='service'&&unit===u)opts.engine=false
   opts[key]=!opts[key]
   if(key==='section'){
      unit.cut(opts.section);setView('out')
      if(opts.section){angle=unit===u?-1.38:-1.34;elev=unit===u?.27:.64;zoom=unit===u?.88:.93}
   }else if(['service','wing','gear','flaps'].includes(key)&&opts[key]){
      setView('out')
      if(key==='service'){angle=__LOCAL__?1.849:unit===u?-1.12:-1.95;elev=__LOCAL__?.164:unit===u?.39:.34;zoom=__LOCAL__?.255:unit===u?.29:.32;look=1}
      if(key==='wing'){angle=-1.21;elev=.86;zoom=.40;look=2}
      if(key==='gear'){angle=-.89;elev=.09;zoom=.77}
   }else if((key==='service'||key==='wing')&&!opts[key])resetView()
   updateLabels()
 }

 function jump(x,z,name=null){
   if(wreck.active)return
   if(motion.fault&&!jet()){note('请先重新练习');return}
   if(jet()){
     let best=Infinity
     jetTrail.forEach((v,k)=>{const score=(v.x-x)**2+(v.z-z)**2;if(score<best){best=score;progress=k/240}})
   }else{
     release();manual=false;paused=false;rate=1
     pilot.command(name?{x,z,name}:null)
     updateLabels();return
   }
   release();motion=start(unit.kind);Object.assign(motion,jetRoute.getPointAt(progress));manual=false;paused=false;rate=1;updateLabels()
 }
 function clean(v){$('#hud').classList.toggle('hidden',v);$('#exit').hidden=!v}
 installSnapshot(renderer,scene,camera,()=>unit,note)
 function guide(show){
    lastPointer=null;if(show){lookKey(false);endLook();unlock();trigger=false;burst=0}
    $('#keys').hidden=!show;$('#credits').hidden=!jet()
    if(!show)return
    const j=jet()
    const commands=[
      ...(j?[
       ['移动鼠标','白圈选定方向，黄色标记显示机头'],
       ['按住 C','沿当前机头方向飞行，鼠标环视，松开回正'],
       ['R / T','改平并保持航向 / 锁定鼠标'],
       ['Alt / Esc','按住 Alt 操作界面 / 退出鼠标锁定']
      ]:[
       ['移动鼠标','左右定航向，上下增减前飞速度'],
       ['按住 C','移动鼠标自由环视，松开回正'],
       ['X / T','制动悬停 / 锁定鼠标'],
       ['Alt / Esc','按住 Alt 操作界面 / 退出鼠标锁定']
      ]),
      ['Shift / Ctrl',j?'加油至满后持续加力 / 减油':'爬升 / 下降，松开后定高'],
      ['+ / −','也可调节动力，避免触发浏览器组合键'],
      ['W / S',j?'压低机头 / 抬头':'前飞 / 后退'],['A / D','左倾 / 右倾'],['Q / E','向左 / 向右偏航'],
      j?['G / F','收放起落架 / 襟翼']:['V / O','保持高度 / 开关舱门'],['B',j?'空中减速 / 地面制动':'水平减速'],
      ...(j?[[ '左键点按 / 按住','手动驾驶时机炮点射 / 连射' ]]:[]),['右键拖动','临时环视，松开回正'],
      ['M','全校地图、路网和跟随机位'],['1 / 2','机外 / 回到所选座位'],['空格 / N','暂停 / 切换声音'],['L / H / P','地标 / 界面 / 按所选尺寸留影']]
    $('#keys dl').innerHTML=commands.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')
 }
 $('#guide').onclick=()=>guide($('#keys').hidden);$('#closeKeys').onclick=()=>guide(false)
 for(const b of all('[data-view]'))b.onclick=()=>setView(b.dataset.view)
 for(const s of ['engine','doors','service','wing','gear','flaps','section'])$('#'+s).onclick=()=>toggle(s)
 $('#type').onchange=e=>{enter(flight,e.target.value==='u'?u:f);e.target.blur()}
 $('#seat').onchange=e=>{const id=e.target.value;setView(id.includes('pilot')?'pilot':'cabin',id);e.target.blur()}
 $('#practice').onchange=e=>{unlockSound();enter(true,unit,e.target.value);e.target.blur()}
 $('#tour').onclick=()=>{
   if(jet()||!flight||motion.fault)enter(true)
   else if(motion.mode!=='tour'||pilot.target){jump();resetView()}
   else{paused=false;updateLabels()}
 }
 $('#scenic').onclick=()=>{
    if(!pilot)return
    pilot.slow=!pilot.slow
    if(motion.mode!=='tour'||pilot.target)jump()
    updateLabels()
 }
 $('#shop').onclick=()=>enter(false)
 $('#pause').onclick=()=>{release();paused=!paused;updateLabels()}
 $('#rate').onclick=()=>{rate=rate===1?2:rate===2?.5:1;updateLabels()}
 $('#reset').onclick=()=>{resetView();if(direct()){if(jet())mouse.level(motion);else recenter()}}
 $('#manual').onclick=()=>{
    if(motion.fault)enter(true,unit,exercise==='tour'?'start':exercise)
    else if(manual){jump(pos.x,pos.z);resetView()}
    else if(!seat.pilot)setView('pilot')
    else pilotControl()
 }
 $('#clean').onclick=()=>clean(true);$('#exit').onclick=()=>clean(false)
 $('#fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 for(const [name] of sites)$('#destination').add(new Option(name,name))
 $('#destination').onchange=e=>{
    const [name,x,z]=sites.find(v=>v[0]===e.target.value)
    jump(x,z,name);e.target.selectedIndex=0;e.target.blur()
 }
 const controls=new Set(['KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE','KeyB','ShiftLeft','ShiftRight','ControlLeft','ControlRight','Equal','Minus','NumpadAdd','NumpadSubtract','KeyV'])
 document.addEventListener('keydown',e=>{
   const k=e.code
   if(k==='KeyM'&&flight&&!wreck.active&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      if(!e.repeat)showMap()
      e.preventDefault();return
   }
   if(atlas.open)return
   if(wreck.active){
      if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
        if(k==='KeyR')$('#manual').click()
        if(k==='KeyN')$('#audio').click()
        if(k==='KeyP')$('#save8k').click()
        if(k==='KeyH'||k==='Escape')clean(k!=='Escape'&&$('#exit').hidden)
      }
      return
   }
   if(k==='AltLeft'||k==='AltRight'){lastPointer=null;if(direct()){down.add(k);unlock();e.preventDefault()}return}
   if(e.altKey||e.metaKey||e.target.tagName==='SELECT'&&k.startsWith('Arrow'))return
   if(e.ctrlKey&&!k.startsWith('Control')&&!down.has('ControlLeft')&&!down.has('ControlRight'))return
   if(e.ctrlKey&&controls.has(k))e.preventDefault()
   if(k==='Space')e.preventDefault()
   if(e.repeat)return
   if(k==='KeyC'&&flight&&!paused&&!motion.fault&&$('#keys').hidden){
     e.preventDefault();lookKey(true);return
   }
   if(k==='KeyT'&&direct()){$('#lock').click();return}
   if(k==='KeyX'&&flight&&!jet()&&!paused&&pilotControl()){
     if(motion.grounded)return
     down.clear();mouse.level(motion);mouse.speedGoal=0;motion.throttle=.5;lastPointer=null
     note('自动悬停 · 刹停并保持高度');return
   }
   if(k==='KeyR'&&jet()&&direct()){mouse.level(motion);lastPointer=null;note('保持当前航向 · 机翼改平');return}
   if(k==='KeyP'){$('#save8k').click();return}
   if(k==='KeyL'&&flight)$('#poi').click()
   if(k==='KeyN'&&flight)$('#audio').click()
   if(k==='Space'&&flight)$('#pause').click()
   if(k==='Escape'||k==='KeyH'){if(k==='Escape')unlock();guide(false);clean(k!=='Escape'&&$('#exit').hidden)}
   if(k==='Digit1'||k==='Digit2')setView(k==='Digit1'?'out':seat.pilot?'pilot':'cabin',seat.id)
   const b={KeyO:'doors',KeyM:'service',KeyR:'engine',KeyF:'flaps',KeyG:'gear',KeyB:'wing',KeyX:'section'}[k]
   if(b&&(!flight||['doors','gear','flaps'].includes(b))&&!$('#'+b).hidden)toggle(b)
   if(flight&&controls.has(k)){
     if(k==='KeyV'&&jet()||paused)return
     if(!manual&&k.startsWith('Control')&&!seat.pilot)return
     if(!pilotControl())return
     if(k==='KeyV'){motion.throttle=.5;motion.vs=0;note('保持高度 · B 水平制动')}
     down.add(k)
   }
 })
 document.addEventListener('keyup',e=>{
   down.delete(e.code)
   if(e.code==='KeyC')lookKey(false)
 })
 onblur=()=>{release();if(manual&&!paused){paused=true;updateLabels()}}
 cn.addEventListener('pointerleave',()=>{if(!locked()&&!drag)lastPointer=null})
 cn.oncontextmenu=e=>e.preventDefault()
 cn.onpointerdown=e=>{
   if(!keyLook)returnView=null
   if(!locked())cn.setPointerCapture(e.pointerId)
   if(e.button===2&&direct()){
     orbiting=true;lookBack=false;lastPointer=null
     drag=[e.clientX,e.clientY,e.button];return
   }
   if(e.button===0&&(keyLook||direct()&&!jet()))return
   if(e.button===0&&jet()&&driving()){trigger=true;burst=.13;return}
   drag=[e.clientX,e.clientY,e.button]
 }
 const endLook=()=>{
   if(orbiting){orbiting=false;lookBack=true;lastPointer=null}
   drag=null
 }
 cn.onlostpointercapture=cn.onpointercancel=()=>{endLook();trigger=false}
 cn.onpointerup=e=>{if(e.button===0)trigger=false;if(e.button===2||!orbiting)endLook()}
 cn.onpointermove=e=>{
   if(keyLook){
     if(drag){drag[0]=e.clientX;drag[1]=e.clientY}
     return
   }
   if(!drag){
     if(!flyingMouse()||e.altKey||held('AltLeft')||held('AltRight')||e.pointerType==='touch'){lastPointer=null;return}
     if(!jet()&&motion.grounded){lastPointer=null;return}
     let dx=e.movementX,dy=e.movementY
     if(!locked()){
       const x=e.clientX,y=e.clientY
       if(centreEntry){
         // Do not treat transit from a toolbar to the viewport as an order
         // to climb or dive. Arm near the flight centre, or after a rest.
         const centre=Math.abs(x-innerWidth*.5)<innerWidth*(jet()?.07:.17)&&Math.abs(y-innerHeight*.47)<innerHeight*(jet()?.038:.14)
         const rested=lastPointer&&performance.now()-lastPointer[2]>190
         if(!centre&&!rested){lastPointer=[x,y,performance.now()];return}
         centreEntry=false;lastPointer=null
       }
       if(!lastPointer){
         lastPointer=[x,y,performance.now(),true]
         // Crossing from a button or the browser chrome never steers the jet.
         return
       }
       if(jet()&&lastPointer[3]&&performance.now()-lastPointer[2]<115){
          const closer=Math.abs(y-innerHeight*.47)<Math.abs(lastPointer[1]-innerHeight*.47)
          if(closer&&Math.abs(x-lastPointer[0])<Math.abs(y-lastPointer[1])*.4){
             lastPointer=[x,y,performance.now(),true];return
          }
       }
       dx=x-lastPointer[0];dy=y-lastPointer[1];lastPointer=[x,y,performance.now()]
     }
     if(dx||dy)mouse.point(dx,dy,innerHeight,inside()?zoom:1,motion)
     return
   }
   const dx=locked()?e.movementX:e.clientX-drag[0],dy=locked()?e.movementY:e.clientY-drag[1];drag[0]=e.clientX;drag[1]=e.clientY
   if(drag[2]===2&&!inside()&&!manual){
     panX=clamp(panX-dx*.014*zoom,-7,7);panY=clamp(panY+dy*.014*zoom,-3,4)
   }else if(inside()){
     angle=clamp(angle+dx*.0038,-limit(),limit())
     elev=clamp(elev+dy*.0036,-78*D,(seat.pilot?70:65)*D)
   }else{
     angle-=dx*.005;elev=clamp(elev+dy*.005,flight?-.4:.035,1.564)
   }
 }
 cn.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.0013),inside()?.36:.085,inside()?1.12:3)}
 function move(dt){
    const m=motion
    if(wreck.active){wreck.frame(dt);return}
    const prev=m.mode==='tour'&&dt>0?{...m}:null
    if(m.mode==='tour'&&!jet()){
      const stage=pilot.stage
      pilot.update(dt)
      if(stage!==pilot.stage&&(pilot.stage==='route'||pilot.stage==='hold'))updateLabels()
    }else if(m.mode==='tour'){
      const track=jetRoute
      progress=wrap(progress+dt*m.speed/track.getLength())
      const p=track.getPointAt(progress),t=track.getTangentAt(progress),next=track.getTangentAt(wrap(progress+.009))
      m.x=p.x;m.z=p.z;m.y=p.y;m.yaw=Math.atan2(-t.z,t.x);m.vs=t.y*m.speed
      const bank=clamp((next.z*t.x-next.x*t.z)*3.8,-.96,.96)
      m.pitch=lerp(m.pitch,t.y,smooth(3,dt));m.roll=lerp(m.roll,bank,smooth(3,dt))
    }else{
      const boost=!!(held('ShiftLeft')||held('ShiftRight')||held('Equal')||held('NumpadAdd'))
      const reduce=!!(held('ControlLeft')||held('ControlRight')||held('Minus')||held('NumpadSubtract'))
      const controls={pull:held('KeyS')-held('KeyW'),bank:held('KeyA')-held('KeyD'),rudder:held('KeyQ')-held('KeyE'),brake:!!held('KeyB'),boost,reduce}
      if(!jet()&&manual)controls.altitudeHold=true
      if(direct()||driving()&&(!jet()||keyLook))mouse.controls(m,controls)
      const before=m.grounded
      if(!manual&&m.mode!=='approach'){
        if(m.grounded){controls.brake=true;m.throttle=0}
        else if(jet()){m.throttle=Math.max(m.throttle,.45);m.gearDown=m.flapDown=false}
        else m.throttle=.5
      }
      stepFlight(m,controls,dt,terrain)
      if(m.fault&&!m.crash&&!paused){paused=true;release();updateLabels();note(m.fault+' · 可从起降训练重新开始')}
      else if(!before&&m.grounded){recenter();note(jet()?'已接地 · B 刹车':'已落地')}
      else if(before&&!m.grounded&&jet())note('已离地 · G 收起落架　F 收襟翼')
    }
    if(prev)sweepFlight(prev,m,terrain)
    yaw=m.yaw;pitch=m.pitch;roll=m.roll;speed=Math.abs(m.speed)
    pos.set(m.x,m.y,m.z)
    const contact=jet()&&m.gear>.97&&pitch>0?1.95*Math.sin(pitch):0
    unit.rig.position.copy(pos);unit.rig.position.y+=contact
    unit.rig.rotation.set(roll,yaw,pitch,'YZX')
    if(m.crash){
       release();guide(false);manual=false;paused=false;rate=1;view='out'
       clean(false);$('#hint').hidden=true
       unit.update(0,opts,true,0,m.y,roll,pitch,time,true,m)
       sweep(false);wreck.start(unit,m)
       updateLabels();document.body.classList.add('wrecked')
       const c=m.crash
       $('#hitLabel').textContent=c.kind==='water'?'落水':c.speed>18?'撞毁':'受损停飞'
       $('#hitDetail').textContent=m.fault+'　·　'+Math.round(3.6*c.speed)+' km/h'
       $('#manual').textContent=exercise==='impact'?'R　重新演示':'R　重新练习'
       $('#tour').textContent='校园巡游'
    }
    field.update(pos,time)
    skyFog.density=clamp((m.mode==='tour'&&!jet()?.0011:.00032)/(1+Math.max(0,m.y-220)/800),.000022,.0011)
 }
 const steady=new T.Quaternion(),axis=new T.Euler()
 function cameraAt(dt){
   const follow=direct()&&!orbiting&&!keyLook
   if(follow)returnView=null
   if(keyLook&&jet()){
     offsetYaw*=Math.exp(-10*dt);offsetPitch*=Math.exp(-10*dt)
   }
   // Automatic flight and passenger seats have no forward view assist.
   // Return to the exact sightseeing angle from before C was pressed.
   if(returnView&&!keyLook&&!drag){
     const k=smooth(12,dt)
     angle+=delta(returnView.angle,angle)*k
     elev=lerp(elev,returnView.elev,k)
     if(Math.abs(delta(returnView.angle,angle))+Math.abs(returnView.elev-elev)<.001){
       angle=returnView.angle;elev=returnView.elev;returnView=null
     }
   }
   if(follow){
     const factor=smooth(10,dt)
     const yawLead=mouse.horizontal?delta(mouse.yaw,yaw):0
     const pitchLead=jet()&&mouse.vertical?mouse.pitch-pitch:0
     offsetYaw=lerp(offsetYaw,yawLead*.72,factor)
     offsetPitch=lerp(offsetPitch,pitchLead*.67,factor)
     const neutral=inside()?0:-PI
     const elevation=inside()?(jet()?-.224:seat.pitch):jet()?.212:.281
     angle+=delta(neutral,angle)*smooth(14,dt)
     elev=lerp(elev,elevation,smooth(14,dt))
     if(lookBack&&Math.abs(delta(neutral,angle))<.006&&Math.abs(elevation-elev)<.006)lookBack=false
   }
   // Retain the same pitch compensation and framing on C down/up.
   const stabilized=follow||keyLook&&direct()
   const ahead=stabilized&&!inside()
   const extTilt=ahead?clamp(elev-(jet()?pitch:pitch*.26)-offsetPitch,-1.22,1.24):elev
   const rig=unit.rig
   const small=unit===u
   let theta=angle+(flight?yaw:0)+(ahead?offsetYaw:0)
   const width=innerWidth/innerHeight
   const normal=Math.max(1,1.68/width)
   camera.fov=inside()?Math.min((small?71:73)*zoom,2*Math.atan(Math.tan(61*D)/width)/D):flight?46:38
   if(inside()){
     angle=clamp(angle,-limit(),limit())
     camera.position.copy(aim.fromArray(seat.eye)).applyQuaternion(rig.quaternion).add(rig.position)
     const gaze=!jet()&&stabilized?steady.setFromEuler(axis.set(roll*.48,yaw,pitch*.48,'YZX')):rig.quaternion
     camera.up.set(0,1,0).applyQuaternion(gaze)
     const az=seat.yaw+clamp(angle+(stabilized?offsetYaw*.50:0),-limit(),limit()),el=elev+(stabilized?offsetPitch*.34:0)
     aim.set(Math.cos(az)*Math.cos(el),Math.sin(el),-Math.sin(az)*Math.cos(el)).applyQuaternion(gaze).add(camera.position)
   }else{
     const distance=(view==='down'?259:flight?(__LOCAL__?23:small?19.8:18.7):(__LOCAL__?21.4:small?18.8:18.6))*zoom*normal
     aim.set(look===2?-.83:look?(__LOCAL__?-1.33:small?-1.45:-4.6):__LOCAL__?-1.26:small?-1:0,look===2?1.93:look?(__LOCAL__?3.326:small?2.72:2.26):flight?(__LOCAL__?2.19:small?1.88:2.38):__LOCAL__?2.31:small?2.13:2.22,look===2?2.8:0)
     aim.applyQuaternion(rig.quaternion).add(rig.position)
     aim.x+=panX*Math.sin(theta);aim.z+=panX*Math.cos(theta);aim.y+=panY
     camera.position.set(Math.cos(theta)*Math.cos(extTilt),Math.sin(extTilt),-Math.sin(theta)*Math.cos(extTilt)).multiplyScalar(distance).add(aim)
     camera.up.set(0,1,0)
     camera.position.y=Math.max(flight?terrain.height(camera.position.x,camera.position.z)+.28:.31,camera.position.y)
     if(view==='down')camera.position.y=Math.max(150,camera.position.y)
   }
   camera.lookAt(aim);camera.updateProjectionMatrix()
   if(ahead){
      camera.projectionMatrix.elements[9]=jet()?.289:.192
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
   }
   displayCourse(follow&&!lookBack&&$('#keys').hidden,motion,mouse)
   land.sky.position.copy(camera.position)
   sun.target.position.copy(rig.position)
   sun.position.copy(rig.position).add(new V(12,18,10))
 }
 function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight}

 onresize=resize;resize()
 if(f&&location.hash==='#f16'){$('#type').value='f';enter(true,f)}else enter(true)
 function frame(now){
   const dt=Math.min(.10,Math.max(0,(now-last)*.001));last=now
   const freeze=flight&&(paused||manual&&atlas.open)
   const step=freeze?0:flight?dt*rate:dt
   time+=step
   if(flight)move(step)
   else{unit.rig.position.set(0,0,0);unit.rig.rotation.set(0,0,0);pitch=roll=speed=0}
   if(wreck.active){
     const crash=motion.crash
     displayCourse(false,motion,mouse);labels(camera,false,view)
     if(hudGlass)hudGlass(motion,false,now)
     wreck.cameraAt(camera,land.sky)
     sun.target.position.copy(wreck.active.centre)
     sun.position.copy(wreck.active.centre).add(new V(12,18,10))
     fx.update(step,unit,unit.kind,{...motion,flight:true,paused:false,inside:false,time,
        altitude:pos.y,speed:0,trigger:false,crashed:true,crashWater:crash.kind==='water',impactSpeed:crash.speed})
     renderer.render(scene,camera);requestAnimationFrame(frame);return
   }
   sweep(flight&&unit===u&&!freeze)
   unit.update(step,opts,flight,speed,flight?pos.y:0,roll,pitch,time,freeze,motion)
   unit.crew.update({seat:seat.id,inside:inside(),flight,roll,pitch,throttle:motion.throttle,time})
   cameraAt(dt)
   if(jet()){
     hudGlass(motion,flight&&inside(),now)
     unit.refs.F16_PortFairing.visible=!opts.section
     if(driving()&&(trigger||burst>0)){
       const small=inside()?.00165:.00086
       camera.rotateX(small*(Math.sin(time*131)+.7*Math.sin(time*203)))
       camera.rotateY(small*.56*Math.cos(time*157))
     }
   }
   fx.update(step,unit,unit.kind,{...motion,flight,paused:freeze,trigger:jet()&&(trigger||burst>0)&&driving(),inside:inside(),altitude:pos.y,view,time,speed})
   burst=Math.max(0,burst-step)
   if(flight&&now-stamp>67){stamp=now;paintMap();refreshPanel()}
   if(flight)unit.gauges(motion,time,charts.layer==='street'?charts.overview:null,motion.mode==='tour'?pilot?.stage:null)
   else unit.gauges({...motion,speed:0,vs:0,x:0,y:0,z:0,yaw:0,pitch:0,roll:0,throttle:0,grounded:true,mode:'hangar',gear:1,flaps:0},time)
   labels(camera,flight&&showPOI,view)
   renderer.render(scene,camera)
   requestAnimationFrame(frame)
 }
 frame(performance.now())
 $('#curtain').remove()
 if(__TEST__){
   window.placeForTest=values=>{enter(true,unit,'start');Object.assign(motion,{grounded:false},values);move(0)}
   window.flightTest=()=>({wreck:!wreck.active?null:{time:wreck.active.time,centre:wreck.active.centre.toArray(),parts:wreck.active.bodies.filter(b=>!b.chip).length,original:unit.rig.visible},stage:motion.mode==='tour'?pilot?.stage:null,target:pilot?.target,layer:charts.layer,following:charts.follow,pos:pos.toArray(),view,flight,opts,manual,paused,angle,speed,faces:renderer.info.render.triangles,draws:renderer.info.render.calls,seat:seat.id,limit:limit(),trigger,speedGoal:mouse.speedGoal,aimYaw:mouse.yaw,aimPitch:mouse.pitch,mouseActive:mouse.active,orbiting:orbiting||keyLook,keyLook,elev,locked:locked(),inside:inside(),...motion})
   window.flyFor=seconds=>{for(let t=0;t<seconds&&!paused;t+=.04)move(.04)}
 }
}
main().catch(err=>{console.error(err);$('#curtain span').textContent='未能打开场景　'+err.message})
