// SPDX-License-Identifier: MIT
import {Mesh,Quaternion,Vector3 as V,type Object3D,type BufferGeometry} from 'three'
import type {Point} from './geometry'
import type {AvatarFrame} from '../avatar'
import {aperture,type Aperture} from './sideEntry'

type Transfer=NonNullable<AvatarFrame['transfer']>
type Upright={x:number;z:number;bottom:number;top:number}
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(x,b))
const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}
const up=new V(0,1,0)
const posts=new WeakMap<BufferGeometry,Upright[]>()

/** A post must have a small closed, upright section. Bounding-box edges
 * of a door or an arbitrary point above the step are not handholds. */
function uprights(g:BufferGeometry){
  const known=posts.get(g)
  if(known)return known
  const p=g.attributes.position,ix=g.index
  const groups:{x:number[];z:number[];bottom:number;top:number}[]=[]
  if(p&&ix)for(let j=0;j<ix.count;j++){
    const a=ix.getX(j),b=ix.getX(j%3===2?j-2:j+1)
    const y=p.getY(a),h=p.getY(b),x=p.getX(a),z=p.getZ(a)
    if(Math.abs(h-y)<.72||Math.hypot(x-p.getX(b),z-p.getZ(b))>.003)continue
    const bottom=Math.min(y,h),top=Math.max(y,h)
    const column=groups.find(r=>Math.abs(r.bottom-bottom)<.004&&Math.abs(r.top-top)<.004
      &&Math.abs(r.x[0]-x)<.095&&Math.abs(r.z[0]-z)<.095)
    if(column){column.x.push(x);column.z.push(z)}
    else groups.push({bottom,top,x:[x],z:[z]})
  }
  const found:Upright[]=[]
  for(const r of groups){
    const l=Math.min(...r.x),h=Math.max(...r.x),f=Math.min(...r.z),b=Math.max(...r.z)
    if(r.x.length>=4&&h-l>.014&&b-f>.014&&h-l<.095&&b-f<.095){
      found.push({x:(l+h)/2,z:(f+b)/2,bottom:r.bottom,top:r.top})
    }
  }
  posts.set(g,found)
  return found
}

export type Doorway={rotation:Quaternion;seat:V;front?:V;rear?:V;opening?:Aperture}

/** All targets, including the rail and the steering wheel, share one
 * vehicle-to-actor transform through a turn or a sloping road. */
export function entryFrame(mesh:Object3D,inverse:Quaternion,seat:Point,steps:Point[],side:number,to:(p:V)=>Point,
  gate?:Parameters<typeof aperture>[3]):Doorway{
  const pose:Doorway={rotation:inverse.clone().multiply(mesh.quaternion),seat:new V(...to(new V(...seat)))}
  if(gate&&steps.length<2){
    pose.opening=aperture(mesh,seat,side,gate,to)
    return pose
  }
  const first=steps[0],last=steps.at(-1)
  if(!first||!last)return pose
  const shell=mesh.getObjectByProperty('name','body')
  if(!(shell instanceof Mesh)||shell.userData.ws_part!=='body')return pose
  for(const r of uprights(shell.geometry)){
    const base=new V(r.x,0,r.z).applyMatrix4(shell.matrix)
    const depth=base.x*side,along=base.z-first[2]
    if(depth<Math.abs(last[0])-.17||depth>Math.abs(first[0])+.12
      ||Math.abs(along)<.274||Math.abs(along)>.57)continue
    const h=clamp(1.26+.35*last[1],r.bottom+.108,r.top-.11)
    if(h<1.08||h>1.76)continue
    const key=along<0?'front':'rear'
    pose[key]=new V(...to(new V(r.x,h,r.z).applyMatrix4(shell.matrix)))
  }
  return pose
}

type Placement={p:V;pitch:number;yaw:number}
/**
 * The transfer owns time and root translation. These contacts are a
 * reversible function of its stage, with no dependence on frame rate.
 * Each tread bears alternating weight. Wide aisles get extra deck steps.
 */
export class Boarding {
  readonly back:V
  readonly outward:V
  readonly vertical:V
  readonly seat:V
  readonly yaw:number
  readonly turn:number
  readonly width:number
  readonly settle:number
  readonly stepTime:number
  private placements:{p:V;yaw:number}[]=[]
  private readonly travel:number
  private readonly total:number
  private readonly stage:number
  private readonly corridor:V

