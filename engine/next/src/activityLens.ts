// SPDX-License-Identifier: MIT
import {Vector3,Quaternion} from 'three'
import type {View} from '../../src/view/scene'
import type {World} from '../../src/kernel/world'
import type {Vec} from '../../src/content/schema'
import {crouchDepth} from '../../src/systems/stance'
import {walkFrame} from '../../src/systems/walkFrame'
import {lensTravel} from '../../src/view/nearFocus'

// Hands and sports keep the authored aiming, pickup and sight camera.
// Preserve the last displayed offset relative to the new framing during
// the handoff only. Pointer input, FOV zoom and camera sweeps remain live.
export function activityLens(w:World,view:View){
 const eye=new Vector3(),q=new Quaternion(),position=new Vector3()
 const offset=new Vector3(),turn=new Quaternion(),identity=new Quaternion(),work=new Quaternion()
 let native:boolean|undefined,first=false,fov=0,zoom=0,left=0,duration=0
 let arm=Infinity,recover=0
 let grip='',other='',release=0
 return (dt:number,campus:boolean)=>{
   const c=view.camera,a=w.actor,p=a.p
   const changed=native!==undefined&&native!==campus
   const cut=first!==view.eyeView||view.reducedMotion||
     view.transit?.active||dt>.18||Math.hypot(p[0]-position.x,p[1]-position.y,p[2]-position.z)>.92
   if(a.held){
     grip=a.held;other=a.device?.offhand?.id??'';release=.16
   }else release=Math.max(0,release-dt)
   if(cut){left=recover=release=0;arm=Infinity}
   else if(changed){
     offset.subVectors(eye,c.position)
     turn.copy(q).multiply(work.copy(c.quaternion).invert())
     zoom=fov-c.fov
     duration=left=first?.122:.29
     arm=Infinity;recover=0
   }
   if(left>0||recover>0){
     // The first upload of an item can cost a long frame. Don't spend
     // half the blend on a frame in which the old pose was still visible.
     const elapsed=Math.min(dt,changed?1/60:.044)
     left=Math.max(0,left-elapsed)
     recover=Math.max(0,recover-elapsed)
     const t=left/duration,weight=t*t*(3-2*t)
     // Sweep out along the interpolated arm. A direct slide between two
     // valid eyes can cross the lip of a pool, making the entire ease
     // disappear. Retract immediately, then pay out at a bounded speed.
     if(!first){
       const skip=['player',a.held??'',a.device?.offhand?.id??'',a.riding??'',a.seated?.host??'']
       const pivot:Vec=[p[0],p[1]+walkFrame.height-walkFrame.crouch*crouchDepth(a),p[2]]
       const at=c.position.addScaledVector(offset,weight).toArray() as Vec
       const dx=at[0]-pivot[0],dy=at[1]-pivot[1],dz=at[2]-pivot[2]
       const wanted=Math.max(.001,Math.hypot(dx,dy,dz))
       let limit=left>0?wanted*lensTravel(w.physics,skip,pivot,at):wanted
       // A crouched drop beside a ride can transfer the camera in the
       // very same tick. The released collider still overlaps the chest.
       // Ignore only that initial overlap, never a wall behind the item
       // or a load crossing the lens itself.
       if(!campus&&release>0&&!a.held&&limit===0&&wanted>.55){
         const u=.48/wanted
         const shoulder:Vec=[pivot[0]+dx*u,pivot[1]+dy*u,pivot[2]+dz*u]
         limit=Math.min(wanted*lensTravel(w.physics,[...skip,grip,other],pivot,at),
           .48+(wanted-.48)*lensTravel(w.physics,skip,shoulder,at))
       }
       arm=Math.min(limit,arm+elapsed*5.2)
       if(arm<wanted-.002){
         recover=.095
         const k=arm/wanted
         c.position.set(pivot[0]+dx*k,pivot[1]+dy*k,pivot[2]+dz*k)
       }
     }
     c.quaternion.premultiply(work.slerpQuaternions(identity,turn,weight))
     c.fov+=zoom*weight
     c.updateProjectionMatrix();c.updateMatrixWorld()
   }
   position.fromArray(p);first=view.eyeView;native=campus
   eye.copy(c.position);q.copy(c.quaternion);fov=c.fov
 }
}
