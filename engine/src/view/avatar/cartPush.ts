// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import type {Vec} from '../../content/schema'
import {clamp} from '../../kernel/math'
import type {AvatarFrame} from '../avatar'
import {anatomy as size} from './identity'

export type CartContact={centre:Vec;rear:Vec;orientation:[number,number,number,number];spacing:number;radius:number;progress:number}
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}

/** The walking solver keeps the feet. Both hands follow a rigid rail
 * attached to the displayed chassis, never the swivelling front forks. */
export class CartPush{
  private centre=new Vector3()
  private lateral=new Vector3()
  private rear=new Vector3()
  private inside=[0,0]
  private front=new Vector3()
  private top=new Vector3()
  private target=new Vector3()
  private aim=new Vector3()
  private elbow=new Vector3()
  private hub=new Vector3()
  private trial=new Vector3()
  private back=new Vector3()
  private rotation=new Quaternion()
  private progress=0
  private spacing=0
  weight=0
  radius=0
  lean=0
  advance(f:AvatarFrame,dt:number){
    const {cart}=f
    if(cart){
      this.progress=clamp(cart.progress)
      this.centre.fromArray(cart.centre)
      this.rear.fromArray(cart.rear)
      this.rotation.fromArray(cart.orientation)
      this.lateral.set(1,0,0).applyQuaternion(this.rotation)
      this.front.set(0,0,-1).applyQuaternion(this.rotation)
      this.top.set(0,1,0).applyQuaternion(this.rotation)
      this.radius=cart.radius;this.spacing=cart.spacing
    }else if(this.progress){
      this.progress=f.action!=='free'||f.flight||f.line||f.righting||f.ground?.motion?.reset?0:Math.max(0,this.progress-5.5*dt)
    }
    this.weight=smooth(this.progress)
    if(!this.weight){this.inside.fill(0);return}
    // Load the bar on acceleration and when it sits below waist height.
    // Leave room for a bent elbow as either shoulder swings back.
    this.lean=-.20-.054*clamp(f.speed/2.4)-.048*clamp((f.acceleration??0)/3,-1,1)
      +.61*clamp(this.centre.z+.388,-.2,.2)
  }

  // In a turn the leading toe can sweep through the rear fork. Fit
  // the approach to the actual caster lane before probing the ground.
  clearFoot(s:number,ankle:Vector3,heading:number,pitch:number,phase:number,dt:number){
    const c=Math.cos(pitch),sn=Math.sin(pitch),toe=.235*c+.096*sn
    const at=this.target.copy(ankle).sub(this.centre)
    at.x-=Math.sin(heading)*toe;at.z-=Math.cos(heading)*toe
    at.y+=.235*sn-.096*c
    const x=at.dot(this.lateral),width=Math.abs(x)-this.rear.x
    const travel=at.dot(this.front)+this.rear.z
    const load=smooth((travel+.178)/.168)*smooth((.105-width)/.032)
    // The outside of a wide turn passes behind the wheel. For a
    // shallow turn plant inside, then keep the planted patch through
    // the roll onto the ball of the foot.
    const turn=smooth((width+.011)/.065)
    const shift=load*(1-smooth((turn-.49)/.51))*Math.max(0,width+.076)
    const i=s<0?0:1,cycle=(phase+.5*i)%1
    const rate=.052+1.53*smooth((cycle-.27)/.25)
    const hold=Math.max(0,this.inside[i]-rate*dt)
    this.inside[i]=Math.max(hold,s*x>0?shift:0)
    ankle.x-=s*this.weight*this.inside[i]
    ankle.z+=this.weight*load*turn*Math.max(0,travel+.024)
  }

  // A downhill cart puts the grip farther forward and lower at once.
  // Fit the shoulder arc to the real rail before solving either arm.
  bend(rest:number,hip:Vector3){
    if(!this.weight)return rest
    let lean=.86*this.lean+.14*rest
    const torso=Math.hypot(size.spine,size.shoulderZ)
    for(const side of [-1,1]){
      const d=this.wrist(side).sub(hip)
      const lateral=side*size.shoulder-d.x
      const span=Math.hypot(d.y,d.z)
      const limit=(size.arm+size.sleeve-.042)**2-lateral*lateral
      const angle=Math.acos(clamp((torso*torso+span*span-limit)/(2*torso*Math.max(.001,span)),-1,1))
      lean=Math.min(lean,angle-Math.atan2(-d.z,d.y)-Math.atan2(size.shoulderZ,size.spine))
    }
    return rest+this.weight*(clamp(lean,-.74,.06)-rest)
  }

  private wrist(side:number){
    const {front,top,lateral}=this
    this.aim.copy(front).addScaledVector(top,-.36).normalize()
    return this.target.copy(this.centre).addScaledVector(lateral,side*this.spacing)
      .addScaledVector(this.aim,-.071).addScaledVector(top,this.radius+.0084).addScaledVector(front,.0038)
  }

  // Roll the entire grasp around the crossbar. With a neutral wrist the
  // elbow is a fixed offset from the bar. In the plane perpendicular to
  // it the elbow and shoulder form two circles, not a fixed palm pitch.
  private grip(s:number,shoulder:Vector3){
    const {top,lateral,front}=this
    const hub=this.hub.copy(this.centre).addScaledVector(lateral,s*this.spacing)
    const target=this.wrist(s).sub(hub)
    const elbow=this.trial.copy(target).addScaledVector(this.aim,-size.sleeve)
    const reach=this.back.copy(shoulder).sub(hub)
    const x=reach.dot(lateral),y=reach.dot(top),z=reach.dot(front)
    const d=Math.hypot(y,z),r=elbow.length()
    const arc=Math.acos(clamp((r*r+d*d+x*x-size.arm**2)/(2*r*Math.max(.001,d)),-1,1))
    const turn=Math.atan2(z,y)-arc-Math.atan2(elbow.dot(front),elbow.dot(top))
    // A soft stop keeps the hand from rolling under the rail on steep
    // slopes. Keep both the thumb and fingertips on the same cylinder.
    const roll=-.36*Math.tanh(turn/.36)
    this.aim.applyAxisAngle(lateral,roll)
    return target.applyAxisAngle(lateral,roll).add(hub)
  }

  arm(s:number,shoulder:Vector3,wrist:Vector3,aim:Vector3,right:Vector3,pole:Vector3){
    const progress=smooth((this.progress-(s<0?.075:0))/.925)
    const {top,lateral}=this,target=this.grip(s,shoulder)
    this.back.copy(top).multiplyScalar(s).addScaledVector(lateral,.092)
    this.back.projectOnPlane(this.aim).normalize()
    const arc=Math.sin(Math.PI*progress)
    wrist.lerp(target,progress)
    wrist.y+=.091*arc
    wrist.x+=s*.039*arc
    aim.lerp(this.aim,progress).normalize()
    right.lerp(this.back,progress)
    // The closest elbow to the axis of the palm is the projection of
    // wrist - aim * forearmLength on the elbow circle. chain() projects
    // this pole for us. Leave a little outward rotation around the rail.
    pole.lerp(this.elbow.copy(this.aim).negate().addScaledVector(lateral,s*.157),progress)
    return smooth((progress-.46)/.54)
  }
}