  constructor(readonly door:Doorway,steps:Point[],readonly transfer:Transfer,readonly side:number){
    const q=door.rotation,stage=this.stage=transfer.stage
    this.outward=new V(side,0,0).applyQuaternion(q)
    this.vertical=up.clone().applyQuaternion(q)
    this.back=new V(0,0,1).applyQuaternion(q)
    this.yaw=Math.atan2(this.back.x,this.back.z)
    this.seat=door.seat
    const via=new V(...transfer.via)
    this.corridor=via.clone()
    const top=steps.at(-1)
    const deck=top?new V(...top):this.seat.clone().addScaledVector(this.vertical,-.436)
    const distance=deck.clone().sub(this.seat).dot(this.outward)
    this.width=clamp((distance-.53)/.84)
    const walk=Math.max(0,Math.ceil((distance-.55)/.48))
    // Let the leg nearer the seat go to the far pedal first.
    this.total=2*Math.ceil((steps.length+walk)/2)
    this.travel=this.total?(.545+.157*clamp((this.total-2)/2)):0
    this.stepTime=this.travel/Math.max(this.total,1)
    this.turn=ease((stage-.323-.14*this.width)/.477)
    this.settle=ease((stage-.623)/.344)
    const start=deck.clone().sub(this.seat).dot(this.back)
    for(let i=0;i<this.total;i++){
      const front=i%2===1
      const inward=side*Math.PI/2
      if(i<steps.length){
        const t=i/Math.max(1,steps.length-1)
        const last=i+2===this.total
        const u=last?1:t*t*(1-this.width)
        const p=new V(...steps[i])
          .addScaledVector(this.outward,last?-.089:i===0?.111:.151-.064*t*t+.007*Math.sin(Math.PI*t))
          .addScaledVector(this.back,(front?-.139:.094)-.229*u)
        this.placements.push({p,yaw:inward*(1-.178*t*t-.823*u)})
      }else{
        const u=(i+1-steps.length)/(this.total-steps.length)
        const last=i>=this.total-2
        const p=deck.clone()
          .addScaledVector(this.outward,last?(front?.513:.368)-distance:(.404-distance)*u)
          .addScaledVector(this.back,last?(front?-.247:-.291)-start:(front?-.192:.098)+u*(-.205-start))
        this.placements.push({p,yaw:last?0:inward*(1-.721*u)})
      }
    }
  }

  spine(pelvis:V,nominal:number){
    let y=nominal-.048*Math.sin(this.stage*Math.PI),height=0
    const origin=this.corridor
    for(let i=0;i<this.placements.length;i++){
      const h=this.placements[i].p.clone().sub(origin).dot(this.vertical)
      y+=(h-height)*ease((this.stage/this.stepTime-i-.79)/1.46)
      height=h
    }
    const swing=this.total?Math.sin(Math.PI*(this.stage/this.stepTime-.56)):0
    const offset=.032*swing*(1-this.settle)*ease(this.stage/.14)
    const walk=origin.clone().lerp(this.seat,ease(this.stage))
    const level=walk.clone().sub(origin).dot(this.vertical)
    const face=ease((this.stage-.322-.064*this.width)/.238)
    // Carry the pelvis across a wide deck with the leading foot.
    // Letting that leg hit full extension first causes a sharp dip.
    const cross=this.width*ease((this.stage-.427)/.141)*(1-ease((this.stage-.565)/.129))
    walk.addScaledVector(this.outward,-.106*cross)
    const align=origin.clone().sub(this.seat).dot(this.back)*(1-ease(this.stage))*ease(this.stage/.37)
    walk.addScaledVector(this.vertical,y-level).addScaledVector(this.back,offset-.037*Math.sin(this.stage*Math.PI)-.146*face-align)
    const driver=this.seat.clone().addScaledVector(this.vertical,.108).addScaledVector(this.back,-.008)
    pelvis.copy(walk.lerp(driver,this.settle))
  }

  body(){
    const twist=this.yaw+this.side*Math.PI*.5*(1-this.turn)
    return Math.atan2(Math.sin(twist),Math.cos(twist))*ease(this.stage/.179)
  }

  knee(s:number){
    const tuck=ease((this.stage-.256-.133*this.width)/.183)*(1-ease((this.stage-.627)/.174))
    const opening=.146*ease(this.stage/.128)*(1-ease((this.stage-.217)/.172))
    return this.body()-this.side*(s===this.side?.117:.572)*tuck-s*opening
  }

