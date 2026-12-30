// SPDX-License-Identifier: MIT
import {workshop} from './workshop.mjs'
import {gate} from './gate.mjs'
import {courtyard, parkingHeight} from './courtyard.mjs'
import {entrance} from './entrance.mjs'
import {trail} from './trail.mjs'
import {alley} from './alley.mjs'

import {loadBlueWhale} from './blueWhale.mjs'
import {boardMaterial,planWidth} from './campusPlan.mjs'

// Keep rental templates and yellow bays untouched. The two levels of the
// blue row use identical placement, sharing the release's vertex buffers.
function parking(T,GLTFLoader,models,ground,block,scene,files,read){
  const spots={blue:[],yellow:[]}
  for(let i=0;i<16;i++){
    if(i===4||i===10||i===14)continue
    const x=-538.6+Math.cos(i*4.4)*.077,z=331.2+i*.92
    const y=parkingHeight(ground,x,z)
    const yaw=-Math.PI/2+Math.cos(i*1.7)*.059
    spots[i%3===1?'yellow':'blue'].push(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z))
    block(x,y+.49,z,.57,.98,1.43,yaw)
  }
  const line=new T.LOD()
  line.position.set(-538.6,0,338.1)
  line.name='小五山 · 路边停车区'
  const near=new T.Group(),medium=new T.Group()
  for(const group of [near,medium])group.position.copy(line.position).negate()
  line.addLevel(near,0);line.addLevel(medium,24,.08);line.addLevel(new T.Group(),108)
  const place=(model,which)=>{
    const row=new T.Group()
    model.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model)
    const center=bounds.getCenter(new T.Vector3())
    const origin=new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z)
    const poses=spots[which].map(p=>p.clone().multiply(origin))
    model.traverseVisible(o=>{
      if(!o.isMesh)return
      const set=new T.InstancedMesh(o.geometry,o.material,poses.length)
      poses.forEach((p,i)=>{
        set.setMatrixAt(i,p.clone().multiply(o.matrixWorld))
        if(o.morphTargetInfluences?.length)set.setMorphAt(i,o)
      })
      set.receiveShadow=true
      set.castShadow=which==='yellow'||o.castShadow
      row.add(set)
    })
    return row
  }
  if(models.yellow)for(const group of [near,medium])group.add(place(models.yellow.clone(),'yellow'))
  const ready=loadBlueWhale(T,GLTFLoader,files,read).then(whale=>{
    const model=whale??models.blue?.clone()
    if(model){
      near.add(place(model,'blue'))
      medium.add(place(model.userData.distant??model,'blue'))
    }
    return {whales:whale?spots.blue.length:0,yellow:models.yellow?spots.yellow.length:0,
      highTriangles:whale?.children.reduce((n,m)=>n+m.geometry.index.count/3,0)??0,
      mediumTriangles:whale?.userData.distant?.children.reduce((n,m)=>n+m.geometry.index.count/3,0)??0}
  })

  for(let i=0;i<6;i++){
    const x=-537.38+(i+.5)*.58,z=347.85
    block(x,parkingHeight(ground,x,z)-.15,z-.275,.58,.3,1.89)
  }
  scene.add(line)
  return ready
}

// Use the host's input edge, after menus and conversations. Never swallow a
// dismount, held item, nearby interaction or the fitted motor's boarding key.
export function freeToUse(w,primaryBusy){
  const a=w.actor,s=w.state
  if(a.riding||a.seated||a.transition||a.righting||a.loading||a.held||a.device||a.racket||
    a.tether||a.flight||a.water?.swimming||a.stumble||s.ragdoll||s.social?.reply||s.badminton||
    s.football||s.training||w.movement?.handsBusy?.()||w.passengerSeat||w.guestFleet?.seat)return false
  return !(primaryBusy()||w.floorTransfer||w.courtPartner||w.parcelPrompt()||w.focus()||
    w.panelFocus()||w.seatChoice()||w.society.errands.target()||w.society.errands.greeting()||
    w.society.touch()||w.hailable()||w.rhythm.focus(w)||w.binRide?.target())
}

