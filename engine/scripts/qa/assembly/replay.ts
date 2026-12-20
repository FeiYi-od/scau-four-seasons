// SPDX-License-Identifier: MIT
import * as T from 'three'
import {createAvatar} from '../../../src/view/avatar'
import {Footing} from '../../../src/view/avatar/ground'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {HZ} from '../../../src/kernel/protocol'
import type {Vec} from '../../../src/content/schema'
import {assemble,preview,inspect,play,type Assembly,type Route} from './fixture'
import {dispose,section,vehicle} from './graphic'

declare const GRADE:number,STOREY:number,BODY:string
const el=<E extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as E
const canvas=document.querySelector('canvas')!,grade=el<HTMLInputElement>('grade')
const storey=el<HTMLInputElement>('storey'),seek=el<HTMLInputElement>('seek')
const signed=(x:number)=>((x>0?'+':'')+x.toFixed(2)+' m')
const routes=[...document.querySelectorAll<HTMLButtonElement>('[data-route]')]
const labels:Record<string,string>={'lane.base':'起点','lane.apron':'门前','lane.grade':'坡道',
  'lower.entry':'首层门厅','upper.landing':'二层平台','upper.entry':'二层洞口','flight':'楼梯'}
type Frame={p:Vec;yaw:number;pitch:number;speed:number;vertical:number;stride?:number;ground:boolean;support?:string;front:number;rear:number}

