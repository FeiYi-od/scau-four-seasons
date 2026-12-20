// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'

const ease=(x:number)=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t)}

/** The knee has one hinge, even when hip and ankle face across a door.
 * Derive that axis from the solved bend, in actor space. Blend in the
 * shoe's transverse axis as the leg straightens and the pole loses leverage.
 * The anchors and lengths belong to the contact solver, never the costume. */
export class LegFrame{
  private readonly right=new Vector3()
  private readonly axis=new Vector3()
  private readonly side=new Vector3()
  private readonly ankle=new Quaternion()

  lateral(axis:Vector3,pole:Vector3,across:number,shoe:Quaternion){
    const right=this.right.crossVectors(axis,pole).normalize()
    const bend=ease((across-.018)/.146)
    if(bend===1)return right
    const side=this.side.set(1,0,0).applyQuaternion(shoe).projectOnPlane(axis)
    const n=side.length()
    if(n<.001)return right
    side.divideScalar(n)
    const angle=Math.atan2(axis.dot(this.axis.crossVectors(right,side)),right.dot(side))
    return right.applyAxisAngle(axis,angle*(1-bend)*ease(n/.44))
  }

  /** A free instep trails the shin. Ease into the angular limit before the
   * sole regains a contact. Never rotate planted feet or a pedal constraint. */
  trail(shin:Quaternion,shoe:Quaternion,weight:number){
    if(weight<=0)return
    const angle=shin.angleTo(shoe)
    if(angle<=.36)return
    const range=.36+.16*Math.tanh((angle-.36)/.16)
    shoe.slerp(this.ankle.copy(shin),weight*(1-range/angle))
  }
}