export function installSouthwest({T,R,GLTFLoader,merge,w,view,models,capture,active,files,read,contacts,primaryBusy}){
  const map=w.physics.stream?.data
  if(w.def.id!=='campus'||!map)return
  const ground=(x,z)=>map.height(x,z)
  const isDark=()=>w.state.hour>=18.15||w.state.hour<6
  let number=0,door,decor,dark,ready,vehicles,board,camera,owner
  const width=planWidth(view,new URLSearchParams(location.search).get('quality')==='clear')
  const group=new T.Group()
  group.name='西南门至小五山宿舍'
  const block=(x,y,z,a,b,c,angle=0)=>{
    if(![x,y,z,a,b,c,angle].every(Number.isFinite)||Math.min(a,b,c)<=0)
      throw Error('Invalid southwest placement '+[x,y,z,a,b,c,angle])
    const shape=R.ColliderDesc.cuboid(a*.5,b*.5,c*.5).setTranslation(x,y,z)
      .setRotation({x:0,y:Math.sin(angle*.5),z:0,w:Math.cos(angle*.5)}).setFriction(.76)
    const id='southwest.walk.'+(++number)
    const skins=[w.physics.attachSkin(id,shape).collider]
    if(contacts)skins.push(contacts.add(id,shape))
    return skins
  }

  function decorate(){
    dark=isDark()
    // Lighting changes do not remount physics or reset the gate.
    const ctx=workshop(T,merge,ground,decor?()=>{}:block,dark)
    ctx.board=board.material
    courtyard(ctx);trail(ctx);entrance(ctx);alley(ctx)
    if(decor){
      const mats=new Set()
      group.remove(decor)
      for(const mesh of decor.children){mesh.geometry.dispose();mats.add(mesh.material)}
      for(const m of mats)if(m!==board.material){m.map?.dispose();m.dispose()}
    }
    decor=ctx.finish()
    group.add(decor)
  }
  function mount(){
    board=boardMaterial(T,width,files,read)
    decorate()
    ready=Promise.all([parking(T,GLTFLoader,models,ground,block,group,files,read),board.ready]).then(([v])=>{vehicles=v})
    owner=w.actor
    door=gate(()=>workshop(T,merge,ground,block,dark),block,ground,group,owner)
    contacts?.publish()
    view.scene.add(group)
  }
  const button=document.createElement('button')
  button.type='button';button.hidden=true
  button.style.cssText='position:fixed;z-index:35;left:50%;bottom:19%;transform:translateX(-50%);padding:10px 18px;color:#fff9e9;background:#154c44f2;border:1px solid #ffffff65;border-radius:12px;box-shadow:0 3px 14px #14291e30;font:bold 15px "Microsoft YaHei",sans-serif;white-space:nowrap;cursor:pointer'
  document.body.append(button)
  const canUse=()=>door?.near(w.actor.p)&&active()&&freeToUse(w,primaryBusy)
  function use(){
    if(!canUse())return false
    door.toggle()
    return true
  }
  button.addEventListener('pointerdown',e=>e.stopPropagation())
  button.addEventListener('click',use)
  const local=([x,,z])=>x> -850&&x< -389&&z>180&&z<640
  function refresh(){
    const near=local(w.actor.p)||!!camera&&local(camera)
    if(!door&&near)mount()
    // A load replaces the actor object. Ordinary walking must never
    // auto-open the gate or change the outcome of a closing sweep.
    if(door&&owner!==w.actor){
      owner=w.actor
      if(door.restored(owner))contacts?.publish()
    }
    group.visible=near
    if(door&&group.visible&&dark!==isDark())decorate()
    button.hidden=capture||!canUse()
    if(button.hidden)return
    const {waiting,goal}=door.state()
    const caption=waiting?'门扇前有人，请让开':(view.compact?'':'E　')+(goal?'关闭宿舍铁门':'打开宿舍铁门')
    if(button.textContent!==caption)button.textContent=caption
  }
  refresh()
  return {
    use,
    frameFrom(eye){camera=eye;refresh()},
    step(dt){
      refresh()
      if(door?.step(dt,w.actor.p,w.actor.riding||w.movement?.ridingLocal?.()))contacts?.publish()
    },
    inspect:()=>({gate:door?.state(),vehicles,colliders:number,dark,high:width===8192,width}),
    ready:()=>ready
  }
}
