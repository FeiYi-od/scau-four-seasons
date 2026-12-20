// SPDX-License-Identifier: MIT
import {Quaternion,Vector3,Vector4,type Bone} from 'three'
import {gestureLength,liveGestures,socialGestures,type Gesture} from './avatar/socialGestures'
import {anatomy as size,type BodyRig} from './avatar/identity'
import {clamp,wave} from '../kernel/math'

const sides=['L','R'] as const
function release(t:number){
  const u=clamp(t)
  return 1-u*u*(3-2*u)
}

/** A fresh line may arrive with a palm still raised. Blend rotations, then
 * rebuild the arm chains. Interpolating wrist positions would shrink limbs.
 * Only a speaker whose take was actually interrupted needs this storage. */
function interrupted(rig:BodyRig){
  const expression=new Vector4()
  const joints:(keyof BodyRig)[]=['spine','thorax']
  for(const k of sides)joints.push(`arm${k}`,`sleeve${k}`,`hand${k}`,`fingers${k}`,`tips${k}`)
  const poses=joints.map(j=>({bone:rig[j],q:new Quaternion(),p:new Vector3()}))
  const after=(dst:Bone,b:Bone,length:number)=>dst.position.set(0,-length,0).applyQuaternion(b.quaternion).add(b.position)
  const hinge=(dst:Bone,a:Bone,b:Bone)=>{
    dst.position.copy(b.position)
    dst.quaternion.slerpQuaternions(a.quaternion,b.quaternion,.5)
  }
  return {
    take(){
      for(const {bone,q,p} of poses){q.copy(bone.quaternion);p.copy(bone.position)}
      expression.copy(rig.head.userData.expression)
    },
    mix(keep:number,lip:number){
      rig.head.userData.expression.lerp(expression,lip)
      for(const {bone,q,p} of poses){
        bone.quaternion.slerp(q,keep);bone.position.lerp(p,keep)
      }
      for(const k of sides){
        const arm=rig[`arm${k}`],sleeve=rig[`sleeve${k}`],hand=rig[`hand${k}`],fingers=rig[`fingers${k}`]
        after(sleeve,arm,size.arm*arm.scale.y);after(hand,sleeve,size.sleeve*sleeve.scale.y)
        after(fingers,hand,.081);after(rig[`tips${k}`],fingers,.033)
        hinge(rig[`shoulder${k}`],rig.thorax,arm)
        hinge(rig[`elbow${k}`],arm,sleeve)
        hinge(rig[`wrist${k}`],sleeve,hand)
      }
    }
  }
}

/** Conversational nods and brief glances are relative to the listener.
 * Pointing keeps its own absolute heading; object contacts take over
 * immediately. Never carry a pose across a rewind or a pooled actor. */
export function dialogue(rig:BodyRig,layer:'full'|'arms'='full'){
  const arms=layer==='arms'?socialGestures(rig,'arms'):undefined
  const perform=arms?(cue:Gesture|undefined,t:number)=>arms(cue,t):liveGestures(rig)
  const facing=new Quaternion(),accent=new Quaternion(),outgoing=new Quaternion()
  let previous:Gesture|undefined,raw=0,last=0,offset=0,duration=0,guide:number|undefined
  let hold:ReturnType<typeof interrupted>|undefined
  return {
    begin(cue:Gesture|undefined,age:number,dt:number,reset:boolean){
      if(reset||!cue){duration=offset=0;guide=undefined}
      else if(cue!==previous||age<raw){
        guide=undefined
        // The recorded speech has two phrases. A quick follow-up naturally
        // continues into its second beat instead of repeating the first.
        if(previous===cue&&cue!=='guide'&&last<gestureLength[cue]*.5)offset=last+dt-age
        else{
          duration=offset=0
          // liveGestures already joins an invitation to a pointing take.
          if(previous&&last<gestureLength[previous]&&
             (previous==='speak'||cue==='speak'||previous==='invite'&&cue==='invite')){
            hold??=interrupted(rig)
            hold.take();outgoing.copy(accent)
            duration=previous==='invite'?.62:.46
          }
        }
      }
      previous=cue;raw=age;last=age+offset
      return last
    },
    pose(heading:number|undefined,reset:boolean,gain=1){
      const {head,neck,thorax}=rig
      const relative=!arms&&previous&&previous!=='guide'&&last<gestureLength[previous]
      if(relative){facing.copy(head.quaternion);head.quaternion.identity()}
      // A change of basis through the rear meridian must not sweep an
      // already extended arm back through the middle of the listener.
      if(previous==='guide'&&heading!==undefined){
        guide=guide===undefined?heading:guide+wave(heading-guide)
        heading=guide
      }
      perform(previous,last,heading,reset,gain)
      const blending=duration>0&&last<duration&&gain>0
      if(hold&&blending){
        const keep=release(last/duration)*gain
        // Let the mouth close within a syllable, ahead of the hand.
        hold.mix(keep,release(last/.13))
        if(relative)head.quaternion.slerp(outgoing,keep)
      }
      if(relative){
        accent.copy(head.quaternion)
        head.quaternion.premultiply(facing)
      }else accent.identity()
      if(relative||blending){
        neck.position.set(0,size.neck-size.thorax,.001).applyQuaternion(thorax.quaternion).add(thorax.position)
        neck.quaternion.slerpQuaternions(thorax.quaternion,head.quaternion,.46)
        head.position.set(0,size.head-size.neck,-.013).applyQuaternion(neck.quaternion).add(neck.position)
      }
    }
  }
}