async function begin(){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,130)
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio))
  const sun=new T.DirectionalLight('#ffefd6',2.1)
  sun.position.set(18,32,1);sun.target.position.set(0,0,-16);sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.014;sun.shadow.bias=-.00025
  Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:1,far:75})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target,new T.HemisphereLight('#f6faff','#e7daad',1.65))
  const avatar=createAvatar(Uint8Array.from(atob(BODY),c=>c.charCodeAt(0)).buffer)
  await Promise.all([ready(),avatar.ready])
  scene.add(avatar.root)
  let route:Route='walk',removed=false,follow=matchMedia('(max-width:650px)').matches
  let assembly:Assembly,world:World,foot:Footing,hall:T.Group,bike:ReturnType<typeof vehicle>
  let playing=false,cursor=0,time=0,raf=0,last=-1,back=0
  const frames:Frame[]=[],origin=new T.Vector3(),size=new T.Vector3()
  const width=()=>canvas.clientWidth,height=()=>canvas.clientHeight
  const short=()=>route==='edge'||route==='down'
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
  const track=(slider:HTMLInputElement)=>slider.style.setProperty('--pct',
    100*(slider.valueAsNumber-Number(slider.min))/(Number(slider.max)-Number(slider.min))+'%')
  const range=()=>{
    track(grade);track(storey)
    el('slope').textContent=(grade.valueAsNumber>0?'+':'')+grade.value+'%'
    el('rise').textContent=storey.valueAsNumber.toFixed(Math.max(2,digits(STOREY)))+' m'
  }

  function draw(index:number){
    const f=frames[index],riding=route==='drive',previous=frames[last]
    const delta=previous&&index>last&&index-last<10?(index-last)/HZ:0
    const root=avatar.root
    root.position.fromArray(f.p);root.rotation.set(f.pitch,f.yaw,0,'YXZ')
    const spec=world.defs.get('bike')!.ride!,mirror=([x,y,z]:Vec):Vec=>[-x,y,z]
    if(riding){
      bike.g.position.copy(root.position);bike.g.quaternion.copy(root.quaternion)
      bike.wheels[0].rotation.x=-f.front/spec.wheelRadius
      bike.wheels[1].rotation.x=-f.rear/spec.wheelRadius
    }
    const d:Vec=delta?[f.p[0]-previous.p[0],f.p[1]-previous.p[1],f.p[2]-previous.p[2]]:[0,0,0]
    const ground=!riding&&f.ground?foot.frame(f.p,f.yaw,d):undefined
    if(ground&&!delta)ground.motion.reset=true
    // A seek has no preceding pose. Settle the display rig at the selected
    // frame; the root and the support always come from that measured tick.
    for(let i=0;i<(delta?1:7);i++)avatar.update({dt:delta||.04,time:index/HZ,
      action:riding?'ride':'free',speed:f.speed,vertical:f.vertical,grounded:f.ground,ground,
      stridePhase:f.stride,yaw:f.yaw,strafe:0,charge:0,release:0,steer:0,pitch:0,carry:null,held:null,
      ride:riding?{seat:spec.seat,leftGrip:mirror(spec.grip),rightGrip:spec.grip,
        leftRest:mirror(spec.foot),rightRest:spec.foot}:null})
    last=index
    const {well}=assembly,aspect=width()/height()
    const close=follow,focus=origin.clone()
    const sight=new T.Vector3(1,close?.27:.51,close?.21:.57).normalize()
    const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),sight).normalize()
    const up=new T.Vector3().crossVectors(sight,right)
    const extent=(v:T.Vector3)=>Math.abs(v.x)*size.x+Math.abs(v.y)*size.y+Math.abs(v.z)*size.z
    let span=Math.max(extent(right)*1.16,extent(up)*aspect*1.08)
    if(close){
      focus.copy(root.position);focus.y+=.8
      focus.z-=route==='down'?-.62:.62
      span=Math.max(6.5,aspect*(short()?6.7:7.5))
    }else focus.addScaledVector(right,span*.027)
    camera.position.copy(focus).addScaledVector(sight,60);camera.lookAt(focus)
    Object.assign(camera,{left:-span/2,right:span/2,top:span/(2*aspect),bottom:-span/(2*aspect)})
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    for(const [id,h] of [['upper',well.top],['lower',well.bottom]] as const){
      const mark=el(id),s=close?Math.min(back,Math.max(assembly.entrance,-f.p[2]+(route==='down'?1.1:2.3))):back
      const p=new T.Vector3(1,h,-s).project(camera)
      mark.hidden=p.x>.89||p.x<-.65||p.y>.92||p.y<-.75
      mark.style.top=(1-p.y)*50+'%'
      mark.textContent=(id==='upper'?'二层 ':'首层 ')+signed(h)
      mark.style.setProperty('--length',Math.max(6,(1-p.x)*width()/2-mark.offsetWidth)+'px')
    }
    const status=f.ground?(labels[f.support??'']??'楼梯'):'离地'
    el('measure').classList.toggle('fall',!f.ground)
    el('part').textContent=status+' · '+(riding?'轮底标高':'脚底标高')
    el('height').textContent=signed(f.p[1])
    seek.valueAsNumber=index;track(seek)
    document.querySelector('time')!.textContent=(index/HZ).toFixed(2)+' / '+((frames.length-1)/HZ).toFixed(2)+' s'+(route==='edge'?' · ½×':'')
    seek.setAttribute('aria-valuetext',status+' '+(index/HZ).toFixed(2)+' 秒')
  }
  function advance(t:number){
    if(!playing)return
    // The first RAF may belong to the frame in which the track was built.
    // Its timestamp can therefore precede the start sampled by pause().
    const elapsed=Math.max(0,Math.min(100,t-time))
    cursor=Math.min(frames.length-1,cursor+elapsed*HZ/1000*(route==='edge'?.5:1))
    time=Math.max(time,t)
    if(Math.round(cursor)!==last)draw(Math.round(cursor))
    if(cursor>=frames.length-1)pause(true)
    else raf=requestAnimationFrame(advance)
  }
  function pause(stop:boolean){
    cancelAnimationFrame(raf);playing=!stop
    if(playing){
      if(cursor>=frames.length-1)cursor=0
      time=performance.now();raf=requestAnimationFrame(advance)
    }
    el('play').setAttribute('aria-label',playing?'暂停':'播放')
    document.querySelector('#symbol')!.setAttribute('d',playing?'M6 4h4v16H6zm8 0h4v16h-4z':'M7 4v16l13-8z')
  }
  function load(compare=false){
    const keep=compare&&!playing&&cursor>0&&cursor<frames.length-1
    pause(true)
    assembly=assemble(grade.valueAsNumber/100,storey.valueAsNumber)
    if(removed)assembly.pack.entities=assembly.pack.entities.filter(e=>e.id!=='guard.end')
    const def=preview(assembly),audit=inspect(assembly,def)
    frames.length=0
    const trip=play(assembly,route,def,(w,support)=>{
      const a=w.actor,v=w.state.vehicles.bike
      frames.push({p:[...a.p],yaw:a.facing?.yaw??a.yaw,pitch:a.riding?v.pitch:0,
        speed:a.riding?v.speed:Math.hypot(a.v[0],a.v[2]),ground:a.grounded,vertical:a.v[1],
        stride:a.stride,front:v.frontTravel,rear:v.wheelTravel,support})
    })
    if(hall){dispose(hall);dispose(bike.g);world.dispose()}
    world=new World(def);foot=new Footing(world)
    const testVehicle=world.defs.get('bike')!
    hall=section(assembly);bike=vehicle(testVehicle.ride!);scene.add(hall,bike.g)
    bike.g.position.fromArray(testVehicle.p).sub(new T.Vector3(...testVehicle.ride!.offset))
    const bounds=new T.Box3().setFromObject(hall)
    bounds.getCenter(origin);bounds.getSize(size);back=-bounds.min.z
    const error=audit.issues[0]
    const target=route==='edge'||route==='walk'?assembly.well.top:assembly.well.bottom
    const failed=trip.recovered||!!trip.air||Math.abs(trip.end[1]-target)>.02||
      (route==='edge'?!trip.stopped.includes('guard.end'):!!trip.stopped.length)
    const report=el('report')
    report.classList.toggle('bad',!!error||failed)
    report.textContent=error?error.id==='guard.end'?'缺端墙 · 最大坠落 '+(trip.start[1]-trip.min).toFixed(2)+' m':'检查失败 · '+error.id:
      failed?'轨迹检查失败':route==='edge'?'端墙已拦挡':audit.checks+' 处检查通过'
    for(const button of routes)button.setAttribute('aria-pressed',String(button.dataset.route===route))
    el('wall').hidden=route!=='edge'
    el('wall').setAttribute('aria-pressed',String(removed))
    el('wall').textContent=removed?'恢复端墙':'移除端墙'
    seek.max=String(frames.length-1)
    cursor=keep?cursor:0;last=-1
    resize()
    pause(reduce||keep)
  }
  function resize(){
    if(!width()||!height())return
    renderer.setSize(width(),height(),false)
    el('zoom').querySelector('span')!.textContent=follow?'全景':'跟随'
    draw(Math.round(cursor))
  }
  const digits=(n:number)=>Math.max(0,(n.toFixed(6).replace(/0+$/,'').split('.')[1]??'').length)
  grade.step=String(10**-digits(GRADE*100));storey.step=String(10**-Math.max(2,digits(STOREY)))
  grade.value=String(GRADE*100);storey.value=String(STOREY)
  range();load()
  el('loading').hidden=true
  new ResizeObserver(resize).observe(canvas)
  for(const button of routes)button.onclick=()=>{
    route=button.dataset.route as Route
    follow=short()||matchMedia('(max-width:650px)').matches
    removed=false;load()
  }
  el('wall').onclick=()=>{removed=!removed;load(true)}
  for(const input of [storey,grade]){input.oninput=range;input.onchange=()=>load()}
  el('play').onclick=()=>pause(playing)
  seek.oninput=()=>{pause(true);cursor=seek.valueAsNumber;draw(cursor)}
  el('zoom').onclick=()=>{follow=!follow;resize()}
  document.addEventListener('keydown',e=>{
    if(e.target===document.body&&e.code==='Space'){e.preventDefault();pause(playing)}
  })
}
begin().catch(error=>{el('loading').textContent='剖面加载失败 · '+error.message;console.error(error)})
