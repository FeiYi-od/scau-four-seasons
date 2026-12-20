// SPDX-License-Identifier: MIT
import {Euler,Group,Mesh,MeshStandardMaterial,Quaternion,SkinnedMesh,Vector3} from 'three'
import type {Portrait} from '../content/portrait'
import type {Vec} from '../content/schema'
import type {AsideTurn,Resident} from '../systems/community/state'
import {clamp,wave} from '../kernel/math'
import {proportion} from './atelier/surface'
import {handsetCentre,handsetGrip} from './avatar/handset'
import {chairFoot} from '../systems/chairStep'
import {anatomy as size,type BodyRig} from './avatar/identity'
import {cell,depth,notebook,pencil,seat,stool} from './handStoriesArt'
import type {Participant} from './participants'

export type HandProp={
  kind:'phone'|'reader'|'artist'
  turn?:AsideTurn
  home?:Vec
  peer?:Readonly<Vec>
  paused?:boolean
}

// An older photography pack uses the same resident id. Bind to the
// authored conversation, never to a face, an outfit or a player's name.
export function residentProp({id,resident:r}:Resident):HandProp['kind']|undefined{
  const has=(topic:string)=>r.asides?.some(a=>a.id===topic)
  if(id==='town.ning'&&r.offer==='errand.lunch'&&has('gate'))return 'phone'
  if(id==='town.qiao'&&!r.portrait&&!r.walk&&!r.offer&&!r.returnItem&&has('model')&&has('six'))return 'reader'
  if(id==='town.wen'&&r.offer==='errand.reflection'&&has('sketch'))return 'artist'
}
const ease=(v:number)=>{const u=clamp(v);return u*u*(3-2*u)}
const mix=(a:number,b:number,u:number)=>a+(b-a)*u
const mirrored=handsetGrip.clone()
mirrored.y*=-1;mirrored.z*=-1
const up=new Vector3(0,1,0)
const rad=new Euler()
const rotation=(q:Quaternion,x:number,y:number,z:number)=>q.setFromEuler(rad.set(x,y,z,'YXZ'))

