// SPDX-License-Identifier: MIT
import {Euler,Quaternion,Vector3,type Bone} from 'three'
import type {AvatarFrame} from '../avatar'
import {tapLift} from '../handsetTouch'

function smooth(x:number,a:number,b:number){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
function rise(u:number){
  const x=Math.max(0,Math.min(1,u)),a=Math.min(x,1-x)
  const t=a<.18?a*a/.36:a-.09
  return x<.5?t/.82:1-t/.82
}
const point=new Quaternion(.430861,.323046,.808925,-.235884).normalize()
const passing=new Quaternion().setFromEuler(new Euler(.26,1.13,1.43,'YXZ'))

/** Solve the right index against the device already attached to the
 * left wrist. All coordinates are actor-local and all time is explicit. */
export class ScreenTap{
  enabled=true
  readonly curl=.072
  private readonly goal=new Vector3()
  private readonly across=new Vector3()
  private readonly q=new Quaternion()
  private readonly palm=new Quaternion()
  constructor(private readonly screen:Bone){}

  reach(f:AvatarFrame,reading:number,shoulder:Vector3,wrist:Vector3,pole:Vector3,hand:Quaternion,length:number){
    const tap=f.handsetTap
    if(!this.enabled||!tap||f.held||f.carry||f.ride||f.transfer||f.line||f.badminton||f.release||
      f.action==='carry'||f.action==='ride'||f.water?.swimming||(!f.grounded&&!f.sitting))return 0
    const {phase:t,from,retract}=tap,at=retract?.at??t
    const travel=from?rise(at/.346):1
    const x=from?from.x+(tap.x-from.x)*travel:tap.x
    const y=from?from.y+(tap.y-from.y)*travel:tap.y
    if(!Number.isFinite(x+y+t)||x<0||x>1||y<0||y>1)return 0
    const raising=rise(tapLift(tap))*smooth(reading,.49,.661)
    if(!raising)return 0
    // On an interruption the target stays put, but the fingertip must
    // unload before the wrist travels sideways past the frame.
    const liftOff=retract?smooth(t-retract.exit,0,.104):0
    const press=smooth(at,.346,.47)*(1-smooth(at,.55,.677))*smooth(reading,.83,.985)*(1-liftOff)
    const {position,quaternion}=this.screen
    // The UI can report points on the rectangular texture outside the
    // rounded glass, or under the thumb pad along the upper left edge.
    // Move only those points inwards, by less than 3.3 mm.
    let px=(x-.5)*.0678,py=(.5-y)*.1451
    const dx=Math.max(0,Math.abs(px)-.0261),dy=Math.max(0,Math.abs(py)-.06475)
    const radius=Math.hypot(dx,dy)
    if(radius>.0078){
      px-=Math.sign(px)*dx*(1-.0078/radius)
      py-=Math.sign(py)*dy*(1-.0078/radius)
    }
    px=Math.max(px,-.0339+.0032*smooth(py,.021,.028)*(1-smooth(py,.041,.047)))
    // The extended index reaches (-101.33,95.58,-101.45) mm from the wrist.
    // Leave the adjacent middle finger above the glass by rolling the palm.
    const goal=this.goal.set(px+.10133,py-.09558,.10679+.021*(1-press))
      .applyQuaternion(quaternion).add(position)
    const u=raising*(1-smooth(shoulder.distanceTo(goal),length-.045,length-.002))
    if(!u)return 0
    const fan=Math.sin(Math.PI*u)
    wrist.lerp(goal,u)
    wrist.x+=.102*fan
    wrist.z-=.122*fan*(1-smooth(u,.24,.94))
    wrist.y+=.025*fan*smooth(u,.32,.78)
    this.q.multiplyQuaternions(quaternion,point)
    this.palm.slerpQuaternions(passing,this.q,u)
    hand.slerp(passing,u).slerp(this.palm,u)
    pole.lerp(this.across.set(.64,-1,.45).applyQuaternion(quaternion),u)
    return u
  }
}
