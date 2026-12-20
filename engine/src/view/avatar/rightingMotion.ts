// SPDX-License-Identifier: MIT
import {Vector3,type Group} from 'three'
import {clamp} from '../../kernel/math'
import type {Righting} from './righting'

const ease=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const pi=Math.PI
const stepLength=.216

/** The wheels stay in the world simulation. The low-side hand follows
 * the physical bar, the other hand the saddle. A short step consumes
 * actual root travel, so a blocked lift cannot make the feet march. */
export class RightingMotion{
  private start=new Vector3()
  private to=new Vector3()
  private axis=new Vector3()
  private direction=new Vector3()
  private normal=new Vector3()
  private wrist=new Vector3()
  private pole=new Vector3()
  private barHeight=0
  private distance=0
  private active=false
  weight=0
  squat=0
  lean=0
  twist=0
  roll=0
  look=0

  advance(r:Righting|undefined,root:Group){
    if(!r){
      this.active=false
      this.weight=this.squat=this.lean=this.twist=this.roll=this.look=0
      return
    }
    const bar=r.barSide>0?r.right:r.left,seat=r.barSide>0?r.left:r.right
    if(!this.active||r.progress===0)this.start.copy(root.position)
    this.active=true
    this.distance=clamp(this.to.copy(this.start).sub(root.position)
      .applyAxisAngle(this.axis.set(0,1,0),-root.rotation.y).z,0,1.5)
    const k=this.weight=ease(r.contact)
    const h=this.barHeight=bar[1]
    const level=.57*h+.43*seat[1]
    const low=clamp((1-level)/.87)
    const far=clamp((-Math.min(bar[2],seat[2])-.46)/.34)
    this.squat=k*(.19+.77*low)
    this.lean=-.219-.819*low-.19*far
    this.twist=clamp((r.left[2]-r.right[2])*1.64,-.36,.36)
    this.roll=clamp((r.right[1]-r.left[1])*.54,-.19,.19)
    this.look=-.424-.54*low
  }

  pelvis(r:Righting,p:Vector3){
    const change=Math.sin(pi*this.distance/stepLength)
    p.x+=this.weight*r.barSide*(.021*change-.014)
    p.z+=.024*this.squat-.031*this.weight
  }

  foot(r:Righting,s:number,at:Vector3,ankle:number,pitch:number,heading:number){
    const near=s===r.barSide
    const offset=near?stepLength:0,cycle=2*stepLength
    const travel=this.distance+offset
    const count=Math.floor(travel/cycle)
    // Give both soles time to accept the load before the next push.
    // This also keeps a single real support point across a tick boundary.
    const u=clamp(((travel-count*cycle)/stepLength-.06)/.88)
    const shift=cycle*(count+ease(u)-(near?1:0))
    const height=Math.sin(pi*u)*.064
    // Set the rear foot first on approach. Release in reverse order,
    // one foot staying planted while the other recovers its normal width.
    const take=ease((r.contact-(near?.36:0))/.36)
    const adjust=Math.sin(pi*take)*.036
    at.lerp(this.to.set(s*.176,ankle+height,(near?-.104:.104)+this.distance-shift),take)
    at.y+=adjust
    return {pitch:pitch*(1-take)-height*.87*take,
      heading:heading*(1-take)-s*.127*take}
  }

  hand(r:Righting,s:number,shoulder:Vector3,wrist:Vector3,aim:Vector3,right:Vector3,pole:Vector3){
    const bar=r.barSide===s,target=s<0?r.left:r.right
    const t=ease((r.contact-(bar?.04:.11))/.85)
    const grip=this.wrist.fromArray(target)
    if(!t)return 0
    const direction=this.direction,normal=this.normal
    if(bar){
      // Thumb toward the stem. The low grip changes from almost vertical
      // against the ground to a horizontal crossbar as the tyres take load.
      const up=clamp((this.barHeight-.068)/.923)
      const vertical=Math.sqrt(1-up*up)
      const axis=r.stem?this.axis.fromArray(r.stem):this.axis.set(s*r.axis[2]*up,vertical,-s*r.axis[0]*up).normalize()
      direction.copy(grip).sub(shoulder).add(this.to.set(-s*.183,.185*(1-up)-.118*up,-.061)).projectOnPlane(axis)
      if(direction.lengthSq()<.001)direction.set(-s*.41,-.91,-.065).projectOnPlane(axis)
      direction.normalize()
      normal.crossVectors(direction,axis).normalize()
      grip.addScaledVector(direction,-.072).addScaledVector(normal,.037*s)
    }else{
      direction.set(-s*.16,-.226,-1).normalize()
      normal.set(s*.091,s,.008).projectOnPlane(direction).normalize()
      grip.addScaledVector(direction,-.086).addScaledVector(normal,s*.022)
    }
    wrist.lerp(grip,t)
    wrist.y+=.047*Math.sin(pi*t)
    pole.lerp(this.pole.set(.832*s,-.582,.394),t)
    if(bar)pole.lerp(this.pole.set(.86*s,1.06,-.46),ease((this.barHeight-.55)/.42)*t)
    aim.lerp(direction,t).normalize()
    right.lerp(normal,t).normalize()
    return t
  }
}
