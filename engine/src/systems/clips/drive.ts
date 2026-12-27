// SPDX-License-Identifier: MIT
import type {Bone,Quaternion} from 'three'
import {clipSample,readClip,sampleClip,type ClipSample,type Joint} from './index'

type Part=Joint|`${'knee'|'elbow'|'wrist'|'shoulder'|'fingers'|'tips'}${'L'|'R'}`
type Rig=Record<Part,Bone>
type Sizes=Record<'thigh'|'shin'|'arm'|'sleeve'|'spine'|'thorax'|'neck'|'head'|'shoulder'|'shoulderZ',number>
export type ClipMask=Partial<Record<'left'|'right'|'torso'|'head'|'legs',number>>
const weight=(v=0)=>{
  if(!Number.isFinite(v))throw Error('动作混合权重无效')
  return Math.max(0,Math.min(1,v))
}

/** One instance per avatar. Evaluate between the base pose and final
 * attachments. Clip travel is a suggestion for the controller only.
 * The caller owns time, transitions and any subsequent gameplay IK. */
export function createClipPlayer(value:unknown,rig:Rig,sizes:Sizes){
  const clip=readClip(value),sample=clipSample()
  const p=rig.hip.position.clone(),rotation=rig.hip.quaternion.clone()
  const handDelta=rotation.clone(),fingerDelta=rotation.clone(),tipDelta=rotation.clone(),target=rotation.clone()
  const sides=['L','R'] as const
  const privateHands:{node:Bone,source:Bone}[][]=[[],[]]
  for(const side of sides){
    const followers:Record<string,Bone>={}
    for(const key of ['pull','middle','little','thumbBase'])followers[key+side]=rig[`fingers${side}`]
    for(const key of ['hook','middleTip','littleTip','thumbPad','indexPad'])followers[key+side]=rig[`tips${side}`]
    followers['thumb'+side]=rig[`hand${side}`]
    for(const child of rig.hip.parent?.children??[]){
      if((child as Bone).isBone&&Object.hasOwn(followers,child.name))
        privateHands[side==='L'?0:1].push({node:child as Bone,source:followers[child.name]})
    }
  }
  const rotate=(key:Joint,amount:number)=>{
    const bone=rig[key]
    rotation.fromArray(sample.q[key])
    bone.quaternion.slerp(rotation,amount)
    bone.scale.y+=(1-bone.scale.y)*amount
  }
  const place=(dst:Bone,src:Bone,x:number,y:number,z:number)=>{
    dst.position.set(x,y,z).applyQuaternion(src.quaternion).add(src.position)
  }
  const seam=(dst:Bone,from:Bone,to:Bone,where:Bone)=>{
    dst.position.copy(where.position)
    dst.quaternion.slerpQuaternions(from.quaternion,to.quaternion,.5)
    dst.scale.set(1,1,1)
  }
  const finger=(dst:Bone,from:Bone,d:number,bend:number,delta:Quaternion,amount:number)=>{
    place(dst,from,0,-d,0)
    rotation.set(0,0,Math.sin(.5*bend),Math.cos(.5*bend))
    dst.quaternion.multiplyQuaternions(from.quaternion,delta.slerp(rotation,amount))
  }
  // A pose filter can blend rotations and fit the feet before FK. The
  // sample is scratch space, never part of the shared source recording.
  function apply(seconds:number,mask:number|ClipMask=1,loop=false,filter?:(pose:ClipSample)=>void){
    sampleClip(clip,seconds,loop,sample)
    filter?.(sample)
    const legs=weight(typeof mask==='number'?mask:mask.legs)
    const torso=weight(typeof mask==='number'?mask:mask.torso)
    const face=weight(typeof mask==='number'?mask:mask.head)
    const left=weight(typeof mask==='number'?mask:mask.left)
    const right=weight(typeof mask==='number'?mask:mask.right)
    const {hip,spine,thorax,neck,head}=rig
    if(legs){
      rotate('hip',legs)
      hip.position.lerp(p.fromArray(sample.hip),legs)
    }
    if(torso||legs){
      rotate('spine',torso)
      rotate('thorax',torso)
      place(spine,hip,0,0,.002)
      place(thorax,spine,0,sizes.thorax,0)
    }
    if(face||torso||legs){
      rotate('neck',face)
      rotate('head',face)
      place(neck,thorax,0,sizes.neck-sizes.thorax,.001)
      place(head,neck,0,sizes.head-sizes.neck,-.013)
    }
    for(const k of sides){
      const sign=k==='L'?-1:1
      if(legs){
        const thigh=rig[`thigh${k}`],shin=rig[`shin${k}`],foot=rig[`foot${k}`]
        rotate(`thigh${k}`,legs)
        rotate(`shin${k}`,legs)
        rotate(`foot${k}`,legs)
        place(thigh,hip,sign*.089,0,0)
        place(shin,thigh,0,-sizes.thigh*thigh.scale.y,0)
        place(foot,shin,0,-sizes.shin*shin.scale.y,0)
        seam(rig[`knee${k}`],thigh,shin,shin)
      }
      const amount=k==='L'?left:right
      if(!amount)continue
      const arm=rig[`arm${k}`],lower=rig[`sleeve${k}`],hand=rig[`hand${k}`]
      // A palm can turn 180° relative to a walking swing. Blend the
      // local wrist and finger bends, keeping them on their parent arcs.
      const fingers=rig[`fingers${k}`],tips=rig[`tips${k}`]
      handDelta.copy(lower.quaternion).invert().multiply(hand.quaternion)
      fingerDelta.copy(hand.quaternion).invert().multiply(fingers.quaternion)
      tipDelta.copy(fingers.quaternion).invert().multiply(tips.quaternion)
      target.fromArray(sample.q[`sleeve${k}`]).invert().multiply(rotation.fromArray(sample.q[`hand${k}`]))
      rotate(`arm${k}`,amount)
      rotate(`sleeve${k}`,amount)
      hand.quaternion.multiplyQuaternions(lower.quaternion,handDelta.slerp(target,amount))
      p.set(sign*sizes.shoulder,sizes.spine-sizes.thorax,sizes.shoulderZ).applyQuaternion(thorax.quaternion).add(thorax.position)
      arm.position.lerp(p,amount)
      place(lower,arm,0,-sizes.arm*arm.scale.y,0)
      place(hand,lower,0,-sizes.sleeve*lower.scale.y,0)
      seam(rig[`shoulder${k}`],thorax,arm,arm)
      seam(rig[`elbow${k}`],arm,lower,lower)
      seam(rig[`wrist${k}`],lower,hand,hand)
      const index=sign<0?0:1,curl=-sign*sample.curl[index]
      finger(fingers,hand,.081,curl*.951,fingerDelta,amount)
      finger(tips,fingers,.033,curl*1.176,tipDelta,amount)
      // The skinned body's private pads live beside the public fingers.
      for(const {node,source} of privateHands[index]){
        node.position.copy(source.position)
        node.quaternion.copy(source.quaternion)
      }
    }
    return sample
  }
  return {clip,apply}
}
