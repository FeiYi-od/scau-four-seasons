// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {loadGarment} from '../scripts/inspection/fitting-room/model'
import {DT} from '../src/kernel/protocol'
import {openingStride,stride} from '../src/systems/stride'
import {createAvatar} from '../src/view/avatar'
import {wardrobe} from '../src/view/avatar/wardrobe'

const source=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

function correlation(a:number[],b:number[]){
  const centered=(x:number[])=>{
    const mean=x.reduce((s,n)=>s+n,0)/x.length
    return x.map(n=>n-mean)
  }
  const x=centered(a),y=centered(b)
  return x.reduce((s,n,i)=>s+n*y[i],0)/(Math.hypot(...x)*Math.hypot(...y))
}

test('upright / hands pass the hips and shoulders counter the loaded hip on the dressed rig',async()=>{
  const actor=createAvatar(source),r=actor.rig
  try{
    actor.mountModel(wardrobe(await loadGarment('cen')))
    actor.setModel('custom')
    const ground={height:()=>0,rise:0,motion:{x:0,z:0,yaw:0,reset:false}}
    let phase=openingStride([0,0,-1],0),speed=0,time=0
    for(const target of [1,1.46,2.92,5.7]){
      const shoulders:number[]=[],hips:number[]=[],wrists:number[]=[],knees:number[]=[]
      const arms=[r.handL,r.handR].map(hand=>({hand,reach:[] as number[],previous:hand.position.clone()}))
      let widestKnee=0,closestFoot=1,widestFoot=0
      for(let tick=0;tick<255;tick++){
        speed=Math.min(target,speed+.217)
        const dz=ground.motion.z=-speed*DT
        phase=stride(phase,speed,[0,0,dz],0).phase
        actor.update({dt:DT,time:time+=DT,speed,strafe:0,grounded:true,vertical:0,
          action:'free',pitch:-.065,charge:0,steer:0,release:0,held:null,carry:null,ride:null,
          stridePhase:phase,ground})
        for(const {hand,previous,reach} of arms){
          if(time>DT)assert(previous.distanceTo(hand.position)<.062,'wrist jumped while accelerating at '+speed)
          previous.copy(hand.position)
          if(tick>=75)reach.push(hand.position.z-r.hip.position.z)
        }
        if(tick<75)continue
        shoulders.push(r.armL.position.y-r.armR.position.y)
        hips.push(r.thighL.position.y-r.thighR.position.y)
        wrists.push(r.handL.position.z-r.handR.position.z)
        knees.push(r.kneeL.position.z-r.kneeR.position.z)
        widestKnee=Math.max(widestKnee,r.kneeR.position.x-r.kneeL.position.x)
        const width=r.footR.position.x-r.footL.position.x
        closestFoot=Math.min(closestFoot,width)
        widestFoot=Math.max(widestFoot,width)
      }
      const roll=correlation(shoulders,hips),opposition=correlation(wrists,knees)
      const info=JSON.stringify({speed,roll,opposition,closestFoot,widestFoot,widestKnee})
      assert(roll<-.5&&opposition<-.84,info)
      assert(closestFoot>.093&&widestFoot<(speed<2?.17:.15)&&widestKnee<.25,info)
      for(const {reach} of arms){
        // Negative Z is forward. Both hands must pass the trouser seam,
        // including the jog where the old wrists stayed in front throughout.
        const back=Math.max(...reach),span=back-Math.min(...reach)
        assert(back>.018&&span>(speed>4?.42:speed===1?.30:.345),JSON.stringify({speed,span,back}))
      }
    }
  }finally{actor.dispose()}
})
