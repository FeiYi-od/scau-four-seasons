// SPDX-License-Identifier: MIT
import * as T from 'three'
import {roomParts,parts,xyz} from './interior.js'
import {WalkMap,distance} from './walk.mjs'
import {campusShell} from './exterior.js'
import {disposeScene,makeSun} from '@engine'

const clamp=T.MathUtils.clamp
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const toYaw=(a,b)=>Math.atan2(a[0]-b[0],b[1]-a[1])
const intro=Math.PI
const pace=3.8
const turnRate=5.8
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const floorEye=1.65

// Keep route indications in the world, so walls and floors occlude them.
function chevrons(){
  const pts=[[-.245,.096],[0,-.136],[.245,.096],[.245,.213],[0,-.012],[-.245,.213]]
  const g=new T.BufferGeometry()
  const index=[0,1,4,0,4,5,1,2,3,1,3,4]
  g.setAttribute('position',new T.Float32BufferAttribute(index.flatMap(i=>[pts[i][0],0,pts[i][1]]),3))
  const m=new T.MeshBasicMaterial({side:T.DoubleSide,color:0xffd44e,toneMapped:false})
  const mesh=new T.InstancedMesh(g,m,192)
  mesh.count=0
  mesh.frustumCulled=false
  return mesh
}

export class Visit{
  constructor(model,engine,input,canMove){
    Object.assign(this,{model,engine,input,canMove})
    this.choice={main:'basketball',gym:'cycle',class:'billiards'}
    this.map=new WalkMap(model,this.choice)
    this.room='lobby'
    this.mode=2
    this.stick=[0,0]
    this.time=0
    this.gait=0
    this.fov=72
    this.world=null
    this.position=[...model.route.entry]
    this.yaw=intro
    this.pitch=-.035
    this.target=null
    this.path=[]
    this.held=false
    this.drag=null
    this.layoutCache={}
    const canvas=engine.renderer.domElement
    canvas.style.touchAction='none'
    canvas.addEventListener('pointerdown',ev=>{
      if(!this.canMove())return
      this.drag=[ev.clientX,ev.clientY,ev.pointerId]
      canvas.setPointerCapture(ev.pointerId)
    })
    canvas.addEventListener('pointermove',ev=>{
      if(!this.canMove()||!this.drag||ev.pointerId!==this.drag[2])return
      const gain=.00345*this.fov/63
      this.yaw-=(ev.clientX-this.drag[0])*gain
      this.pitch=clamp(this.pitch-(ev.clientY-this.drag[1])*gain,-1.35,1.35)
      this.drag=[ev.clientX,ev.clientY,ev.pointerId]
    })
    canvas.addEventListener('lostpointercapture',()=>this.drag=null)
    canvas.addEventListener('wheel',ev=>{
      if(this.canMove())this.fov=clamp(this.fov+Math.sign(ev.deltaY)*3,38,92)
    },{passive:true})
  }
  get r(){return this.model.rooms[this.room]}
  get layout(){return this.choice[this.room]||this.r?.sports[0]||''}
  get game(){
    if(this.room==='main')return this.layout==='basketball'?'basketball':'volleyball'
    if(this.room==='gym')return this.position[1]>-524.65?'climb':'cycle'
    return this.choice[this.room]||this.r?.sports[0]
  }
  get atExit(){
    const [x,y]=this.model.route.entry
    return this.room==='lobby'&&Math.abs(this.position[0]-x)<1.76&&this.position[1]>y-1.32
  }
  get atDesk(){return this.room==='lobby'&&distance(this.position,this.model.route.activity)<3.05}
  get outdoors(){return this.room==='skate'||this.area?.outdoor}
  get goalDistance(){
    if(!this.path.length)return 0
    let n=distance(this.position,this.path[0])
    for(let i=1;i<this.path.length;i++)n+=distance(this.path[i-1],this.path[i])
    return n
  }
  get bearing(){
    return this.path.length?wrap(this.yaw-toYaw(this.position,this.path[0])):0
  }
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
    this.trail=chevrons()
    w.add(this.trail)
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
    if(this.target)this.plan()
    return true
  }
  enter(reset=false){
    if(reset){
      this.position=[...this.model.route.entry]
      this.mode=2
      this.yaw=intro
      this.pitch=-.042
      this.cancelRoute()
    }
    if(!this.world)this.buildWorld()
    this.engine.setSplit?.(1)
    this.engine.setScene(this.world)
    this.engine.timeScale=1
    this.engine.onFrame=dt=>this.update(dt)
    this.drag=null
    this.stick=[0,0]
    this.held=false
    this.update(0)
  }
  leave(){
    this.held=false
    this.drag=null
    this.engine.onFrame=null
  }
  view(i){
    if(!this.r&&i!==2)return
    if(i===2){
      if(this.mode!==2)Object.assign(this,this.savedView)
      this.mode=2
      this.fov=72
    }else{
      if(this.mode===2)this.savedView={yaw:this.yaw,pitch:this.pitch}
      this.mode=i
      const [eye,aim]=this.r.views[i]
      const worldPt=p=>xyz(p).applyAxisAngle(new T.Vector3(0,1,0),this.r.origin[3]*Math.PI/180).add(xyz(this.r.world))
      this.eye=worldPt(eye)
      const look=worldPt(aim).sub(this.eye).normalize()
      this.yaw=Math.atan2(-look.x,-look.z)
      this.pitch=Math.asin(look.y)
      this.fov=i===1?62:57
    }
    this.update(0)
  }
  reset(){
    if(this.mode!==2)return this.view(this.mode)
    this.fov=72
    this.pitch=-.055
    if(this.path.length)this.yaw=toYaw(this.position,this.path[0])
    else if(this.r)this.yaw=toYaw(this.position,this.r.world)
    else this.yaw=0
  }
  cancelRoute(){
    this.path=[]
    this.target=null
    this.held=false
    if(this.trail)this.trail.count=0
  }
  navigate(target){
    this.view(2)
    this.target=target
    this.retry=0
    this.held=false
    return this.plan()
  }
  plan(){
    const p=this.map.path(this.position,this.target.point)
    if(!p.length){
      this.cancelRoute()
      return false
    }
    this.path=p.slice(1)
    this.drawPath()
    return true
  }
  drawPath(){
    const arrow=this.trail
    if(!arrow)return
    const temp=new T.Object3D()
    let count=0,a=this.position
    for(const b of this.path){
      const yaw=toYaw(a,b)
      const n=Math.max(1,Math.ceil(distance(a,b)/1.75))
      let last=a
      for(let i=1;i<=n&&count<arrow.instanceMatrix.count;i++){
        const p=i===n?b:this.map.trace(last,[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n])?.p
        if(!p)break
        const dx=p[0]-last[0],dy=p[1]-last[1],dz=p[2]-last[2]
        const angle=Math.atan2(dz,Math.hypot(dx,dy))
        temp.position.copy(xyz(p))
        temp.position.y+=Math.abs(dz)>.052?.255:.063
        if(this.target.sport==='climb')temp.position.y+=.238
        temp.rotation.set(angle,yaw,0,'YXZ')
        temp.updateMatrix()
        arrow.setMatrixAt(count++,temp.matrix)
        last=p
      }
      a=b
    }
    arrow.count=count
    arrow.instanceMatrix.needsUpdate=true
  }
  update(dt){
    const cam=this.engine.camera
    this.time+=dt
    const key=(...codes)=>Number(codes.some(k=>this.input.keys.has(k)))
    const before=this.position
    const can=dt>0&&this.canMove()
    if(can){
      const f=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')-this.stick[1]
      const s=key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+this.stick[0]
      const turn=key('KeyQ')-key('KeyR')
      const guided=this.path.length&&(this.held||key('Space'))&&!(s||f||turn||this.drag)
      // Walking out through the north door hands the page back to the campus.
      if(this.atExit&&this.mode===2&&f>0&&Math.cos(this.yaw)>.22){
        this.exitPush=(this.exitPush||0)+dt
        if(this.exitPush>.2){this.exitPush=0;this.onExit?.();return}
      }else this.exitPush=0
      if(this.mode!==2&&(f||s||guided)){
        this.view(2)
        this.onWalk?.()
      }
      this.yaw+=dt*1.81*turn
      if(this.mode===2){
        const run=key('ShiftLeft','ShiftRight')
        const rate=(run?7.12:guided?5.76:pace)
        if(guided){
          const next=this.path[0]
          const a=wrap(toYaw(this.position,next)-this.yaw)
          this.yaw+=clamp(a,-turnRate*dt,turnRate*dt)
          const slope=Math.atan2(next[2]-before[2],Math.hypot(next[1]-before[1],next[0]-before[0]))
          this.pitch+=clamp(-.13+slope*.57-this.pitch,-dt*2.4,dt*2.4)
          if(Math.abs(a)<.55){
            const k=Math.min(1,rate*dt/Math.max(.001,distance(before,next)))
            const step=this.map.step(before,(next[0]-before[0])*k,(next[1]-before[1])*k,false)
            if(step)this.position=step.p
            if(distance(this.position,next)<.028){
              this.position=next
              this.path.shift()
              this.drawPath()
            }else if(distance(before,this.position)<.00001)this.plan()
          }
        }else if(f||s){
          const v=dt*rate/Math.max(1,Math.hypot(f,s))
          const dx=v*(s*Math.cos(this.yaw)-f*Math.sin(this.yaw))
          const dy=v*(f*Math.cos(this.yaw)+s*Math.sin(this.yaw))
          const step=this.map.step(before,dx,dy)
          if(step)this.position=step.p
        }
        if(this.target&&this.path.length){
          if(distance(this.position,this.target.point)<.68&&this.map.canSee(this.position,this.target.point))this.path=[]
          else if(!guided){
            while(this.path.length>1&&this.map.canSee(this.position,this.path[1]))this.path.shift()
            if(!this.map.canSee(this.position,this.path[0])&&this.time>this.retry){
              this.retry=this.time+.24
              this.plan()
            }
          }
          if(this.target&&this.time>(this.redraw||0)){
            this.redraw=this.time+.24
            this.drawPath()
          }
        }
      }
    }
    const hit=this.map.at(...this.position)
    const old=this.room,oldArea=this.area
    this.area=hit.q
    this.room=hit.q.room||null
    this.gait+=distance(before,this.position)*2.45
    if(this.mode===2){
      const p=this.position
      let h=0
      if(this.room==='gym'&&p[1]>-521.54)h=.22
      if(this.room==='class'&&['wushu','taekwondo'].includes(this.layout)&&Math.max(Math.abs(p[0]-231.23),Math.abs(p[1]+528.41))<6)h=.07
      this.eye=xyz(p)
      const bob=reduced?0:.016*Math.sin(this.gait)
      this.eye.y+=floorEye+h+bob
    }
    this.context(this.eye)
    cam.position.copy(this.eye)
    cam.rotation.set(this.pitch,this.yaw,0,'YXZ')
    const fov=Math.min(98,this.fov+Math.max(0,(1.17-cam.aspect)*27))
    if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix()}
    if(can&&this.target&&!this.path.length){
      const dest=this.target
      this.cancelRoute()
      this.onArrive?.(dest)
    }
    if(can&&(old!==this.room||oldArea!==this.area))this.onLocation?.()
    if(can)this.onStep?.()
  }
}
