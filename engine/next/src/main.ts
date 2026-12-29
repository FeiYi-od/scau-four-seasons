// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {SurfaceData} from '../../src/content/surface'
import type {Box} from './ground'
import type {World} from '../../src/kernel/world'
import {campusContacts} from './campusContacts'
import {Parking} from './parking'
import {vehicleView} from './fleet/view'
import {helmetBike} from './fleet/helmet'
import {attachments} from './fleet/rider'
import type {Mount} from './fleet/schema'
import {spec} from './carview'
import {Controls} from './controls'
import {Foley} from './foley'
import {motionBytes,onSite} from './web'
import {contactFrame} from './scramble'
import {peerContacts} from './partner'
import {Ground,bytes,type Trim,clamp,off,delta} from './ground'
import {site} from './court'
import {campusSkin,makeControls,type CampusBody} from './body'
import {initJoints} from './jolt'
import {dimensions} from './locomotion'
import {createLens} from './lens'
import {Game,blank,type Person} from './sim'
import {supports,smooth} from './boarding'
import {performer,fetchMotions} from './performance'
import {seatHipY} from './pose'
import {reportFootfall} from './footfalls'
import type {AvatarFrame} from '../../src/view/avatar'
import {campusMotion} from './campusMotion'
import {MotionPresentation} from './presentation'