// Keep smoothing local to the mounted skeleton. The simulation's current
// turn and its age are sufficient to reconstruct the pose after a seek.
export class HandStory{
  readonly group=new Group()
  private seat?:ReturnType<typeof stool>
  private cradle=new Quaternion()
  private phone?:ReturnType<typeof cell>
  private book?:ReturnType<typeof notebook>
  private pen?:ReturnType<typeof pencil>
  private seated=0
  private ear=0
  private writing=0
  private read=0
  private lift=0
  private turn=0
  private retreat=0
  private show=0
  private watch=0
  private time=0
  private q=new Quaternion()
  private orient=new Quaternion()
  private v=new Vector3()
  private spot=new Vector3()
  private tip=new Vector3()
  private earPoint=new Vector3()
  private toEar=new Quaternion()
  private thumbs
  private size?:Portrait
  private mode:'map'|'contact'|'photo'='contact'
  angle=0
  pitch=0
  lean=0
  roll=0
  shrug=0
  tilt=0
  constructor(readonly kind:HandProp['kind'],private rig:BodyRig,root:Group){
    this.group.name='participant:hand-story'
    root.add(this.group)
    this.thumbs=['L','R'].map(side=>['thumb','thumbBase','thumbPad'].map(key=>
      rig.hip.parent?.getObjectByName(key+side)))
    if(kind==='phone'){
      this.phone=cell();this.group.add(this.phone.mesh)
    }else{
      this.book=notebook(kind==='artist');this.group.add(this.book.root)
      if(kind==='artist'){this.pen=pencil();this.group.add(this.pen)}
      else{this.seat=stool();this.group.add(this.seat)}
    }
  }
  fit(p?:Portrait){
    if(!this.phone||p===this.size&&this.earPoint.x)return
    this.size=p
    // Ear in head bind space. The hair and face are scaled independently
    // of the chest, with their own vertical adjustment for the neckline.
    const d=p&&proportion(p)
    const width=(d?.ratio??1)*(p?.headSize??1)
    const {head}=this.rig
    const face=this.group.parent?.getObjectByName('atelier-face')
    const hair=head.getObjectByName('atelier-hair')
    const anchor=this.earPoint.set(-.085*width,.055+(d?.lift??0)+.004*(p?.earHeight??0),.035*width)
    // Fit once per face edit to the lateral edge of the actual pinna.
    // Use head bind space, so a previous nod or a pooled pose is immaterial.
    if(face instanceof SkinnedMesh){
      const points=face.geometry.attributes.position
      const inv=face.skeleton.boneInverses[face.skeleton.bones.indexOf(head)]
      let best=-Infinity
      for(let i=0;i<points.count;i++){
        const v=this.v.fromBufferAttribute(points,i).applyMatrix4(inv)
        if(Math.abs(v.y-anchor.y)>.022||Math.abs(v.z-.038*width)>.021)continue
        const score=-v.x-.27*Math.abs(v.y-anchor.y)-.14*Math.abs(v.z-.038*width)
        if(score>best){best=score;anchor.x=v.x;anchor.z=v.z-.006}
      }
    }
    rotation(this.toEar,0,Math.PI*.5-.093,.78)
    if(hair instanceof Mesh){
      hair.updateMatrix()
      const points=hair.geometry.attributes.position
      const inv=this.q.copy(this.toEar).invert()
      let margin=0
      for(let i=0;i<points.count;i++){
        const v=this.v.fromBufferAttribute(points,i).applyMatrix4(hair.matrix).sub(anchor).applyQuaternion(inv)
        if(Math.abs(v.x)<.037&&Math.abs(v.y+.06)<.076)margin=Math.max(margin,-v.z)
      }
      anchor.x-=Math.min(.03,margin)
    }
    anchor.x-=.0017
  }
  sample(row:Participant,time:number,dt:number,reset:boolean,look:number,pitch:number,yaw:number,walk:number){
    this.time=time
    const {turn,peer,paused}=row.prop!
    const a=row.speech??0,topic=turn?.topic,step=turn?.step,choice=turn?.choice
    const ramp=(x:number,y:number)=>ease((a-x)/(y-x))
    const span=(x:number,y:number,z:number,w:number)=>ramp(x,y)*(1-ramp(z,w))
    const follow=(from:number,target:number,rate=3.65,response=14)=>{
      if(reset)return target
      const d=target-from
      return from+clamp(d*(1-Math.exp(-response*dt)),-rate*dt,rate*dt)
    }
    const idle=row.speech===undefined?1-walk:0
    let read=0,lift=0,ear=0,aside=0,retreat=0,show=0,watch=0,writing=0
    if(this.kind==='phone'){
      // The gate question only recounts an earlier conversation. She
      // speaks to her father directly halfway through the pin reply.
      if(topic==='gate'&&step==='reply'){
        read=span(.08,.61,1.27,1.93)
        lift=.71*read;this.mode='contact'
      }else if(topic==='gate'&&step==='end'&&(choice==='pin'||choice==='photo')){
        const pin=choice==='pin'
        this.mode=pin?'map':'photo'
        read=1-ramp(pin?1.58:2.64,pin?2.12:3.18)
        lift=1-ramp(3.16,3.84)
        if(pin)ear=aside=span(1.72,2.26,3.05,3.64)
      }
    }else if(this.kind==='reader'){
      read=this.seated*idle;lift=.075*read
      if(topic==='model'){
        if(step==='open')read=lift=span(.23,.72,1.67,2.29)
        else{
          watch=span(.04,.59,1.54,2.06)
          retreat=(choice==='move'?1:.57)*span(1.36,2.02,2.92,3.54)
        }
      }else if((topic==='six'&&step==='open')||(topic==='rain'&&choice==='stop')){
        retreat=span(.19,.85,3.06,3.73)
        read=.8*retreat;lift=.37*retreat
      }else if(topic==='six'||topic==='practice'){
        read=span(.05,.51,1.25,1.87)
        lift=span(.23,.94,2.78,3.42)
        if(step==='reply')show=span(.81,1.46,2.57,3.22)
        if(choice==='count')retreat=.64*lift
      }
    }else{
      read=idle;lift=.67*idle;writing=paused?0:idle
      if(topic==='sketch'&&step==='reply')watch=span(.08,.58,1.63,2.16)
      if((topic==='sketch'&&step==='end')||(topic==='blank'&&step==='reply')){
        read=span(.03,.46,.96,1.47)
        show=lift=span(.18,.89,2.77,3.62)
      }else if(topic==='blank'&&step==='end'){
        read=lift=span(.05,.56,2.34,2.95)
        if(choice==='wave')writing=read
      }
    }
    this.ear=follow(this.ear,ear,2.94,23)
    this.lift=follow(this.lift,lift,2.55,13)
    this.read=follow(this.read,read)
    this.turn=follow(this.turn,aside)
    this.retreat=follow(this.retreat,retreat,2.66,11)
    this.show=follow(this.show,show,2.38,12)
    this.watch=follow(this.watch,watch)
    this.writing=follow(this.writing,writing)
    const glance=this.read,call=this.turn,shy=this.retreat
    const across=peer?clamp(wave(Math.atan2(row.p[0]-peer[0],row.p[2]-peer[2])-yaw),-1.04,1.04):look
    this.angle=mix(look,across,this.watch)
    this.angle=mix(this.angle,this.kind==='phone'?.248:.061*Math.sin(time*2.05),glance)
    this.angle=mix(this.angle,-.67+.055*Math.sin(3*time),call)
    this.pitch=mix(mix(pitch,-.055,this.watch),-.95+.127*this.lift,glance)
    this.pitch=mix(this.pitch,-.095+.036*Math.sin(time*3.4),call)-.046*shy
    this.lean=-.055*glance+.116*shy-.041*this.show
    if(this.seat)this.lean-=.114*glance*(1-.8*shy)
    this.roll=.052*shy-.024*call
    this.shrug=.022*shy+.01*this.ear
    this.tilt=.094*this.ear-.073*shy-.035*this.show
  }
  // Even a stationary host can yield to a pedestrian or bicycle.
  // Keep the seat at the authored spot while the body takes a real step.
  anchor(row:Participant,width:number,height:number,yaw:number,dt:number,reset:boolean){
    if(!this.seat)return 0
    const [x,y,z]=row.p,home=row.prop!.home??[x,y,z]
    const dx=home[0]-x,dz=home[2]-z,c=Math.cos(yaw),s=Math.sin(yaw)
    const floor=clamp(row.floor?.(home)??home[1],home[1]-.06,home[1]+.06)
    this.seat.position.set((c*dx-s*dz)/width,(floor-y)/height,(s*dx+c*dz)/width)
    const rest=Math.hypot(dx,dz)<.04&&Math.hypot(row.velocity[0],row.velocity[2])<.14?1:0
    this.seated=reset?rest:this.seated+clamp(rest-this.seated,-4.8*dt,2.7*dt)
    return ease(this.seated)
  }
  sit(u:number){
    const {hip}=this.rig,ground=this.seat!.position.y
    hip.position.lerp(this.v.set(.023*this.retreat,ground+seat+.105,.004+.014*this.retreat),u)
    hip.quaternion.slerp(rotation(this.q,-.102,.04*this.retreat,0),u)
    for(const side of [-1,1] as const){
      const step=chairFoot(0,0,1,side,seat,depth)
      const foot=side<0?this.rig.footL:this.rig.footR
      foot.position.lerp(this.v.set(step.x*.8,ground+size.ankle,step.z+.033*side),u)
      foot.quaternion.slerp(rotation(this.q,0,-side*.085,0),u)
    }
  }
  // Contacts are computed before the ordinary two-bone elbow solve.
  // First resolve an object frame, then all dependent hands in that frame.
  place(){
    const {thorax,head}=this.rig,t=this.time,h=this.lift,u=this.ear
    const breath=.004*Math.sin(t*2.27)
    if(this.phone){
      const {mesh,power}=this.phone
      const p=mesh.position,q=mesh.quaternion
      p.set(-.142+.054*h,-.058+.266*h+breath,-.282-.143*h).applyQuaternion(thorax.quaternion).add(thorax.position)
      const eye=this.v.set(0,.075,-.083).applyQuaternion(head.quaternion).add(head.position).sub(p)
      rotation(q,mix(-1.03,-Math.atan2(eye.y,Math.hypot(eye.x,eye.z)),h),.24+.035*Math.sin(t*1.83),.06+.026*Math.sin(t*2))
      const end=this.q.multiplyQuaternions(head.quaternion,this.toEar)
      const ear=this.spot.copy(this.earPoint).applyQuaternion(head.quaternion).add(head.position)
      ear.sub(this.v.set(0,.06,.005).applyQuaternion(end))
      // Travel around the cheek, then settle the speaker against the ear.
      const arc=4*u*(1-u)
      p.lerp(ear,u);p.x-=.112*arc;p.z-=.031*arc
      q.slerp(end,u)
      this.phone.paint(this.mode)
      power.value=1.07*h*(1-ease((u-.43)/.43))
    }else if(this.book){
      const {root,leaves,w}=this.book
      const p=root.position,q=root.quaternion
      if(this.seat){
        p.set(.022*this.retreat,this.rig.hip.position.y+.129+.171*h+.019*this.retreat+.43*breath,
          -.331-.052*h+.033*this.retreat)
        rotation(q,-1.213+.42*h+.54*this.show,.16*thorax.rotation.y+.045*this.retreat,.023*Math.sin(t*.93)+.04*this.retreat)
        const fold=.195+.089*h+.242*this.retreat-.087*this.show
        for(const [i,leaf] of leaves.entries()){
          const side=i?1:-1
          leaf.rotation.y=-side*fold
          leaf.position.set(side*w/2,0,0).applyQuaternion(leaf.quaternion)
        }
      }else{
        p.set(-.058,.01+.183*h+breath,-.343-.059*h-.046*this.show)
          .applyQuaternion(thorax.quaternion).add(thorax.position)
        rotation(q,-1.014+.365*h,.06*Math.sin(t*.82),-.059+.061*Math.sin(t*.93)).premultiply(thorax.quaternion)
        // Withdraw the pencil first. Swivel around the vertical axis so
        // the wire binding stays at the top on both sides of the turn.
        const u=this.show,away=ease(u/.46)
        p.lerp(this.spot.set(-.081,1.267,-.422),u)
        this.cradle.copy(q).slerp(rotation(this.q,.27,0,0),u)
        q.copy(this.cradle).multiply(this.q.setFromAxisAngle(up,Math.PI*ease((u-.16)/.84)))
        const x=.021+.023*Math.sin(t*2.32),y=-.021+.014*Math.sin(t*1.68)+.004*Math.sin(t*15)
        this.tip.set(x,y,.007+.005*Math.max(0,Math.sin(t*5)))
          .lerp(this.spot.set(.194,-.103,.075),1-this.writing)
          .applyQuaternion(this.cradle).add(p).lerp(this.spot.set(.176,1.134+breath,-.317),away)
        this.pen!.position.copy(this.tip)
        this.pen!.quaternion.setFromUnitVectors(up,this.v.set(.56,.72,.42).applyQuaternion(thorax.quaternion).normalize())
      }
    }
  }
  palm(side:-1|1,target:Vector3,pose:Quaternion,pole:Vector3){
    const offset=this.v
    if(this.phone){
      if(side>0)return
      const {position:p,quaternion:q}=this.phone.mesh
      pose.multiplyQuaternions(q,handsetGrip)
      offset.copy(handsetCentre)
      offset.y+=.016
      target.subVectors(p,offset.applyQuaternion(q))
      pole.set(-.61-.12*this.ear,-1-.25*this.ear,.42-1.23*this.ear)
      return .063
    }
    const {root,w,leaves}=this.book!
    if(this.pen&&side>0){
      const contact=this.spot.set(0,.04,0).applyQuaternion(this.pen.quaternion).add(this.tip)
      rotation(pose,.801,2.194,1.542).premultiply(this.rig.thorax.quaternion)
      target.subVectors(contact,offset.set(-.039,-.111,-.032).applyQuaternion(pose))
      pole.set(.77,-.95,.24)
      return .69
    }
    const leaf=leaves[side<0?0:1]
    const q=this.pen?this.cradle:this.orient.multiplyQuaternions(root.quaternion,leaf.quaternion)
    const grip=side<0?handsetGrip:mirrored
    pose.multiplyQuaternions(q,grip)
    target.copy(leaf.position).applyQuaternion(root.quaternion).add(root.position)
    offset.set(side*(w/2-.037+handsetCentre.x),-.105,-.0085)
    if(this.pen){
      const bottom=-this.book!.h/2
      offset.lerp(this.spot.set(-.119,bottom-.038,.015),ease(this.show/.46))
      offset.lerp(this.spot.set(-w/2-.085,bottom+.012,-.0085),ease((this.show-.7)/.3))
    }
    offset.applyQuaternion(q)
    target.add(offset)
    pole.set(.69*side,-1,.29)
    return .066
  }
  // The fitted thumb normally opposes a round handle. On flat objects
  // pinch the edge of the case or rest along the upper sheet instead.
  // Run after fitHands updates the private phalanges, before frameRig.
  thumb(i:number){
    if(i&&(this.phone||this.pen))return
    const {v,phone,book}=this
    if(phone)v.set(-.020,-.007,.003).applyQuaternion(phone.mesh.quaternion)
    else{
      const leaf=book!.leaves[i]
      v.set(i?.001:-.001,-.005,.014).applyQuaternion(leaf.quaternion).applyQuaternion(book!.root.quaternion)
    }
    for(let j=0;j<3;j++)this.thumbs[i][j]?.position.addScaledVector(v,j===0?.34:1)
  }
  dispose(){
    this.group.removeFromParent()
    this.phone?.dispose()
    if(!this.phone)this.group.traverse(item=>{
      if(item instanceof Mesh&&item.material instanceof MeshStandardMaterial){
        item.geometry.dispose();item.material.map?.dispose();item.material.dispose()
      }
    })
  }
}