  foot(s:number,rest:V,height:number):Placement{
    const at=this.stage
    const lead=s!==this.side
    const from=this.corridor.clone().addScaledVector(this.back,lead?.126:-.126)
      .addScaledVector(this.vertical,height)
    const firstYaw=this.side*Math.PI/2
    let yaw=firstYaw,pitch=0
    let previous=0
    const hop=(target:V,angle:number,begin:number,end:number,rise:number,crossing=false)=>{
      const t=clamp((at-begin)/(end-begin))
      const distance=target.clone().sub(from).dot(this.vertical)
      const travel=ease(rise>.11?(t-.202)/.798:t)
      const elevation=ease(rise>.11?t/.651:t)
      const lift=Math.sin(Math.PI*t)
      const back=crossing?target.clone().sub(from).dot(this.back):0
      from.lerp(target,travel).addScaledVector(this.vertical,
        distance*(elevation-travel)+lift*lift*(.064+.18*Math.max(0,rise)))
      const pivot=ease(crossing?(t-.353)/.647:t)
      if(crossing)from.addScaledVector(this.back,back*(pivot-travel))
      yaw+=(angle-yaw)*pivot
      pitch+=.118*Math.sin(Math.PI*2*t)*lift+.21*clamp((rise-.131)/.104)*Math.sin(Math.PI*clamp(t/.668))**2
    }
    for(let i=lead?0:1;i<this.placements.length;i+=2){
      const p=this.placements[i],end=(i+1)*this.stepTime
      const h=p.p.clone().sub(this.corridor).dot(this.vertical)
      hop(p.p.clone().addScaledVector(this.vertical,height+.003),p.yaw,
        Math.max(0,end-this.stepTime*1.057),end,h-previous,i>2&&i+2===this.total)
      previous=h
    }
    const land=lead?.852:.989
    const start=lead?Math.min(this.travel-.037,.64):.786
    hop(rest,0,Math.max(.13,start),land,0)
    return {p:from,yaw:this.yaw+yaw,pitch}
  }

  /** One hand steadies the climb, the other balances the turn. Reach
   * around the near corner of the jamb, keeping the elbow below it. */
  hand(s:number,shoulder:V,wrist:V,aim:V,right:V,pole:V){
    const orientation=new Quaternion().setFromAxisAngle(up,this.body())
    const rise=ease(this.stage/.24)
    const bend=rise*(.82+.18*Math.sin(this.stage*Math.PI*4))
    wrist.sub(shoulder).lerp(new V(.061*s,-.449,-.252),bend).applyQuaternion(orientation).add(shoulder)
    right.applyQuaternion(orientation)
    aim.lerp(new V(0,-.674,-.739),bend).normalize().applyQuaternion(orientation)
    pole.lerp(new V(.23*s,-.62,.83),bend).applyQuaternion(orientation)
    const front=s===this.side,rail=front?this.door.front:this.door.rear
    if(!rail||!front&&this.door.front)return 0
    const sign=front?1:-1
    const hold=rail.clone().addScaledVector(this.outward,.088).addScaledVector(this.back,sign*.058)
    const reach=hold.distanceTo(shoulder)
    const near=1-ease((reach-.572)/.213)
    const letGo=ease((this.stage-.471+.193*this.width)/.216)
    const touch=ease((this.stage-.005)/.222)*(1-letGo)*near
    // Unhook curled fingertips before sliding the hand past the post.
    const unhook=Math.sqrt(touch*(1-touch))
    wrist.lerp(hold,touch).addScaledVector(this.back,sign*.57*touch*(1-touch))
      .addScaledVector(this.outward,(.091+.105*ease((this.stage-.24)/.057))*unhook)
    const edge=wrist.clone().sub(rail)
    const pass=ease((.196-Math.abs(edge.dot(this.outward)))/.133)*ease((letGo-.286)/.417)
    wrist.addScaledVector(this.back,sign*pass*Math.max(0,.187-sign*edge.dot(this.back)))
    aim.lerp(this.outward.clone().multiplyScalar(.249).addScaledVector(this.back,-.969*sign),touch).normalize()
    right.lerp(this.outward.clone().multiplyScalar(s*.969).addScaledVector(this.back,.249*s*sign),touch).normalize()
    pole.lerp(this.vertical.clone().negate().addScaledVector(this.outward,.807).addScaledVector(this.back,.138*sign),touch)
    return touch
  }
}
