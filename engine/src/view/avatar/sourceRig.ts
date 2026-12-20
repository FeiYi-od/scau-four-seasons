// SPDX-License-Identifier: MIT
import {Bone,Group,Matrix4,Skeleton,type BufferGeometry,type Object3D,type SkinnedMesh} from 'three'
import type {BodyRig} from './identity'
import {parts,type Part} from './model'

type Binding={bone:Bone;part:Part;rest:Matrix4;pose:Matrix4;parent?:Binding}

/** Keep the file's skin palette, joint indices, hierarchy, bind offsets and
 * weights. Retarget the controller instead of rebinding each vertex to a
 * reduced skeleton. Unnamed helpers inherit their nearest mapped parent.
 * The group also works for residents that connect their controller once. */
export class SourceRig extends Group{
  readonly skin:Skeleton
  readonly coverage:Uint8Array
  private bindings:Binding[]
  private inverse=new Matrix4()
  driver?:BodyRig
  constructor(source:SkinnedMesh,g:BufferGeometry,transform:Matrix4,
    nearest:(o:Object3D|null)=>Part|undefined,driverBind:Matrix4[]){
    super()
    this.name='source-armature'
    const palette=source.skeleton
    const toBind=source.bindMatrix.clone().multiply(transform.clone().invert())
    const inv=palette.boneInverses.map(m=>m.clone().multiply(toBind))
    const origin=new Map<Object3D,Binding>()
    this.bindings=palette.bones.map((b,i)=>{
      const bone=new Bone(),part=nearest(b)??'hip'
      bone.name=b.name
      bone.userData.driver=part
      bone.matrixAutoUpdate=false
      const pose=inv[i].clone().invert()
      const rest=new Matrix4().multiplyMatrices(driverBind[parts.indexOf(part)],pose)
      const joint={bone,part,rest,pose}
      origin.set(b,joint)
      return joint
    })
    this.bindings.forEach((binding,i)=>{
      let p=palette.bones[i].parent
      while(p&&!origin.has(p))p=p.parent
      binding.parent=p?origin.get(p):undefined
      const parent=binding.parent?.bone??this
      parent.add(binding.bone)
    })
    this.skin=new Skeleton(this.bindings.map(j=>j.bone),inv)
    const index=g.getAttribute('skinIndex'),weight=g.getAttribute('skinWeight')
    this.coverage=new Uint8Array(index.count)
    for(let i=0;i<index.count;i++){
      let blind=0
      for(let k=0;k<4;k++){
        const part=this.bindings[index.getComponent(i,k)]?.part
        if(part==='neck'||part==='head')blind+=weight.getComponent(i,k)
      }
      this.coverage[i]=+(blind>=.1)
    }
  }
  override updateMatrixWorld(force?:boolean){
    // File order is arbitrary. Compute all target transforms before solving
    // locals. Frame fitting may already have written a manual driver matrix.
    if(this.driver)for(const {pose,part,rest} of this.bindings){
      const bone=this.driver[part]
      if(bone.matrixAutoUpdate)bone.updateMatrix()
      pose.multiplyMatrices(bone.matrix,rest)
    }
    for(const {bone,pose,parent} of this.bindings){
      if(parent)bone.matrix.multiplyMatrices(this.inverse.copy(parent.pose).invert(),pose)
      else bone.matrix.copy(pose)
      bone.matrixWorldNeedsUpdate=true
    }
    super.updateMatrixWorld(force)
  }
}
