// SPDX-License-Identifier: MIT
import './room.css'
import * as T from 'three'
import {createElement,Orbit,ScanFace,RotateCcw,Maximize,Shirt,Check,X,Pause,Play,Info} from 'lucide'
import {createAvatar} from '../../../src/view/avatar'
import {wardrobe,type Wearable} from '../../../src/view/avatar/wardrobe'
import {importModel} from '../../../src/view/avatar/import'
import {socialGestures,gestureLength} from '../../../src/view/avatar/socialGestures'
import {anatomy} from '../../../src/view/avatar/identity'
import {footSpeed} from '../../../src/systems/pace'
import {cadence} from '../../../src/systems/stride'
import {createClipPlayer} from '../../../src/systems/clips/drive'
import notice from '../../../art/takes/notice.json'

const $=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as E
const buttons=(q:string)=>[...document.querySelectorAll<HTMLButtonElement>(q)]
const icons={orbit:Orbit,focus:ScanFace,reset:RotateCcw,expand:Maximize,shirt:Shirt,check:Check,info:Info,close:X,pause:Pause,play:Play}
function icon(host:HTMLElement,id:keyof typeof icons){
  const svg=createElement(icons[id])
  const size=id==='info'||id==='check'?16:19
  svg.setAttribute('width',String(size));svg.setAttribute('height',String(size))
  svg.setAttribute('aria-hidden','true');svg.setAttribute('stroke-width','1.8')
  host.replaceChildren(svg)
}
const payload=(id:string)=>$('data-'+id).textContent!
function bytes(id:string){
  const str=atob(payload(id)),array=new Uint8Array(str.length)
  for(let i=0;i<str.length;i++)array[i]=str.charCodeAt(i)
  return array.buffer
}
const pressure=(el:HTMLElement,pressed:boolean)=>el.setAttribute('aria-pressed',String(pressed))
const shot=(el:HTMLImageElement,id:string)=>{
  const data=payload(id)
  if(data)el.src='data:image/jpeg;base64,'+data
  else el.hidden=true
}
for(const el of document.querySelectorAll<HTMLElement>('[data-icon]'))icon(el,el.dataset.icon as keyof typeof icons)
const cast:import('../../../src/view/art/cast').Catalogue=JSON.parse(new TextDecoder().decode(bytes('catalog')))
const serial=(i:number)=>String(i).padStart(2,'0')
$('total').textContent=serial(cast.length)
for(const row of cast){
  const el=document.createElement('button'),img=new Image()
  el.dataset.person=row.id;el.setAttribute('aria-label',row.name)
  img.alt='';shot(img,row.id+'-portrait');el.append(img)
  pressure(el,row===cast[0]);$('people').append(el)
}
const info=$<HTMLDialogElement>('info')
$('credits').onclick=()=>info.showModal()
$('close').onclick=()=>info.close()
$('details').onclick=()=>{
  const el=$('legal')
  if(!el.textContent)el.textContent=new TextDecoder().decode(bytes('legal'))
  el.hidden=!el.hidden
  if(!el.hidden)el.scrollIntoView({block:'nearest'})
}
const motions=[
  ['待机',notice.duration],['招手',gestureLength.invite],['指路',gestureLength.guide],['交谈',gestureLength.speak],['行走',3.6],['蹲起',2.9],['蹲行',4.0]
] as const
const clamp=(x:number,l=0,h=1)=>Math.max(l,Math.min(h,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const band=(t:number,end:number)=>smooth(t/.25)*smooth((end-t)/.36)
const stage=$('stage'),range=$<HTMLInputElement>('time'),readout=$('readout')
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
function fail(e:unknown){
  const box=$('load')
  box.hidden=false
  box.querySelector('span')!.hidden=true
  box.querySelector('p')!.textContent=e instanceof Error&&e.message.includes('WebGL')?'需要支持 WebGL 2 的浏览器':'试装未完成，请重新打开完整文件'
  console.error(e)
}
async function begin(){
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  stage.append(renderer.domElement)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,22)
  const key=new T.DirectionalLight(0xfff0de,1.87),fill=new T.DirectionalLight(0xdaefff,.78),
    edge=new T.DirectionalLight(0xfff4e6,1.36)
  key.position.set(-5,6,-4);fill.position.set(3,1,-4);edge.position.set(-3,4,5)
  key.castShadow=true;key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{near:1,far:16,left:-2.4,right:2.4,top:2.4,bottom:-2.4})
  key.shadow.normalBias=.006;key.shadow.bias=-.00014;key.shadow.radius=6
  key.shadow.camera.updateProjectionMatrix()
  scene.add(key,fill,edge,new T.HemisphereLight(0xfffdf9,0xe9def2,1.6))
  const floor=new T.Mesh(new T.PlaneGeometry(18,18),new T.ShadowMaterial({opacity:.134,color:0x284643}))
  floor.rotation.x=-Math.PI*.5;floor.position.y=-.008;floor.receiveShadow=true;scene.add(floor)
  const contact=document.createElement('canvas');contact.width=contact.height=128
  const brush=contact.getContext('2d')!,grad=brush.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#0a211b85');grad.addColorStop(.4,'#16312839');grad.addColorStop(1,'#18322900')
  brush.fillStyle=grad;brush.fillRect(0,0,128,128)
  const pad=new T.Mesh(new T.PlaneGeometry(1.24,.72),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(contact),transparent:true,depthWrite:false}))
  pad.rotation.x=-Math.PI*.5;scene.add(pad)
  const actor=createAvatar(bytes('player'))
  await actor.ready
  const look=createClipPlayer(notice,actor.rig,anatomy)
  const gesture=socialGestures(actor.rig)
  actor.root.visible=false;scene.add(actor.root)
  const prefs=new Map<string,number>()
  const query=new URLSearchParams(location.search)
  let id=cast.find(x=>x.id===query.get('character'))?.id??cast[0].id,suit:Wearable|undefined,loading=false
  let width=0,height=0,railTop=0,railBottom=0,turn=false,angle=.19,tilt=.065,zoom=0,target=0,dirty=true
  let playing=!reduced,action=0,time=.01,clock=0
  const ways=['前进','后退','左移','右移','斜走','转弯','起停']
  let direction=0,playbackRate=1
  const stepping=()=>action===4||action===6
  const heading=()=>[0,Math.PI,-Math.PI/2,Math.PI/2,-Math.PI/4,0,0][direction]
  const pace=()=>action===6?footSpeed(false,1):1.55
  const rate=()=>cadence(pace(),Math.sin(heading()),action===6?1:0)
  const duration=()=>!stepping()?motions[action][1]:direction===6?4.52:Math.round(rate()*motions[action][1])/rate()
  const speedAt=(t:number)=>pace()*(direction===6?smooth((t-.48)/.55)*smooth((3.63-t)/.67):1)
  // Scrubbing, uninterrupted playback and inspection use one contact clock.
  // For an accelerating take integrate its varying frequency just once.
  const startStop=new Map<number,number[]>()
  function phaseAt(t:number){
    if(direction!==6)return (t*rate())%1
    let phases=startStop.get(action)
    if(!phases){
      phases=[0]
      for(let i=0;i<=duration()*90;i++){
        const speed=speedAt((i+.5)/90)
        phases.push(phases[i]+cadence(speed,0,action===6?1:0)*smooth((speed-.024)/.84)/90)
      }
      startStop.set(action,phases)
    }
    const i=Math.floor(t*90)
    return (phases[i]+(phases[i+1]-phases[i])*(t*90-i))%1
  }
  function pose(t:number,dt:number){
    // N uses a 30-tick descent and 32-tick rise in the world. Include
    // both in the stop/start take, with room to recover the last foot.
    const low=action===6?(direction===6?smooth((t-.1)*3)*smooth((4.25-t)*90/32):1)
      :action===5?smooth((t-.25)/.85)*smooth((2.64-t)/.85):0
    const walking=stepping(),speed=walking?speedAt(t):0
    const yaw=walking&&direction===5?.93*Math.sin(2*Math.PI*t/duration()):0
    actor.root.rotation.y=yaw
    actor.update({time:clock,dt,speed:speed*Math.cos(heading()),strafe:speed*Math.sin(heading()),yaw,
      grounded:true,vertical:0,action:'free',stridePhase:walking?phaseAt(t):0,crouch:low,pitch:0,looking:.082*Math.sin(clock*.85),
      charge:0,steer:0,release:0,held:null,carry:null,ride:null,ground:{height:()=>0,rise:0}})
    const w=band(t,duration())
    if(action===0)look.apply(t,{torso:.32*w,head:.54*w})
    gesture(action===1?'invite':action===2?'guide':action===3?'speak':undefined,t)
    dirty=true
  }
  function seek(t:number){
    time=clamp(t,0,duration())
    for(let i=26;i>=0;i--){
      clock=action*8+time-i/60+1
      const at=time-i/60
      pose(at<0&&stepping()&&direction!==6?duration()+at:Math.max(0,at),1/60)
    }
    track()
  }
  function track(){
    const x=time/duration()
    range.value=String(Math.round(x*1000))
    range.style.setProperty('--x',x*100+'%')
    range.setAttribute('aria-valuetext',time.toFixed(1)+' 秒')
    readout.textContent=time.toFixed(1)+' s'
  }
  function play(p:boolean){
    playing=p
    if(playing&&time>=duration())time=0
    $('play').setAttribute('aria-label',p?'暂停':'播放')
    icon($('play').querySelector('i')!,p?'pause':'play')
  }
  function way(n:number){
    direction=n
    buttons('#way button').forEach((el,i)=>pressure(el,i===n))
    seek(0)
    play(true)
  }
  ways.forEach((label,i)=>{
    const b=document.createElement('button')
    b.dataset.way=String(i);b.textContent=label
    b.onclick=()=>way(i);pressure(b,i===direction);$('way').append(b)
  })
  function motion(n:number){
    action=n
    $('way').hidden=!stepping()
    $('app').classList.toggle('walking',stepping())
    rails()
    buttons('#motion button').forEach((el,i)=>pressure(el,i===action))
    seek(0)
    play(true)
  }
  motions.forEach(([label],i)=>{
    const el=document.createElement('button')
    el.textContent=label;pressure(el,i===action)
    el.onclick=()=>motion(i);$('motion').append(el)
  })
  range.oninput=()=>{play(false);seek(duration()*Number(range.value)/1000)}
  $('play').onclick=()=>play(!playing)
  $('speed').onclick=()=>{
    playbackRate=playbackRate===1?.5:playbackRate===.5?.25:1
    $('speed').textContent=playbackRate+'×'
    $('speed').setAttribute('aria-label','切换速度，当前 '+playbackRate+' 倍')
  }
  function wear(n:number){
    if(!suit?.wear(suit.options()[n]))return
    prefs.set(id,n)
    buttons('[data-look]').forEach((el,i)=>pressure(el,i===n))
    dirty=true
  }
  async function select(next:string){
    if(loading||suit&&next===id)return
    const character=cast.find(r=>r.id===next)!
    loading=true;$('load').hidden=false
    for(const el of buttons('[data-person],[data-look]'))el.disabled=true
    try{
      const body=wardrobe(await importModel(bytes(next)))
      try{
        for(const look of character.clothes.slice(1)){
          const jacket=await importModel(bytes(look.path!))
          try{body.attach(jacket)}catch(e){jacket.dispose?.();throw e}
        }
      }catch(e){body.dispose?.();throw e}
      id=next;suit=body
      actor.mountModel(body);actor.setModel('custom')
      actor.root.visible=true
      $('name').textContent=character.name;$('number').textContent=serial(cast.indexOf(character)+1)
      $('role').textContent=character.location
      $('choices').replaceChildren()
      for(const [i,look] of character.clothes.entries()){
        const button=document.createElement('button'),swatch=document.createElement('div'),img=new Image()
        const title=document.createElement('span'),check=document.createElement('i')
        title.textContent=look.name;icon(check,'check')
        img.alt='';shot(img,look.id+'-close')
        swatch.className='swatch';swatch.append(img)
        button.dataset.look=String(i);button.onclick=()=>wear(i)
        button.setAttribute('aria-label',look.name);button.title=look.name
        button.append(swatch,title,check);$('choices').append(button)
      }
      buttons('[data-person]').forEach(el=>pressure(el,el.dataset.person===next))
      wear(prefs.get(id)??0);$('load').hidden=true;rails()
    }finally{
      loading=false
      for(const el of buttons('[data-person],[data-look]'))el.disabled=false
    }
  }
  buttons('[data-person]').forEach(el=>el.onclick=()=>select(el.dataset.person!).catch(fail))
  function rails(){
    railTop=Math.max(120,Math.ceil($('looks').getBoundingClientRect().bottom+8))
    railBottom=height-$('motion').getBoundingClientRect().top+(stepping()?52:16)
    dirty=true
  }
  function resize(){
    width=stage.clientWidth;height=stage.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,2350/Math.max(width,height)))
    renderer.setSize(width,height,false)
    rails()
  }
  function orbit(on:boolean){turn=on;pressure($('auto'),on)}
  function focus(to:number){
    target=clamp(to)
    if(reduced)zoom=target
    dirty=true;pressure($('focus'),to>.49)
  }
  function reset(){
    angle=0;tilt=.065;focus(0);orbit(false)
  }
  $('reset').onclick=reset
  $('focus').onclick=()=>focus(target>.49?0:1)
  $('auto').onclick=()=>orbit(!turn)
  $('full').hidden=!document.fullscreenEnabled
  $('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
  const drags=new Map<number,PointerEvent>()
  function span(){
    const [a,b]=drags.values()
    return Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)
  }
  stage.onpointerdown=e=>{
    if(e.button!==0)return
    stage.setPointerCapture(e.pointerId);orbit(false)
    drags.set(e.pointerId,e)
  }
  stage.onpointermove=e=>{
    const last=drags.get(e.pointerId)
    if(!last)return
    const d=drags.size===2?span():0
    drags.set(e.pointerId,e)
    if(d)focus(target+(span()-d)/280)
    else{
      angle+=(e.clientX-last.clientX)*Math.PI*1.9/Math.min(height,width)
      tilt=clamp(tilt+(e.clientY-last.clientY)*.004,-.22,.58)
    }
    dirty=true
  }
  stage.onpointerup=stage.onlostpointercapture=stage.onpointercancel=e=>drags.delete(e.pointerId)
  stage.onwheel=e=>{e.preventDefault();focus(target-e.deltaY*(e.deltaMode ? .03 : .00175))}
  stage.ondblclick=()=>focus(target>.49?0:1)
  addEventListener('keydown',e=>{
    if(info.open||e.target===range||e.metaKey||e.ctrlKey||e.altKey)return
    if(e.key===' '&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();play(!playing)}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){orbit(false);angle+=e.key==='ArrowRight'?.11:-.11;dirty=true}
    if(stepping()&&!e.repeat){
      const index=['KeyW','KeyS','KeyA','KeyD'].indexOf(e.code)
      if(index>=0)way(index)
    }
    if(e.key==='Home')reset()
  })
  function frame(){
    const ratio=width/height,narrow=ratio<=1&&width<=930,short=height<580
    // Reserve the control rails once per layout. Size the gate to the
    // *whole* reach, including the extended index at any orbit angle.
    const low=action===6&&direction!==6
    const top=narrow?railTop:0,bottom=narrow?railBottom:0
    const bodyHeight=low?1.34:action===1?1.92:1.84
    const span=narrow?Math.max(bodyHeight*height/Math.max(185,height-top-bottom),
      (action===2?1.32:action===1?1.27:stepping()?1.21:1.06)/ratio):
      (low?2.06:2.4)+(short?.36:0)
    const head=actor.rig.head.position.y
    const close=Math.max(.75,narrow ? .535/ratio : .75)
    const extent=span+(close-span)*zoom
    const base=narrow?bodyHeight*.5+(top-bottom)*span/(2*height):(low?.652:.888)-(short?.018:.033)*span
    const center=base+(head-.078-base)*zoom
    const offset=narrow&&action===2?.239*Math.cos(angle-.532)*(1-zoom):0
    $('app').classList.toggle('close',zoom>.24)
    camera.top=extent*.5;camera.bottom=-camera.top;camera.right=camera.top*ratio+offset;camera.left=-camera.top*ratio+offset
    camera.position.set(Math.sin(angle)*4,center+tilt*4,-Math.cos(angle)*4)
    camera.lookAt(0,center,0)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera);dirty=false
  }
  addEventListener('resize',resize)
  resize()
  const links=['idle','wave','guide','talk','walk','squat','crouch']
  function linkedMotion(){
    const index=links.indexOf(location.hash.slice(1))
    if(index<0)return false
    motion(index)
    if(reduced)play(false)
    return true
  }
  if(!linkedMotion()){seek(time);play(playing)}
  await select(id)
  addEventListener('hashchange',linkedMotion)
  let then=performance.now()
  function step(now:number){
    const dt=Math.min(.065,Math.max(0,(now-then)*.001))
    then=now
    if(!document.hidden&&!info.open){
      if(playing){
        const delta=dt*playbackRate
        time=(time+delta)%duration()
        clock+=delta;pose(time,delta);track()
      }
      if(turn){angle+=dt*.48;dirty=true}
      if(zoom!==target){
        zoom+=(target-zoom)*(1-Math.exp(-dt*12))
        if(Math.abs(target-zoom)<.002)zoom=target
        dirty=true
      }
      if(dirty)frame()
    }
    requestAnimationFrame(step)
  }
  frame()
  if(query.has('qa')){
    Object.assign(window,{fitting:{
      inspect:()=>{
        const mesh=suit!.root.getObjectByName('head') as T.SkinnedMesh
        return {id,action,playing,time,zoom,angle,direction,duration:duration(),
          feet:[actor.rig.footL.position.toArray(),actor.rig.footR.position.toArray()],
          hip:actor.rig.hip.position.toArray(),current:suit!.current,options:suit!.options(),
          head:mesh.uuid,geometry:mesh.geometry.uuid,
          pose:actor.rig.head.matrixWorld.elements.slice(),skeleton:mesh.skeleton.uuid,
          eyes:!Array.isArray(mesh.material)&&mesh.material.customProgramCacheKey().includes('campus-portrait'),
          active:suit!.root.children.map(item=>item.visible&&!!item.getObjectByName('outer')?.visible),
          memory:renderer.info.memory,draws:renderer.info.render.calls}
      },
      card:(mode:'face'|'fabric')=>{
        // Render from the moving skinned mesh, not from the concept art.
        const head=actor.rig.head.position
        const fabric=mode==='fabric',r=fabric ? .273 : .24,y=fabric?1.25:head.y+.007
        const x=fabric?0:head.x,cam=new T.OrthographicCamera(-r,r,r,-r,.001,14)
        cam.position.set(x+(fabric?-.7:.9),y+.11,-4)
        cam.lookAt(x,y,0)
        scene.background=new T.Color(0xeceae3)
        renderer.setPixelRatio(1);renderer.setSize(148,148,false);renderer.render(scene,cam)
        const url=renderer.domElement.toDataURL('image/jpeg',.91)
        scene.background=null;resize();frame()
        return url
      },
      seek:(n:number,t:number)=>{motion(n);play(false);seek(t);frame()},
      view:(yaw:number,distance:number,pitch=.065)=>{orbit(false);angle=yaw;tilt=pitch;focus(distance);zoom=target;frame()},
      wear:(n:number)=>{wear(n);frame()},
      advance:(dt:number)=>{time=(time+dt)%duration();clock+=dt;pose(time,dt);track();frame()}
    }})
  }
  requestAnimationFrame(step)
}
begin().catch(fail)
