// SPDX-License-Identifier: MIT
import {Group,Plane,Vector3} from 'three'
import {contact} from '../props'
import type {BodyRig} from './identity'

/** Reuse the ordinary contact material and the solver's support plane.
 * A hand catching the ground has a much smaller footprint than a torso. */
export class FallShadows{
  readonly group=new Group()
  private readonly patches=Array.from({length:7},()=>contact())
  private readonly point=new Vector3()
  private readonly front=new Vector3(0,0,1)

  constructor(root:Group){
    this.group.name='fall contacts'
    this.group.add(...this.patches)
    root.add(this.group)
  }
  update(rig:BodyRig,floor:Plane,weight:number){
    const opacity=Math.min(1,weight*5)
    const dot=(i:number,p:Vector3,rx:number,rz:number,falloff:number)=>{
      const mesh=this.patches[i]
      const height=Math.max(0,floor.distanceToPoint(p))
      mesh.visible=height<falloff
      if(!mesh.visible)return
      const k=height/falloff
      floor.projectPoint(p,mesh.position).addScaledVector(floor.normal,.008)
      mesh.quaternion.setFromUnitVectors(this.front,floor.normal)
      mesh.scale.set(rx*(1+k),rz*(1+k),1)
      mesh.material.opacity=.64*opacity*(1-k)**2
    }
    const p=this.point,n=floor.normal
    dot(0,p.copy(rig.hip.position).addScaledVector(n,-.118),.71,.61,.32)
    dot(1,p.lerpVectors(rig.thorax.position,rig.neck.position,.4).addScaledVector(n,-.124),.72,.69,.33)
    dot(2,p.copy(rig.head.position).addScaledVector(n,-.107),.43,.43,.22)
    for(const [i,k] of (['L','R'] as const).entries()){
      const palm=rig[`hand${k}`],foot=rig[`foot${k}`]
      dot(3+i,p.lerpVectors(palm.position,rig[`fingers${k}`].position,.5).addScaledVector(n,-.055),.29,.29,.167)
      // Transfer weight to the heel as the toes rotate up on landing.
      const toe=p.set(0,-.082,-.208).applyQuaternion(foot.quaternion).dot(n)
      const heel=p.set(0,-.098,.036).applyQuaternion(foot.quaternion).dot(n)
      const shift=Math.max(0,Math.min(1,.5+(heel-toe)*5))
      p.set(0,0,.033-.224*shift).applyQuaternion(foot.quaternion).projectOnPlane(n)
        .add(foot.position).addScaledVector(n,Math.min(heel,toe))
      dot(5+i,p,.345,.345,.201)
    }
  }
  dispose(){
    this.group.removeFromParent()
    for(const mesh of this.patches){
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
}
