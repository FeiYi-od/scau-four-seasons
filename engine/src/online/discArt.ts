// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'
import type {Party} from './party'
import {catchRadius,catchZone,discLane,incline,nearDisc,windup,recover,type Throw} from './disc'

/** The rim, underside and kapok print are one indexed surface. Spin is
 * legible even at the low angle of a return along the lakeside. */
function glider(){
  const profile=[
    [0,.022],[.048,.023],[.108,.019],[.138,.015],[.147,.015],[.152,.018],
    [.173,.017],[.179,.008],[.18,-.012],[.171,-.021],[.16,-.018],[.152,.006],[0,.009]
  ]
  const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),64)
  const colors=new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3)
  const ink=['#fff3bc','#fff8d8','#ff652a','#fa4b20','#fff2c3','#fff8d7','#ff9c41','#fe511e','#d73414','#9d2a1b','#ee4d21','#ff7a36','#f13c22'].map(c=>new T.Color(c))
  for(let i=0;i<=64;i++)for(let j=0;j<profile.length;j++){
    const c=j===2&&Math.cos(i*Math.PI*10/64)>.17?ink[1]:ink[j]
    colors.setXYZ(i*profile.length+j,c.r,c.g,c.b)
  }
  g.setAttribute('color',colors)
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.48}))
  mesh.castShadow=true
  mesh.name='kapok-disc'
  return mesh
}
const veil=(color:string,opacity:number)=>new T.MeshBasicMaterial({
  transparent:true,opacity,depthWrite:false,side:T.DoubleSide,toneMapped:false,color
})
const segments=16
function streamer(){
  const g=new T.PlaneGeometry(1,1,1,segments)
  const pos=g.attributes.position
  if(pos instanceof T.BufferAttribute)pos.setUsage(T.DynamicDrawUsage)
  const mesh=new T.Mesh(g,veil('#fff5c9',.46))
  mesh.frustumCulled=false
  return mesh
}
function arc(p:T.Vector3,f:Throw,q:Vec,t:number,start:T.Vector3,other?:Vec){
  const {x,y,z}=start
  const height=Math.min(8.7,1.12+Math.abs(q[0]-x)*.106)
  const wave=Math.sin(Math.PI*t)
  // Bend to windward, then glide into the same fixed target on every client.
  const to=other&&t>.84&&nearDisc(other,q)?other:q
  const close=clamp((t-.84)/.16)**2
  return p.set(x+(q[0]-x)*t+(to[0]-q[0])*close,
    y+(q[1]+1.16-y)*t+wave*height+(to[1]-q[1])*close,
    z+(q[2]-z)*t+wave*f.offset*.64+(to[2]-q[2])*close)
}
function pennant(){
  const v=new T.Shape()
  v.moveTo(-.91,.91);v.lineTo(0,.48);v.lineTo(.91,.91)
  v.lineTo(.91,.58);v.lineTo(0,-.12);v.lineTo(-.91,.58)
  const mesh=new T.Mesh(new T.ShapeGeometry(v),veil('#ffe579',.99))
  mesh.rotation.y=Math.PI/2
  return mesh
}
export class DiscArt{
  private wing=glider()
  private arrow=pennant()
  private turn=new T.Group()
  private mark=new T.Group()
  private ring=new T.Mesh(new T.RingGeometry(catchRadius-.126,catchRadius,80),veil('#ffe279',.96))
  private pool=new T.Mesh(new T.CircleGeometry(catchRadius,64),veil('#ffcd42',.17))
  private wake=streamer()
  private tip=new T.Vector3()
  private launch=new T.Vector3()
  private hand=new T.Vector3()
  private start=-1
  constructor(root:T.Group){
    this.ring.rotation.x=this.pool.rotation.x=-Math.PI/2
    this.mark.add(this.pool,this.ring)
    this.mark.matrixAutoUpdate=false
    this.turn.add(this.wing)
    root.add(this.mark,this.turn,this.wake,this.arrow)
  }
  draw(s:Party,seat:number,carrier:Vec,me:Vec,tick:number,palm?:T.Vector3,other?:Vec){
    const r=s.relay!,shot=r.shot,goal=catchZone(s,tick),lane=r.lanes[r.receiver]
    const mine=seat===s.carrier,receiving=seat===r.receiver
    this.mark.visible=(receiving||mine)&&tick>=r.readyAt
    this.arrow.visible=mine&&this.mark.visible
    if(this.mark.visible){
      const [x,y,z]=goal,{dx,dz}=incline(lane,z)
      const safe=mine?other&&nearDisc(other,goal):shot&&nearDisc(me,goal)
      this.arrow.position.set(x,y+2.12,z)
      this.arrow.material.color.set(safe?'#80ffae':'#ffdc57')
      this.ring.material.color.set(safe?'#afffcc':'#ffe579')
      this.pool.material.color.set(safe?'#69ffb2':'#ffca31')
      this.pool.material.opacity=shot?.25:.14
      this.mark.matrix.set(1,0,0,x,dx,1,dz,y+.097,0,0,1,z,0,0,0,1)
      this.mark.matrixWorldNeedsUpdate=true
    }
    const pivot=this.turn,side=r.lanes[s.carrier!]%2?-1:1
    this.wake.visible=false
    if(!shot||tick<=shot.start+windup){
      if(palm){
        this.hand.copy(palm)
        this.hand.x+=side*.09
        this.hand.z+=side*.089
      }else this.hand.set(carrier[0]+side*.49,carrier[1]+1.11,carrier[2]+side*.31)
      pivot.position.copy(this.hand)
      this.start=r.turn;this.launch.copy(this.hand)
      pivot.rotation.set(.16*side,0,.1)
      this.wing.scale.setScalar(1)
      this.wing.rotation.y=0
      // A missed disc banks back to the receiver. Avoid an instantaneous
      // jump from a distant grass circle to a teammate's wrist.
      if(r.loose!==undefined&&tick<r.readyAt){
        const t=clamp(1-(r.readyAt-tick)/recover),h=Math.sin(Math.PI*t)
        const [x,y,z]=discLane(r.lanes[s.carrier!],r.loose)
        pivot.position.set(x+side*h,y+1.16,z).lerp(this.hand,t)
        pivot.position.y+=.55*h
        pivot.rotation.x+=h*.55
        this.wing.rotation.y=(tick-r.readyAt)*.2
      }
      return
    }
    if(this.start!==r.turn){
      this.start=r.turn
      this.launch.set(shot.p[0]+side*.56,shot.p[1]+1.22,shot.p[2]+side*.35)
    }
    const u=clamp((tick-shot.start-windup)/(shot.end-shot.start-windup)),bank=Math.sin(Math.PI*u)
    arc(pivot.position,shot,goal,u,this.launch,other)
    this.wake.visible=u>.01&&u<1
    pivot.rotation.set(shot.offset*.055*bank,0,(goal[0]>shot.p[0]?-1:1)*(u-.5)*.84)
    this.wing.rotation.y=(tick-shot.start)*.31
    this.wing.scale.setScalar(1+.95*bank)
    const pos=this.wake.geometry.attributes.position
    for(let i=0;i<=segments;i++){
      const back=i/segments
      const p=arc(this.tip,shot,goal,Math.max(0,u-.068*back),this.launch,other),w=(1-back)**1.5*.029
      pos.setXYZ(i*2,p.x,p.y,p.z-w)
      pos.setXYZ(i*2+1,p.x,p.y,p.z+w)
    }
    pos.needsUpdate=true
  }
}
