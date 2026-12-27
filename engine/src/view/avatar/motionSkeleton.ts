// SPDX-License-Identifier: MIT
import {AnimationClip,Bone,Group,Quaternion,QuaternionKeyframeTrack,Skeleton,VectorKeyframeTrack} from 'three'
import {AnimationController} from '../../vendor/kinema/AnimationController'
import type {AnimationProfile} from '../../vendor/kinema/AnimationProfile'
import {joints,type Joint,type MotionClip} from '../../systems/clips'
import {anatomy} from './identity'

// Tracks in a Wushan file are absolute rotations in the actor frame.
// Convert once to parent-local tracks. Blending the local rotations keeps a
// turning chest, elbow and palm connected even on a 180 degree transition.
const parent:Partial<Record<Joint,Joint>>={
  spine:'hip',thorax:'spine',neck:'thorax',head:'neck',
  thighL:'hip',shinL:'thighL',footL:'shinL',armL:'thorax',sleeveL:'armL',handL:'sleeveL',
  thighR:'hip',shinR:'thighR',footR:'shinR',armR:'thorax',sleeveR:'armR',handR:'sleeveR'
}
const converted=new WeakMap<MotionClip,AnimationClip>()
export function toAnimationClip(clip:MotionClip){
  const existing=converted.get(clip)
  if(existing)return existing
  const n=clip.frames.length,times=new Float32Array(n),positions=new Float32Array(n*3)
  const q=new Quaternion(),p=new Quaternion()
  for(let i=0;i<n;i++){
    times[i]=clip.duration*i/(n-1)
    positions.set(clip.frames[i].hip,3*i)
  }
  const tracks:(QuaternionKeyframeTrack|VectorKeyframeTrack)[]=[new VectorKeyframeTrack('hip.position',times,positions)]
  for(const [j,key] of joints.entries()){
    const owner=parent[key],index=owner?joints.indexOf(owner):-1
    const rotation=new Float32Array(4*n)
    for(let i=0;i<n;i++){
      const f=clip.frames[i].q
      q.fromArray(f,4*j).normalize()
      if(index>=0)q.premultiply(p.fromArray(f,4*index).normalize().invert())
      q.toArray(rotation,4*i)
    }
    tracks.push(new QuaternionKeyframeTrack(key+'.quaternion',times,rotation))
  }
  const result=new AnimationClip(clip.source.name,clip.duration,tracks)
  converted.set(clip,result)
  return result
}

const oneShot:AnimationProfile={id:'single',modelUrl:'',animationUrls:[],stateMap:{}}
export class MotionSkeleton {
  private readonly root=new Group()
  readonly bones={} as Record<Joint,Bone>
  readonly skeleton:Skeleton
  readonly controller:AnimationController
  constructor(clips:MotionClip[],profile:AnimationProfile=oneShot,sizes=anatomy){
    const b=this.bones
    for(const key of joints){
      const bone=b[key]=new Bone()
      bone.name=key
      const owner=parent[key]
      ;(owner?b[owner]:this.root).add(bone)
    }
    b.hip.position.y=sizes.hip
    b.spine.position.z=.002
    b.thorax.position.y=sizes.thorax
    b.neck.position.set(0,sizes.neck-sizes.thorax,.001)
    b.head.position.set(0,sizes.head-sizes.neck,-.013)
    for(const side of ['L','R'] as const){
      const s=side==='L'?-1:1
      b[`thigh${side}`].position.x=s*.089
      b[`shin${side}`].position.y=-sizes.thigh
      b[`foot${side}`].position.y=-sizes.shin
      b[`arm${side}`].position.set(s*sizes.shoulder,sizes.spine-sizes.thorax,sizes.shoulderZ)
      b[`sleeve${side}`].position.y=-sizes.arm
      b[`hand${side}`].position.y=-sizes.sleeve
    }
    this.root.updateMatrixWorld(true)
    this.skeleton=new Skeleton(joints.map(k=>b[k]))
    const model={root:this.root,clips:new Map(clips.map(c=>[c.source.name,toAnimationClip(c)]))}
    this.controller=new AnimationController(model,profile)
  }
  sample(clip:MotionClip,time:number){
    this.controller.sampleOneShot(clip.source.name,time)
    this.commit()
  }
  commit(){this.root.updateMatrixWorld(true)}
  rotation(key:Joint,q:Quaternion){
    return q.setFromRotationMatrix(this.bones[key].matrixWorld).normalize()
  }
  dispose(){
    this.controller.dispose()
    this.skeleton.dispose()
  }
}
