// SPDX-License-Identifier: MIT
import * as T from 'three'
import {DT,G,HZ,type Actor} from '../kernel/protocol'
import type {Badminton} from '../systems/badminton'
import {shuttleDrag} from '../systems/badmintonFlight'
import {clamp} from '../kernel/math'
import {createAvatar} from './avatar'
import {badmintonPose} from './avatar/badminton'
import {mat,matTop,net,posts,racket,shuttlecock} from './badmintonKit'

function shade(){
  const n=32,data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1
    data[4*i+3]=Math.round(255*Math.max(0,1-x*x-y*y)**2)
  }
  const texture=new T.DataTexture(data,n,n)
  texture.needsUpdate=true;texture.magFilter=T.LinearFilter
  const obj=new T.Mesh(new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:.46}))
  obj.rotation.x=-Math.PI/2
  return obj
}
function marker(color:number,width:number){
  const obj=new T.Mesh(new T.RingGeometry(.5-width,.5,52),new T.MeshBasicMaterial({
    color,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.82}))
  obj.rotation.x=-Math.PI/2
  return obj
}

// A narrow dark rim around the feather highlights survives both the dark
// scoreboard and the sunlit stands. Keep the real feather model visible.
function glint(){
  const n=48,data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const d=Math.hypot((i%n+.5)*2/n-1,(Math.floor(i/n)+.5)*2/n-1)
    const rim=clamp(1-Math.abs(d-.43)*6)
    const lamp=clamp(1-Math.abs(d-.31)*8)
    const fall=clamp(1-d)
    const light=clamp(1-rim*1.4)
    data[4*i]=Math.round(9+light*244)
    data[4*i+1]=Math.round(28+light*227)
    data[4*i+2]=Math.round(38+light*56)
    data[4*i+3]=Math.round(255*clamp(.86*rim+lamp+.45*fall*fall))
  }
  const map=new T.DataTexture(data,n,n)
  map.needsUpdate=true;map.magFilter=map.minFilter=T.LinearFilter
  const obj=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,transparent:true,sizeAttenuation:false}))
  obj.name='singles-glint'
  obj.scale.setScalar(.035)
  return obj
}

function equipment(compact:boolean,data:ArrayBuffer){
  const root=new T.Group(),tape=net(),player=racket(0xfa6236,compact),other=racket(0x29d1e2,compact)
  const shuttle=shuttlecock(),bot=createAvatar(data),spark=glint()
  const dot=shade(),foot=shade(),landing=marker(0xfcea8d,.05),meet=marker(0x9cf5d4,.038)
  const line=new T.BufferGeometry()
  line.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(15),3))
  line.setAttribute('color',new T.Float32BufferAttribute([1,1,.65,.76,.94,.6,.44,.61,.4,.14,.29,.2,0,0,0],3))
  const trail=new T.Line(line,new T.LineBasicMaterial({depthWrite:false,
    transparent:true,opacity:.88,vertexColors:true}))
  trail.frustumCulled=false
  root.name='badminton'
  bot.root.name='singles-opponent'
  bot.setOutfit('campus')
  root.add(mat(),tape,posts(),shuttle,player,other,bot.root,dot,foot,landing,meet,trail,spark)
  return {root,tape,player,other,shuttle,bot,dot,foot,landing,meet,trail,spark}
}

export class BadmintonView{
  private practice?:ReturnType<typeof shuttlecock>
  private kit?:ReturnType<typeof equipment>
  private human?:T.Object3D
  private hand?:T.Object3D
  private q=new T.Quaternion()
  private axis=new T.Vector3()
  private normal=new T.Vector3()
  private edge=new T.Vector3()
  private rotation=new T.Matrix4()
  private up=new T.Vector3(0,1,0)
  constructor(private scene:T.Scene,private playerData:ArrayBuffer,private compact:boolean){}

  private grip(obj:T.Object3D,hand:T.Object3D,center:T.Vector3,direction:number){
    hand.getWorldQuaternion(this.q)
    hand.getWorldPosition(obj.position).sub(center)
    const axis=this.axis.set(0,-1,0).applyQuaternion(this.q)
    obj.position.addScaledVector(axis,.074)
    const normal=this.normal.set(direction,.13,0).projectOnPlane(axis)
    if(normal.lengthSq()<.0001)normal.set(0,0,1).projectOnPlane(axis)
    normal.normalize()
    const edge=this.edge.crossVectors(axis,normal)
    obj.quaternion.setFromRotationMatrix(this.rotation.makeBasis(edge,axis,normal))
  }