type Host={w:World,view:import('../../src/view/scene').View,student:CampusBody,scene:T.Scene,renderer:T.WebGLRenderer,data:SurfaceData,boxes:Box[]}
export async function createMovement(host:Host){
const start=performance.now()
const audio=new Foley(),input=new Controls(audio)
const json=(path:string)=>onSite
 ?motionBytes(path).then(b=>JSON.parse(new TextDecoder().decode(b)))
 :fetch(path).then(r=>r.json())
const {scene,renderer}=host,canvas=renderer.domElement
const camera=new T.PerspectiveCamera(52,1,.045,330)
let clips:Awaited<ReturnType<typeof fetchMotions>>
function rig(){
 const anchor=new T.Group(),figure=makeControls()
 const driver=performer(figure,clips)
 const skin=campusSkin(figure,host.student,0)
 anchor.add(skin.human.root)
 const pose:typeof driver=f=>{driver(f);skin.apply(f)}
 const ankles=['leftFoot','rightFoot'].map(n=>figure.getObjectByName(n)!)
 anchor.add(figure);scene.add(anchor)
 return {anchor,pose,ankles,skin,dimensions:dimensions(figure)}
}
function ao(size:number,depth:number,opacity:number){
 const surface=document.createElement('canvas');surface.width=surface.height=128
 const ctx=surface.getContext('2d')!,a=ctx.createRadialGradient(64,64,4,64,64,63)
 a.addColorStop(0,'#000');a.addColorStop(.51,'#0008');a.addColorStop(1,'#0000')
 ctx.fillStyle=a;ctx.fillRect(0,0,128,128)
 const m=new T.Mesh(new T.PlaneGeometry(size,depth).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(surface),transparent:true,depthWrite:false,color:0x182147,opacity}))
 scene.add(m);return m
}
const cameraView=createLens(camera,input,!!host.view.landscape)
async function run(){
 const motions=fetchMotions()
 const catalog:Mount[]=await json('fleet/index.json')
 const query=new URLSearchParams(location.search)
 const mount=catalog.find(m=>m.id!=='hn001'&&m.id===query.get('vehicle'))
 const wheels=vehicleView(mount)
 const trim=bytes('clearance.json.gz').then(b=>JSON.parse(new TextDecoder().decode(b)) as Trim)
 const [deck,extra]=await Promise.all([json('apron.json'),trim,initJoints()])
 for(const [name,hash] of Object.entries(extra.sources??{})){
   if(host.w.def.models[name]?.sha256!==hash)throw Error('Mismatched contact source '+name)
 }
 for(const [id,faces] of Object.entries(extra.structures??{}))host.w.physics.installWalkSurface('prop.'+id,faces)
 host.w.physics.installWalkSurface('east.apron',deck)
 for(const [id,faces] of Object.entries<number[][]>(extra.crowns??{}))host.w.physics.installWalkSurface('crown.'+id,faces)
 const ground=new Ground(host.data,host.boxes,deck,false,extra,host.w.physics.water.floor)
 const contacts=campusContacts(host.w,ground)
 const fresh=()=>{
   const game=new Game(ground,(k,x,z,v)=>audio.play(k,x,z,v),mount,false)
   game.onFootfall=(a,i)=>reportFootfall(host.w,a,i)
   return game
 }
 let s=fresh()
 input.yaw=s.p.yaw
 const home=await wheels
 let car=home
 clips=await motions
 scene.add(car.root)
 const actors=[rig()]
 const motion=campusMotion(actors[0].anchor,actors[0].skin,ground)
 const campusFeet=[actors[0].skin.human.rig.footL,actors[0].skin.human.rig.footR]
 await actors[0].skin.human.ready
 const shadows=actors.map(()=>ao(.98,.85,.215))
 const prints=actors.map(()=>[ao(.238,.407,.75),ao(.238,.407,.75)])
 const anklePoint=new T.Vector3(),footFacing=new T.Vector3()
 const carShadow=ao(3.34,6.85,.64)
 const resizeShadow=()=>{
   const m=s.mount
   carShadow.scale.set(m?m.width*.51:1,1,m?m.length*.209:1)
 }
 resizeShadow()
 function initParking(){
   return new Parking(host.w,ground,catalog,s,home,model=>{
     car=model;scene.add(car.root);resizeShadow()
   },root=>host.view.warmPrograms(root,false))
 }
 const presentation=new MotionPresentation()
 let parking=initParking()
 const restart=()=>{
   contacts(true);s.deck.clear(ground);parking.reset();car=home;s=fresh();parking=initParking();resizeShadow()
   input.clear();input.lastLook=-10
 }
 const high=new T.SpotLight(0xfff8d6,0,28,.55,.48,1.6)
 scene.add(high,high.target)
 let frames=0,paused=false,ready=0
 const updateActor=(s:Game,a:Person,dt:number,activity?:AvatarFrame)=>{
    const rear=s.rear,driving=s.onBoard
    const view=actors[a.id],shadow=shadows[a.id]
    const {anchor,pose}=view
    a.dimensions=view.dimensions
    const marks=prints[a.id]
    for(const m of marks)m.visible=false
    anchor.visible=true
    const seated=!!a.seat||driving
    const y=seated?a.y:ground.floor(a.x,a.z,a.y+.21,6)
    shadow.visible=!seated&&!activity?.water?.swimming&&isFinite(y)
    if(shadow.visible){
      shadow.position.set(a.x,y+.008,a.z)
      shadow.material.opacity=.23*clamp(1-(a.y-y)*.88)
    }
    view.skin.customize(input.first&&host.view.phoneLens?.side!=='selfie',input.kit,input.tail,input.face,host.w.state,host.w.wornAppearance)
    anchor.position.set(a.x,a.y,a.z)
    const t=s.trip?.progress??1
    const carDoor=driving&&(!s.mount||s.mount.kind==='car')
    const walking=!seated||carDoor&&t<=.30
    const bank=driving&&helmetBike(s.mount)?a.sit:driving?s.mount?smooth((t-.48)/.33):a.sit:0
    anchor.rotation.set(s.car.pitch*bank,a.yaw,s.car.roll*bank,'YXZ')
    if(driving&&s.mount&&s.riderYaw&&!a.id&&t===1)anchor.rotation.set(s.car.pitch,s.car.yaw,s.car.roll,'YXZ'),anchor.rotateY(s.riderYaw)
    const feet:[number,number]=[0,0]
    if(a.grounded&&walking){
      for(const i of [0,1]){
        const q=off(a,a.yaw,i?-.096:.096,.06)
        feet[i]=clamp(ground.floor(q.x,q.z,a.y+.22,1)-a.y,-.15,.17)
      }
    }
    const leg=driving&&helmetBike(s.mount)?{}:driving&&s.mount?attachments(a,s.car,s.seatIndex,t,s.trip?.end??a,s.ride,s.trip?.keepOpen):
      s.trip?supports(a,s.car,s.side,s.trip.progress,s.trip.end,rear,s.ride,s.trip.keepOpen):s.shutting?.pose()??{}
    const campus=motion.draw(s,dt,()=>pose({hold:contactFrame(a),time:s.time,dt,shape:a.id,grounded:a.grounded,prepare:a.prepare,runout:a.runout,jumpFoot:a.jumpFoot,
     transfer:driving?t:undefined,carDoor,bars:driving&&!!s.mount&&['bike','board','trike','cart'].includes(s.mount.kind),openMount:driving&&!!s.mount&&s.mount.kind!=='car',speed:walking?a.speed:0,travel:a.travel,turn:a.turn,
     crouch:a.crouch,falling:a.falling,touch:a.touch,departure:a.departure,landing:a.landing,air:a.air,vy:a.vy,vault:a.vault,sit:a.sit,driving,passenger:rear,rear,side:s.side,steer:s.car.steer,
     kick:a.kick,carry:a.carry,wave:a.wave,look:a.look,feet,wheel:[spec.wheel[0]-spec.seat[0],seatHipY+spec.wheel[1]-spec.seat[1],spec.wheel[2]-spec.seat[2]],
     gait:!walking||a.kick||a.climb||!a.grounded?undefined:a.stride,
     sole:!walking||a.kick||a.climb||!a.grounded?undefined:(i,x,z)=>a.stride.solve(a,ground,i,x,z,anchor.scale.x),tail:input.tail,...leg}),host.view,activity,input)
    if(shadow.visible&&campus){shadow.position.x=anchor.position.x;shadow.position.z=anchor.position.z}
    if(!seated&&a.grounded&&!activity?.water?.swimming){
      for(let i=0;i<2;i++){
        const j=campus?campusFeet[i]:view.ankles[i],m=marks[i]
        j.updateWorldMatrix(true,false)
        anklePoint.set(0,campus?-.104:-.092,campus?-.057:.057).applyMatrix4(j.matrixWorld)
        footFacing.set(0,0,campus?-1:1).transformDirection(j.matrixWorld)
        const y=ground.floor(anklePoint.x,anklePoint.z,a.y+.22,.6)
        if(!isFinite(y)||anklePoint.y-y>.16)continue
        m.visible=true;m.position.set(anklePoint.x,y+.006,anklePoint.z)
        m.rotation.y=Math.atan2(footFacing.x,footFacing.z)
        m.material.opacity=.69*clamp(1-(anklePoint.y-y)/.16)
      }
    }
 }
 const draw=(dt:number,phase?:number)=>{
   input.ui(s,dt)
   drawScene(phase===undefined?s:presentation.at(s,phase),dt,s)
 }
 const drawScene=(s:Game,dt:number,owner:Game,activity?:AvatarFrame)=>{
   const c=s.car
   car.root.position.set(c.x,c.y,c.z);car.root.rotation.set(c.pitch,c.yaw,c.roll,'YXZ')
   car.draw(s,input.first&&s.ride)
   const brush=host.view.landscape?.brushContact
   if(brush){
     const {length,width}=c.dims,r=Math.hypot(length,width)*.5+1
     if(ground.brush?.nearby(c.x,c.z,r+1)){
       brush.brushBody.value.set(c.x,c.y,c.z,width*.5)
       brush.brushHeading.value.set(Math.sin(c.yaw),Math.cos(c.yaw),length*.5,r*r)
     }else brush.brushBody.value.w=0
   }
   const beam=c.at(0,Math.min(.86,c.dims.height*.42),c.dims.length/2+.08),to=c.at(0,0,13)
   high.position.set(beam.x,beam.y,beam.z);high.target.position.set(to.x,to.y,to.z);high.intensity=c.lights?110:0
   carShadow.position.set(c.x,c.y+.024,c.z);carShadow.rotation.set(c.pitch*.4,c.yaw,c.roll*.4,'YXZ')
   updateActor(s,s.p,dt,activity)
   camera.aspect=canvas.width/canvas.height
   if(!activity||host.view.movementLens)cameraView(s,dt,activity?host.w.actor.water:undefined,owner,host.view.reducedMotion?0:activity?.guard)
   audio.update({...s.p,transferring:!!s.trip,index:s.seatIndex,yaw:input.yaw,car:c,inside:s.ride&&(!s.mount||s.mount.kind==='car'||s.mount.kind==='bus'),indoor:s.p.z<546&&s.p.z>493||Math.abs(s.p.x-site.depot[0])<5})
 }
 const stats=()=>({ready,frames,errors:[],calls:renderer.info.render.calls,tri:renderer.info.render.triangles,render:renderer.getContext().getParameter(7937)})
 const snapshot=()=>({time:s.time,p:s.p.point(),yaw:s.p.yaw,car:s.car,ride:s.ride,rear:s.rear,seat:s.seatIndex,pilot:s.chauffeur.driver?.id,pilotPhase:s.chauffeur.phase,trip:s.trip?.progress,ball:s.ball,events:s.events,guest:s.guest.guest?.id,guestState:s.guest.phase,hint:s.hint(),first:input.first,npc:s.others.map(a=>[a.x,a.z,a.intent.reason])})
 const step=()=>{
   if(paused)return
   contacts()
   const i=input.input(s)
   parking.input(s,i)
   presentation.remember(s)
   s.step(i)
   parking.sync()
 }
 const neutral=blank()
 function coast(){
   if(paused)return
   contacts()
   presentation.reset()
   parking.handover(s)
   parking.input(s,neutral)
   s.step(neutral,true)
   parking.sync()
 }
 let campus:Game|undefined
 function campusFrame(f:AvatarFrame,origin:[number,number,number]){
   input.sync()
   // The display snapshot may be one simulation tick behind the capsule.
   // Match the held mesh in that snapshot, including body yaw. Never write
   // interpolation back into the simulation or a collision query.
   if(!campus||Object.getPrototypeOf(campus)!==s||Object.getPrototypeOf(campus.p)!==s.p){
     campus=Object.create(s) as Game
     campus.p=Object.create(s.p) as Person
   }
   const a=campus.p
   a.x=origin[0];a.y=origin[1];a.z=origin[2]
   a.yaw=delta((f.yaw??s.p.yaw+Math.PI)+Math.PI)
   input.distance=host.view.zoom
   drawScene(campus,f.dt,s,f)
   frames++
 }
 draw(1/60)
 ready=performance.now()-start
 ;(window as any).wushanNext={stats,snapshot}
 if(!onSite&&new URLSearchParams(location.search).has('qa'))Object.assign((window as any).wushanNext,{
    game:()=>s,input,scene,camera,renderer,draw,
    // Read the displayed actor, not the hidden wardrobe or its controls.
    activity:()=>{
      const a=host.w.actor,h=a.held,v=host.view,b=h?v.bindings.get(h):undefined
      return {water:a.water,holding:h,device:a.device?.kind,hand:a.device?.side,aimed:a.device?.lift,
        secondary:a.device?.offhand?.id,reload:a.device?.feed?.id,
        dribble:a.dribble?.mode,stroke:a.racket?.stroke?.shot,
        grip:b?.mesh.position.toArray(),axes:b?.mesh.quaternion.toArray(),
        eye:v.camera.position.toArray(),close:v.eyeView,fov:v.camera.fov,reading:motion.avatar.rig.phone.visible,
        revision:motion.avatar.display.revision,swim:motion.avatar.swimming,dive:motion.avatar.diving,
        active:!!v.movementPose}
    },
    stop:(v:boolean)=>{paused=v},actors,advance:(n:number)=>{for(let j=0;j<n;j++)s.step(input.input(s));draw(n/60)}
 })
 // Gameplay can temporarily borrow the original room camera and actor.
 // Suppress the fitted body and its contact shadows as one unit. Never
 // remove an unrelated parked car, its lights or its collision surface.
 function actorVisible(show:boolean){
   actors[0].anchor.visible=show
   if(!show){
     shadows[0].visible=false
     for(const print of prints[0])print.visible=false
   }
 }
 // The ordinary world has validated a moving dismount on both sides
 // and now owns the rider and bike. Do not start a second exit animation.
 function spillRide(id:string){
   if(s.vehicleId!==id||s.rear||s.trip||!s.ride)return
   s.ride=false;s.p.sit=0;s.car.weave=undefined
   s.p.stride.reset()
   parking.giveBack(id)
   presentation.reset()
 }
 function vehicleVisible(show:boolean){
   car.root.visible=carShadow.visible=high.visible=show
   home.root.visible=show
 }
 function yieldVehicle(id:string){
   if(s.vehicleId===id&&s.onBoard){
     if(s.trip?s.trip.enter:s.ride)s.interact()
     return false
   }
   parking.giveBack(id)
   return true
 }
 const vehicleMesh=(id:string)=>s.vehicleId===id?car.root:undefined
 return {game:()=>s,resumeRide:()=>parking.resumeRide(),coast,campusFrame,actorVisible,vehicleVisible,spillRide,yieldVehicle,vehicleMesh,peers:peerContacts(clips),portrait:actors[0].skin.base,avatar:motion.avatar,camera,input,step,frame:(dt:number,phase?:number)=>{draw(dt,paused?undefined:phase);frames++},restart,settle:()=>presentation.reset()}
}
return run()
}
