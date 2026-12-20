// SPDX-License-Identifier: MIT
import type {AvatarFrame} from '../avatar'
import {Quaternion,Vector3} from 'three'

const clamp=(x:number)=>Math.max(0,Math.min(x,1))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))

/** The ball has its own integration and may glance off another body.
 * Use its measured position at contact. Between contacts the wrist remains
 * near the waist, recovers upwards and waits for the rebound. */
export class Bounce {
  private readonly tangent=new Vector3()
  private readonly normal=new Vector3()
  private readonly guard=new Vector3()
  private readonly turn=new Quaternion()
  private readonly pass=new Quaternion()
  private left=0
  private right=0
  private top=0
  private airborne=0
  private low=0
  private lastSide=0
  private passing=0
  private withdraw=0
  weight=0
  stroke=0
  dip=0

  advance(f:AvatarFrame,dt:number,initial:boolean){
    const d=f.action==='carry'&&f.held?.round&&f.carry?f.dribble:null
    const step=initial||!f.carry?1:dt*8.6
    const side=d?.side
    if(!d){this.passing=0;this.lastSide=0}
    else{
      if(this.lastSide&&this.lastSide!==side&&this.weight>.6){
        this.passing=this.lastSide
        this.withdraw=0
      }
      this.lastSide=d.side
      if(this.passing&&(this.withdraw>0||f.carry![0]*this.passing<.037||d.phase>.057)){
        this.withdraw=clamp(this.withdraw+step)
        if(this.withdraw===1)this.passing=0
      }
    }
    this.left=clamp(this.left+(side===-1?step:-step))
    this.right=clamp(this.right+(side===1?step:-step))
    this.weight=clamp(this.weight+(d?step:-step))
    if(!d)return
    this.low=clamp(f.crouch??0)
    const pace=clamp(Math.hypot(f.speed,f.strafe)/4.7)
    this.top=.91-.39*this.low-.07*pace*(1-this.low)
    this.airborne=1-smooth((d.phase-.684)/.126)
    this.stroke=smooth((d.phase+.012)/.207)*(1-smooth((d.phase-.294)/.488))
    // A low return needs room at the hip *before* it reaches the hand.
    // The rigid body still sets the exact contact height. The arc here
    // predicts only how much reserve the torso needs to reach down.
    const rise=clamp((d.phase-.43)/.38),radius=f.held!.halfWidth
    const expected=radius+(this.top-.126-radius)*rise*(1.72-.72*rise)
    this.dip=smooth((expected-f.carry![1]-.026)/.179)*smooth((d.phase-.51)/.16)
  }

  /** Outward face normal through the metacarpals, followed by the finger
   * tangent. Resolve the hand on the sphere after blending those axes. */
  palm(s:number,centre:Vector3,aim:Vector3,right:Vector3){
    if(!this.weight)return
    if(this.passing===s)centre.x=s*Math.max(-.017,s*centre.x)
    const share=s<0?this.left:this.right
    // Interpolate the palm plane around the ball, never through its
    // centre. A Cartesian lerp spins fastest at the halfway point.
    const touch=.77*share+.23*smooth(share)
    const down=this.stroke
    const limit=this.top-.147-(.109-.046*this.low)*down
    const dist=limit-centre.y
    centre.y+=touch*this.airborne*.5*(dist+Math.hypot(dist,.013))
    const normal=this.normal.set(.181,s*(1-.16*down),s*(.093-.55*down)).normalize()
    this.pass.setFromUnitVectors(right,normal)
    right.applyQuaternion(this.turn.identity().slerp(this.pass,touch)).normalize()
    aim.lerp(this.tangent.set(-s*.13,.038,-1),touch).projectOnPlane(right).normalize()
  }

  free(s:number,shoulder:Vector3,wrist:Vector3,aim:Vector3,right:Vector3,pole:Vector3){
    if(!this.weight)return
    const side=s<0?this.left:this.right
    // The outgoing palm still owns the near half until the rigid centre
    // crosses the body. Let it peel away there, rather than chasing the
    // ball to the opposite hip or dropping both contacts mid-transfer.
    const guard=smooth(s===this.passing?this.withdraw:this.weight-side)
    // Keep the non-dribbling hand open, clear of the thigh and ready
    // to collect. It never follows a ball all the way down to the floor.
    const point=this.guard.set(s*.334,shoulder.y-.244-.033*this.stroke,-.296+.041*this.stroke)
    wrist.lerp(point,guard)
    aim.lerp(this.tangent.set(-s*.37,-.24,-.89),guard).normalize()
    right.lerp(this.normal.set(1,-s*.25,s*.18),guard).normalize()
    pole.lerp(point.set(s*.773,-.79,.718),smooth(this.weight))
  }
}
