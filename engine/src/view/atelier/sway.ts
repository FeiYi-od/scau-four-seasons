// SPDX-License-Identifier: MIT
import {BufferAttribute,DynamicDrawUsage,Matrix3,Matrix4,Mesh,Quaternion,Vector3} from 'three'
import type {Portrait} from '../../content/portrait'
import type {BodyRig} from '../avatar/identity'

const smooth=(v:number)=>{
  const u=Math.max(0,Math.min(1,v))
  return u*u*(3-2*u)
}
const inert={update(_time:number,_near:boolean){},dispose(){}}
const up=new Vector3(0,1,0)

interface Ring{
  begin:number;end:number
  home:Vector3;local:Vector3
  original:Vector3;solved:Vector3
  weight:number;radius:number
}

/** Each tubular lock has its own longitudinal parameter. Transport the
 * complete cross section, including both copies of the UV seam. Crown,
 * roots, ties and the swept part above the ears never leave the head. */
function sections(hair:Mesh,p:Portrait){
  const {position,chart,sway}=hair.geometry.attributes
  const strands:Ring[][]=[]
  if(!chart||chart.itemSize<4)return strands
  let row:Ring[]=[]
  const point=new Vector3()
  function lock(){
    if(row.length<3)return
    const tip=row.at(-1)!.home
    const tail=(p.style==='tail'||p.style==='braid'||p.style==='twintail'||p.style==='ribbon')&&tip.z<-125
    if(!sway&&tip.y>-25*p.headSize)return
    const start=row.findIndex(r=>sway?sway.getX(r.begin)>0:
      chart.getY(r.begin)>.15&&(tail||r.home.y<12*p.headSize))
    if(start<=0)return
    const active=row.slice(start-1)
    let length=0
    for(let j=1;j<active.length;j++){
      const r=active[j]
      length+=r.home.distanceTo(active[j-1].home)
      r.weight=length
    }
    if(length<15)return
    const gain=tail?1:p.style==='tail'||p.style==='braid'||p.style==='twintail'||p.style==='ribbon'?.145:Math.min(1,length/(p.style==='long'||p.style==='silk'||p.style==='cascade'?169:103))
    for(const r of active){
      const u=r.weight/length
      r.weight=sway?smooth(sway.getX(r.begin)):gain*u*u*(2-u)
    }
    strands.push(active)
  }
  for(let i=0;i<position.count;){
    const tag=chart.getW(i)
    if(tag!==4&&tag!==5){i++;continue}
    const begin=i,t=chart.getY(i),home=new Vector3()
    do{
      home.add(point.fromBufferAttribute(position,i++))
    }while(i<position.count&&chart.getW(i)===tag&&chart.getY(i)===t&&chart.getX(i)>chart.getX(i-1))
    if(i-begin<3)continue
    if(t===0){lock();row=[]}
    // Ignore the final, duplicated point when locating the ring centre.
    home.sub(point).multiplyScalar(1/(i-begin-1))
    let radius=0
    for(let j=begin;j<i;j++)radius=Math.max(radius,point.fromBufferAttribute(position,j).distanceTo(home))
    row.push({begin,end:i,home,local:home.clone(),weight:0,radius:radius*.001,
      original:new Vector3(),solved:new Vector3()})
  }
  lock()
  return strands
}

// Integrate in world metres. Carry the tip's relative velocity through
// a change in head velocity, not through a constant walking speed.
// Closed-form damped oscillation has no frame-count dependent damping.
class Guide{
  private previous=new Vector3()
  private speed=new Vector3()
  private velocity=new Vector3()
  private delta=new Vector3()
  private offset=new Vector3()
  readonly local=new Vector3()
  constructor(private rest:Vector3){}
  step(world:Matrix4,gravity:Vector3,dt:number,k:number,limit:number,reset:boolean){
    const v=this.delta.copy(this.rest).applyMatrix4(world)
    if(reset){
      this.previous.copy(v);this.speed.setScalar(0);this.velocity.setScalar(0)
      this.offset.copy(gravity)
    }else{
      v.sub(this.previous)
      this.previous.add(v)
      v.multiplyScalar(1/dt).clampLength(0,9)
      const decay=.69*k,freq=k*Math.sqrt(1-.69*.69)
      const f=Math.exp(-decay*dt),s=f*Math.sin(freq*dt)/freq,c=f*Math.cos(freq*dt)
      const gain=limit*5.6
      this.velocity.addScaledVector(this.speed,gain).addScaledVector(v,-gain)
      this.speed.copy(v)
      const rest=v.multiplyScalar(-.048*limit).add(gravity)
      const travel=this.offset.sub(rest)
      this.local.copy(this.velocity).multiplyScalar(c-decay*s).addScaledVector(travel,-k*k*s)
      travel.multiplyScalar(c+decay*s).addScaledVector(this.velocity,s).add(rest)
      this.velocity.copy(this.local)
    }
    this.local.copy(this.offset).clampLength(0,limit)
  }
}

/** Thorax-local contact dimensions. Measure rigid trim only when the
 * outfit or its visibility changes. A hood, low rib and standing collar
 * have different top edges even on the same skeleton. */