  update(b:Badminton|undefined,actor:Pick<Actor,'p'|'racket'>,tick:number,dt:number,playerRoot:T.Object3D){
    const practice=actor.racket?.shuttle
    if(!b&&practice){
      if(!this.practice){this.practice=shuttlecock();this.scene.add(this.practice)}
      const mesh=this.practice
      mesh.visible=true;mesh.position.fromArray(practice.p)
      if(actor.racket?.launched===undefined)this.axis.set(-.4,1,0)
      else if(actor.racket.landed===undefined)this.axis.fromArray(practice.v).negate()
      else this.axis.set(.22,.2,.95)
      mesh.quaternion.setFromUnitVectors(this.up,this.axis.normalize())
    }else if(this.practice)this.practice.visible=false
    if(!b){
      if(this.kit)this.kit.root.visible=false
      return
    }
    if(!this.kit){
      this.kit=equipment(this.compact,this.playerData)
      this.scene.add(this.kit.root)
    }
    const {root,tape,bot,shuttle,player,other,dot,foot,landing,meet,trail,spark}=this.kit
    const {center,opponent:o}=b
    root.visible=true;root.position.fromArray(center)
    bot.root.position.fromArray(o.p).sub(root.position)
    bot.root.rotation.y=Math.PI/2
    bot.update({dt,time:tick/HZ,action:'free',badminton:badmintonPose(b,'opponent',tick),
      yaw:Math.PI/2,speed:-o.v[0],strafe:-o.v[2],grounded:true,vertical:0,
      charge:0,release:0,steer:0,pitch:.08,carry:null,ride:null,held:null})
    if(this.human!==playerRoot){
      this.human=playerRoot
      this.hand=playerRoot.getObjectByName('handR')
    }
    player.visible=!!this.hand&&!actor.racket
    if(this.hand&&player.visible)this.grip(player,this.hand,root.position,1)
    this.grip(other,bot.rig.handR,root.position,-1)
    foot.position.copy(bot.root.position);foot.position.y=matTop+.004;foot.scale.set(1.07,.72,1)
    const {p,v}=b.shuttle
    shuttle.position.fromArray(p).sub(root.position)
    shuttle.position.y=Math.max(matTop+.015,shuttle.position.y)
    if(b.phase==='serve')this.axis.set(b.server==='player'?-.4:.4,1,0)
    else if(Math.hypot(...v)>.001)this.axis.fromArray(v).negate()
    else this.axis.set(.22,.1,.95)
    shuttle.quaternion.setFromUnitVectors(this.up,this.axis.normalize())
    const distance=Math.hypot(actor.p[0]-p[0],actor.p[2]-p[2])
    shuttle.scale.setScalar(clamp(distance*.16,1,1.55))
    spark.visible=b.phase==='flight'
    spark.position.copy(shuttle.position).addScaledVector(this.axis,.031*shuttle.scale.x)
    spark.material.opacity=.5+.41*clamp(distance/6)
    dot.position.copy(shuttle.position);dot.position.y=matTop+.006
    dot.scale.setScalar(.21+clamp(shuttle.position.y,0,4)*.052)
    dot.material.opacity=.53/(1+shuttle.position.y*.57)
    landing.visible=b.phase==='flight'&&!!b.landing
    meet.visible=landing.visible&&!!b.meet&&b.last==='opponent'
    if(landing.visible){
      landing.position.fromArray(b.landing!).sub(root.position);landing.position.y=matTop+.008
      landing.scale.setScalar(.37+.36*clamp(((b.landingAt??tick)-tick)/130))
      landing.material.color.set(b.last==='opponent'?0xffdf74:0xf4f8ef)
    }
    if(meet.visible){
      meet.position.fromArray(b.meet!).sub(root.position);meet.position.y=matTop+.009
      meet.scale.setScalar(b.ready?.66:.81)
      meet.material.opacity=b.ready?.94:.53
    }
    // Reverse the drag step for the last eight ticks. The visible trail
    // now has the same lifetime on a 30 Hz phone, on replay and at 144 Hz.
    trail.visible=b.phase==='flight'&&tick>b.since
    if(trail.visible){
      const path=trail.geometry.attributes.position
      const pos=this.edge.copy(shuttle.position),vel=this.normal.fromArray(v)
      path.setXYZ(0,pos.x,pos.y,pos.z)
      for(let i=1;i<=8;i++){
        if(i<=tick-b.since){
          vel.y+=.5*G*DT
          const r=1/Math.max(.25,1-shuttleDrag*DT*vel.length())
          pos.addScaledVector(vel,-.5*DT*(1+r))
          vel.multiplyScalar(r);vel.y+=.5*G*DT
        }
        if(i%2===0)path.setXYZ(i/2,pos.x,pos.y,pos.z)
      }
      path.needsUpdate=true
    }
    const wave=tape.material.uniforms.disturbance.value as T.Vector3
    if((b.phase==='point'||b.phase==='finished')&&Math.abs(p[0]-center[0])<.02&&tick-b.since<3)
      wave.set(p[2]-center[2],p[1]-center[1],0)
    const time=(tick-b.since)/HZ
    wave.z=b.message.includes('下网')?Math.sin(time*36)*Math.exp(-time*7)*.32*(b.last==='player'?1:-1):0
  }

  dispose(){
    if(this.practice){
      this.practice.removeFromParent()
      this.practice.material.dispose();this.practice.geometry.dispose()
      this.practice=undefined
    }
    if(!this.kit)return
    const {root,bot,spark}=this.kit
    spark.material.map?.dispose();spark.material.dispose()
    bot.root.removeFromParent();bot.dispose()
    root.traverse(o=>{
      if(!(o instanceof T.Mesh||o instanceof T.Line))return
      o.material.map?.dispose();o.material.dispose();o.geometry.dispose()
    })
    root.removeFromParent()
    this.kit=undefined;this.human=undefined;this.hand=undefined
  }
}
