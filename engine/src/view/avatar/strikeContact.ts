// SPDX-License-Identifier: MIT
import {SkinnedMesh,Vector3,type Group} from 'three'
import {ContactSurface} from './contactSurface'
import type {Vec} from '../../content/schema'
import {clamp,forward} from '../../kernel/math'
import type {TravelState} from '../../kernel/protocol'
import type {MeleeState} from '../../systems/melee'
import {CONTACT_TICKS,meleeDuration,strikePose,strikeRadius,toWorld} from '../../systems/strike'
import type {RigTarget} from '../ragdoll'

/** A confirmed hit already has a target, time and swept position in the
 * simulation. Fit the last centimetres of IK to the actual dressed skin at
 * that spot. Never select another person or turn a miss into a hit. */
export class StrikeContact{
  private surface=new ContactSurface()
  private start=-1
  private swing?:MeleeState
  private spot?:Vector3
  private tmp=new Vector3()
  point(s:TravelState,root:Group,getRig:(id:string)=>RigTarget|undefined):Vec|undefined{
    const m=s.melee
    if(!m?.aim||m.stop===undefined||!s.social)return
    const on=m.start+Math.ceil(m.stop)
    if(s.tick<on||s.tick-on>CONTACT_TICKS+(m.kind==='kick'?13:8))return
    if(this.start!==on||this.swing!==m){
      this.start=on;this.swing=m;this.spot=undefined
      const id=Object.keys(s.social.people).find(id=>s.social!.people[id].impact?.at===on)
      const target=id&&getRig(id)
      if(!target||s.tick-on>CONTACT_TICKS)return
      const mesh=target.rig.hip.parent
      if(!(mesh instanceof SkinnedMesh))return
      target.root.updateMatrixWorld(true)
      const at=strikePose({...m,phase:m.stop/meleeDuration(m.kind)}).point
      const origin=toWorld(s.actor.p,m.aim.yaw,at)
      const dir=new Vector3(...forward(m.aim.yaw))
      const radius=strikeRadius(m.kind),from=new Vector3(...origin)
      const distance=this.surface.distance(mesh,from.clone().addScaledVector(dir,-.12),dir,.12+radius+.09)
      if(distance===undefined)return
      // Measure once. The held pose is relative to the world, so the hand
      // does not follow the root through a shirt after a running punch.
      // A flexed knee can be ahead of the standing shin profile. It can
      // stop a boot early, without granting any extra forward reach.
      const shin=m.kind==='kick'&&at[1]<.68
      const inset=m.kind==='kick'?(shin?.006:.011):.005
      const adjustment=clamp(distance-.12-radius+inset,shin?-.106:-.065,.085)
      this.spot=from.addScaledVector(dir,adjustment)
    }
    if(!this.spot)return
    return this.tmp.copy(this.spot).sub(root.position).applyQuaternion(root.quaternion.clone().invert()).toArray() as Vec
  }
}