function collar(rig:BodyRig){
  let key=-1
  const sides=[0,1,2].map(()=>({h:0,r:0}))
  const point=new Vector3()
  return {
    sides,
    measure(){
      let hash=0
      for(const o of rig.thorax.children)if(o.visible&&o instanceof Mesh)hash=Math.imul(hash,31)+o.id|0
      if(key===hash)return false
      key=hash
      for(const d of sides){d.h=.282;d.r=.083}
      for(const o of rig.thorax.children){
        if(!o.visible||!(o instanceof Mesh))continue
        const attr=o.geometry.getAttribute('position')
        if(!attr)continue
        o.updateMatrix()
        for(let i=0;i<attr.count;i++){
          point.fromBufferAttribute(attr,i).applyMatrix4(o.matrix)
          const y=point.y,z=point.z-.009,r=Math.hypot(point.x,z)
          if(y<.258||y>.41||r>.183)continue
          const d=sides[z<-.57*r?0:z>.57*r?2:1]
          d.h=Math.max(d.h,y);d.r=Math.max(d.r,r)
        }
      }
      return true
    }
  }
}

function capsule(v:Vector3,a:Vector3,b:Vector3,r:number,ab:Vector3,n:Vector3){
  ab.subVectors(b,a)
  n.subVectors(v,a)
  const t=Math.max(0,Math.min(1,n.dot(ab)/(ab.lengthSq()||1)))
  n.addScaledVector(ab,-t)
  const d=n.lengthSq()
  if(d<r*r&&d>1e-12)v.addScaledVector(n,r/Math.sqrt(d)-1)
}

/** Secondary motion for a unique, bound atelier-hair mesh. The body and
 * its draw ranges, skeleton, pigment coordinates and materials are shared
 * with other passes and remain untouched. Call after the final arm IK. */
