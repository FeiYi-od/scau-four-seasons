// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {createAvatar} from '../src/view/avatar'
import {rightingPose} from '../src/view/avatar/righting'
import {clamp} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'

const model=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
// The fixture uses an isolated support plane and three different heights.
const samples=[
  {seat:[0,.776,.28],bar:[.236,1.018,-.277],half:.305,span:107},
  {seat:[0,.714,.28],bar:[.234,.955,-.154],half:.29,span:73},
  {seat:[0,.826,.233],bar:[.248,1.041,-.275],half:.308,span:88},
]
for(const tilt of [1.482,-.15])for(const s of [-1,1] as const)test(
  'righting / '+(tilt>0?'low-side':'opposite-side')+' handle, saddle and planted stance on side '+s,()=>{
  for(const {seat,bar,half,span} of samples){
    const a=createAvatar(model)
    try{
      const start=43,end=start+span
      const feet=[new Vector3(),new Vector3()]
      for(let j=-26;j<=end+33;j++){
        const contact=clamp(Math.min(j/start,(end+27-j)/27))
        const p=clamp((j-start)/span),t=p*p*(3-2*p)
        const roll=tilt*(1-t),sin=Math.sin(roll),cos=Math.cos(roll)
        const distance=.665+(tilt>0?.86*sin:-.085*sin/Math.sin(tilt))
        a.root.position.set(0,0,distance)
        const local=([x,y,z]:number[]):Vec=>[-(z-(seat[2]+bar[2])*.5)*s,half*sin+y*cos-x*sin,x*cos+y*sin-distance]
        const far=local([-bar[0],bar[1],bar[2]])
        const righting=rightingPose(local(bar),local(seat),[s,0,0],s,contact,t,far)
        a.update({time:(j+30)/90,dt:1/90,grounded:true,speed:0,strafe:0,vertical:0,pitch:0,steer:0,ride:null,
          action:'free',held:null,charge:0,release:0,carry:null,righting:contact?righting:undefined})
        a.root.updateMatrixWorld(true)
        let anchor=Infinity
        for(const n of [-1,1]){
          const side=n>0?'R':'L',near=s===n
          const wrist=a.rig[`hand${side}`],foot=a.rig[`foot${side}`].getWorldPosition(new Vector3())
          const last=feet[n>0?1:0]
          if(contact===1){
            const target=new Vector3(...(n>0?righting.right:righting.left))
            const hand=new Vector3((near?-.037:-.022)*n,near?-.072:-.086,0)
              .applyQuaternion(wrist.quaternion).add(wrist.position)
            assert(hand.distanceTo(target)<.003,'detached '+side+' hand at '+j)
            const forearm=wrist.position.clone().sub(a.rig[`elbow${side}`].position)
            const bend=forearm.angleTo(new Vector3(0,-1,0).applyQuaternion(wrist.quaternion))
            assert(bend<1.16,'folded wrist at '+j+' bend '+bend)
            if(near){
              const shaft=new Vector3(...far).sub(target).normalize()
              const fingers=new Vector3(0,0,-1).applyQuaternion(wrist.quaternion)
              assert(shaft.dot(fingers)>.999)
            }
            assert(a.rig[`arm${side}`].scale.y<1.025)
            anchor=Math.min(anchor,last.distanceTo(foot))
          }
          last.copy(foot)
        }
        if(contact===1)assert(anchor<.006,'both supporting feet slid')
        if(j===start&&tilt>0)assert(a.rig.hip.position.y<.51)
        if(j===end+33)assert(a.rig.hip.position.y>.84)
      }
    }finally{a.dispose()}
  }
})

test('righting / fallback and reversed arm contacts are finite during an interrupted pickup',()=>{
  const a=createAvatar(model)
  try{
    let prev=new Vector3()
    for(let i=0;i<=86;i++){
      const contact=1-Math.abs(i-43)/43
      const righting=rightingPose([.27,.19,-.48],[-.27,.32,-.72],[1,0,0],1,contact,0)
      a.update({time:i/90,dt:1/90,grounded:true,speed:0,strafe:0,vertical:0,pitch:0,steer:0,ride:null,
        action:'free',held:null,charge:0,release:0,carry:null,righting:contact?righting:undefined})
      const hand=a.rig.handR.position
      if(i>0)assert(prev.distanceTo(hand)<.074,'snap at '+i)
      prev.copy(hand)
    }
  }finally{a.dispose()}
})
