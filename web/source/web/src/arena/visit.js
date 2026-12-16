// SPDX-License-Identifier: MIT
import * as T from 'three'
import {roomParts,parts,xyz} from './interior.js'
import {WalkMap,distance} from './walk.mjs'
import {campusShell} from './exterior.js'
import {disposeScene,makeSun} from '@engine'

const intro=Math.PI
const floorEye=1.65

// The gym client only stages exercises at the pose the campus walker handed
// over. Walking itself stays with the campus page, so the visitor's position
// and heading are fixed unless a sport is staged at another court.
export class Visit{
  constructor(model,engine){
    Object.assign(this,{model,engine})
    this.choice={main:'basketball',gym:'cycle',class:'billiards'}
    this.map=new WalkMap(model,this.choice)
    this.room='lobby'
    this.time=0
    this.fov=72
    this.world=null
    this.position=[...model.route.entry]
    this.yaw=intro
    this.pitch=-.035
  }
  get r(){return this.model.rooms[this.room]}
  get layout(){return this.choice[this.room]||this.r?.sports[0]||''}
  get game(){
    if(this.room==='main')return this.layout==='basketball'?'basketball':'volleyball'
    if(this.room==='gym')return this.position[1]>-524.65?'climb':'cycle'
    return this.choice[this.room]||this.r?.sports[0]
  }
  get atDesk(){return this.room==='lobby'&&distance(this.position,this.model.route.activity)<3.05}
  buildWorld(){
    const w=this.world=new T.Scene()
    this.groups={}
    this.binding={}
    const {hemi,sun}=makeSun(w,{size:64,dir:[-6,34,11],intensity:1.88,color:'#fff0db',shadowMap:this.engine.q.shadow})
    sun.shadow.autoUpdate=false
    sun.shadow.needsUpdate=true
    sun.position.set(145,36,533)
    sun.target.position.set(150,0,522)
    w.add(sun.target)
    hemi.intensity=1.43
    hemi.groundColor.set(0xc4bfb6)
    this.sun=sun
    this.fill=new T.DirectionalLight('#d2ecff',.55)
    this.fill.position.set(4,9,-11)
    w.add(this.fill)
    w.userData.envIntensity=.4
    w.background=new T.Color(0xc9d9d6)
    this.skyBackground=w.background
    this.decks=[]
    for(const [name,rows] of Object.entries(this.model.route.geometry)){
      const mesh=parts(this.model,'walk',rows)
      mesh.name=name
      const bb=new T.Box3().setFromObject(mesh)
      w.add(mesh)
      this.decks.push({mesh,bb})
    }
  }
  mount(key){
    const r=this.model.rooms[key]
    const layout=this.choice[key]||r.sports[0]
    if(this.groups[key]&&this.binding[key]===layout)return this.groups[key]
    if(this.groups[key]){
      this.world.remove(this.groups[key])
      disposeScene(this.groups[key])
    }
    const group=roomParts(this.model,key,layout)
    group.position.copy(xyz(r.world))
    group.rotation.y=r.origin[3]*Math.PI/180
    group.traverse(o=>{if(o.name==='b-water')group.userData.water=o.material.userData.clock})
    this.world.add(group)
    this.binding[key]=layout
    this.groups[key]=group
    this.sun.shadow.needsUpdate=true
    return group
  }
  context(eye){
    const [x,y,z]=this.position
    const showSite=(this.area.outdoor||this.room==='skate'||this.area.name==='泳馆楼梯'||
      this.area.name==='西侧连廊'&&y>-510)&&z>-2.1
    if(showSite&&!this.site){
      const root=this.site=new T.Group()
      this.world.add(root)
      // The shell is only used outside. The original R74 facade is opaque.
      const sun=this.sun
      const old=sun.position.clone(),intensity=sun.intensity
      campusShell(root,[0,0,0],this.model.edition==='web',sun)
      sun.position.copy(old)
      sun.intensity=intensity
    }
    if(this.site)this.site.visible=!!showSite
    if(this.openAir!==!!showSite){
      this.openAir=!!showSite
      this.world.fog=showSite?new T.FogExp2(0xd8e7ee,.0031):null
      this.sun.shadow.needsUpdate=true
    }
    if(this.site&&showSite){
      const sky=this.site.children.find(o=>o.userData.isSky)
      if(sky)sky.position.copy(eye)
    }
    this.world.userData.venue=this.room||this.area.name
    this.world.environmentIntensity=this.room==='main'?.29:.41
    for(const [key,room] of Object.entries(this.model.rooms)){
      const [a,b,h]=room.world
      const d=Math.hypot(x-a,y-b)
      const seen=this.room===key||(
        key==='main'?x>112&&x<195&&y< -513&&z<5:
        key==='lobby'?x>105&&x<196&&y< -502&&z<5:
        key==='skate'?showSite:
        Math.abs(z-h)<3.05&&d<(key==='pool'||key==='hoops'||key==='bird'?53:key==='net'||key==='upper'?47:31))
      if(seen){
        const group=this.mount(key)
        if(group.userData.water)group.userData.water.value=this.time
        group.visible=true
      }else if(this.groups[key])this.groups[key].visible=false
    }
    for(const {mesh,bb} of this.decks)mesh.visible=bb.distanceToPoint(eye)<66
  }
  setGame(room,id){
    if(!room||!this.model.rooms[room]?.sports.includes(id)&&!(room==='main'&&id==='teaching'))return false
    const old=this.choice[room]
    if(old===id)return true
    this.choice[room]=id
    if(!this.map.at(...this.position)){
      if(old)this.choice[room]=old
      else delete this.choice[room]
      return false
    }
    if(this.world)this.mount(room)
    return true
  }
  enter(){
    if(!this.world)this.buildWorld()
    this.engine.setSplit?.(1)
    this.engine.setScene(this.world)
    this.engine.timeScale=1
    this.engine.onFrame=dt=>this.update(dt)
    this.update(0)
  }
  leave(){
    this.engine.onFrame=null
  }
  update(dt){
    const cam=this.engine.camera
    this.time+=dt
    const hit=this.map.at(...this.position)
    this.area=hit.q
    this.room=hit.q.room||null
    const p=this.position
    let h=0
    if(this.room==='gym'&&p[1]>-521.54)h=.22
    if(this.room==='class'&&['wushu','taekwondo'].includes(this.layout)&&Math.max(Math.abs(p[0]-231.23),Math.abs(p[1]+528.41))<6)h=.07
    this.eye=xyz(p)
    this.eye.y+=floorEye+h
    this.context(this.eye)
    cam.position.copy(this.eye)
    cam.rotation.set(this.pitch,this.yaw,0,'YXZ')
    const fov=Math.min(98,this.fov+Math.max(0,(1.17-cam.aspect)*27))
    if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix()}
  }
}