export function sway(hair:Mesh,rig:BodyRig,p:Portrait){
  if(!['bob','tail','long','braid','lob','silk','page','cascade','shag','ribbon','twintail','hime'].includes(p.style))return inert
  const geometry=hair.geometry,{position,normal}=geometry.attributes
  if(!(position instanceof BufferAttribute)||!(normal instanceof BufferAttribute))return inert
  const strands=sections(hair,p)
  if(!strands.length)return inert
  const corrections=strands.map(()=>new Vector3())
  const bob=p.style==='bob'||p.style==='page'||p.style==='shag',tail=p.style==='tail'||p.style==='braid'||p.style==='twintail'||p.style==='ribbon'
  const limit=bob?.019:tail?.082:.049,k=bob?32:tail?16:21
  const guides=[-1,0,1].map(s=>new Guide(new Vector3(s*86,bob?-96:tail?-210:-175,tail?-213:s?-134:-182).multiplyScalar(p.headSize)))
  const trim=collar(rig),neckR=.055+.006*(p.neckWidth??0)+.006*p.frame
  const gravity=new Vector3(),previous=new Vector3(),origin=new Vector3()
  const neck=new Vector3(),nape=new Vector3(),base=new Vector3(),left=new Vector3(),right=new Vector3()
  const joints=[[neck,rig.neck],[nape,rig.head],[left,rig.shoulderL],[right,rig.shoulderR]] as const
  const free=new Vector3(),shift=new Vector3(),delta=new Vector3(),ab=new Vector3(),n=new Vector3()
  const toChest=new Matrix4(),toHair=new Matrix4(),inverse=new Matrix4()
  const frame=new Matrix3(),rotation=new Matrix4()
  const turn=new Quaternion(),normalA=new Vector3(),normalB=new Vector3()
  const attributes=[position,normal]
  const positions=position.array.slice(),normals=normal.array.slice()
  const begin=strands[0][1].begin*3,end=strands.at(-1)!.at(-1)!.end*3
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const radius=geometry.boundingSphere!.radius
  geometry.boundingSphere!.radius+=150
  position.setUsage(DynamicDrawUsage);normal.setUsage(DynamicDrawUsage)
  let last=-Infinity,nearby=false,closed=false
  function dirty(){
    for(const attr of attributes){
      attr.clearUpdateRanges()
      attr.addUpdateRange(begin,end-begin)
      attr.needsUpdate=true
    }
  }

  function contact(v:Vector3,pad:number){
    if(v.y>.51)return
    // Blend the open front, sides and high back of the garment. Begin
    // routing longer locks around it before the leading edge is reached.
    const z=v.z-.009,d=Math.sqrt(v.x*v.x+z*z)||.00001
    const back=trim.sides[z<0?0:2],side=trim.sides[1]
    const blend=smooth((Math.abs(z)/d-.27)/.55)
    const h=side.h+(back.h-side.h)*blend,r=side.r+(back.r-side.r)*blend
    const outside=r+pad+.003
    const dr=outside-d
    if(dr>0&&v.y<h+.066+pad){
      const lift=bob?smooth((dr+.005)/.034):tail?.5*smooth((v.y-h+.013)/.041):0
      const amount=(1-lift)*dr*smooth((h+.066+pad-v.y)/.063)/d
      v.x+=v.x*amount;v.z+=z*amount
      v.y+=Math.max(0,h+pad+.003-v.y)*lift
    }
    capsule(v,neck,nape,neckR+pad,ab,n)
    if(v.y<.347+pad)capsule(v,base,v.x<0?left:right,.082+pad,ab,n)
  }

  function solve(chain:Ring[],correction:Vector3,gain:number){
    const anchor=chain[0]
    anchor.original.copy(anchor.home).applyMatrix4(toChest)
    anchor.solved.copy(anchor.original)
    const side=chain[1].home.x/94
    shift.copy(guides[1].local).lerp(guides[side<0?0:2].local,Math.min(1,Math.abs(side)))
    free.copy(shift)
    // Transfer contact to the whole flexible region. A separate push on
    // every section can fold the tip back on itself at the collar seam.
    for(let i=1;i<chain.length;i++){
      const b=chain[i],v=b.solved
      b.original.copy(b.home).applyMatrix4(toChest)
      if(b.weight<.018)continue
      v.copy(b.original).addScaledVector(shift,b.weight)
      contact(v,b.radius*.72)
      delta.subVectors(v,b.original).addScaledVector(shift,-b.weight)
      shift.addScaledVector(delta,Math.min(1.8,.91/b.weight))
    }
    // The nearest shoulder or edge can change during a turn. Carry its
    // residual briefly while leaving the inertial response uninterrupted.
    correction.lerp(shift.sub(free),gain)
    shift.copy(free).add(correction).clampLength(0,bob?.082:.123)
    for(let i=1;i<chain.length;i++){
      const a=chain[i-1],b=chain[i],v=b.solved
      const length=b.original.distanceTo(a.original)
      delta.subVectors(b.original,a.original).addScaledVector(shift,b.weight-a.weight)
      const size=delta.length()
      const factor=size>1e-8?Math.max(.94*length,Math.min(1.07*length,size))/size:1
      v.copy(a.solved).addScaledVector(delta,factor)
      b.local.copy(v).applyMatrix4(toHair)
    }
    for(let i=1;i<chain.length;i++){
      const a=chain[i-1],b=chain[i],c=chain[i+1]??b
      normalA.subVectors(c.home,a.home).normalize()
      normalB.subVectors(c.local,a.local).normalize()
      turn.setFromUnitVectors(normalA,normalB)
      const m=rotation.makeRotationFromQuaternion(turn).elements
      const offset=delta.copy(b.home).applyMatrix4(rotation).negate().add(b.local)
      const out=position.array,unit=normal.array
      for(let j=b.begin*3;j<b.end*3;j+=3){
        const x=positions[j],y=positions[j+1],z=positions[j+2]
        out[j]=m[0]*x+m[4]*y+m[8]*z+offset.x
        out[j+1]=m[1]*x+m[5]*y+m[9]*z+offset.y
        out[j+2]=m[2]*x+m[6]*y+m[10]*z+offset.z
        const u=normals[j],v=normals[j+1],w=normals[j+2]
        unit[j]=m[0]*u+m[4]*v+m[8]*w
        unit[j+1]=m[1]*u+m[5]*v+m[9]*w
        unit[j+2]=m[2]*u+m[6]*v+m[10]*w
      }
    }
  }

  return {
    update(timeSeconds:number,near:boolean){
      if(closed||!Number.isFinite(timeSeconds))return
      const dt=timeSeconds-last
      if(dt===0||!near&&!nearby&&dt>0&&dt<.19)return
      hair.updateWorldMatrix(true,false)
      const world=hair.matrixWorld
      if(!(Math.abs(world.determinant())>1e-16))return
      rig.thorax.updateWorldMatrix(true,false)
      inverse.copy(rig.thorax.matrixWorld).invert()
      toChest.multiplyMatrices(inverse,world)
      toHair.copy(toChest).invert()
      for(const [target,bone] of joints){
        bone.updateWorldMatrix(true,false)
        target.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse)
      }
      base.copy(neck);base.y-=.053;base.z+=.015
      nape.z+=.017;neck.z+=.01
      const changed=trim.measure()
      origin.setFromMatrixPosition(world)
      const reset=dt<=0||dt>.16||!near||!nearby||origin.distanceToSquared(previous)>.36
      gravity.setFromMatrixColumn(world,1).normalize().sub(up).multiplyScalar(limit*1.25)
      frame.setFromMatrix4(inverse)
      for(const guide of guides){
        guide.step(world,gravity,dt,k,limit,reset)
        guide.local.applyMatrix3(frame)
      }
      const gain=reset||changed?1:1-Math.exp(-26*dt)
      for(let i=0;i<strands.length;i++)solve(strands[i],corrections[i],gain)
      previous.copy(origin);last=timeSeconds;nearby=near
      dirty()
    },
    dispose(){
      if(closed)return
      closed=true
      geometry.boundingSphere!.radius=radius
      position.array.set(positions);normal.array.set(normals)
      dirty()
    }
  }
}
