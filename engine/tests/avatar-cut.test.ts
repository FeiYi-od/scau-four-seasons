// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,Quaternion} from 'three'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {actorSample} from '../src/systems/actor'
import {createAvatar} from '../src/view/avatar'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const floor=compile([{file:'lab',data:{schema:1,id:'lab',map:'lab',spawn:'lab.home',title:'Cut test',entities:[
  {id:'lab.floor',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[80,.2,80]}},
  {id:'lab.home',name:'Origin',p:[0,0,0],anchor:{target:[0,1.6,-2]}}]}}],'lab')
await ready()

test('both camera policies survive a hard reversal, rapid changes of footing and stopping during a turn',()=>{
  const avatar=createAvatar(bytes)
  const {footL,footR,kneeL,kneeR}=avatar.rig
  try{
    for(const orient of ['travel','view'] as const)for(const group of [1,3])for(const speed of [.5,1,1.96]){
      const w=new World(floor),feet=[footL,footR]
      try{
        const positions=feet.map(()=>new Vector3()),rotations=feet.map(()=>new Quaternion())
        w.advance(10)
        let tick=0,turn=0,rate=0,travel=0,knee=1
        for(const [forward,right,ticks] of [[0,0,48],[-1,0,74],[1,0,77],[0,-1,102],[0,1,93],[0,-1,33],
          [0,0,50],[0,1,62],[-.707,.707,89],[.707,-.707,84],[0,0,47],[-1,0,20],[0,0,44]]){
          w.request({type:'move',forward:forward*Math.min(1,speed),right:right*Math.min(1,speed),orient,sprint:speed>1})
          for(let k=0;k<ticks;k++){
            w.step()
            if(++tick%group!==0)continue
            const sample=actorSample(w.state)
            avatar.root.position.fromArray(w.actor.p)
            avatar.root.rotation.y=sample.bodyYaw
            avatar.update({...sample,yaw:sample.bodyYaw,stridePhase:w.actor.stride,dt:group*DT,time:w.state.tick*DT,
              carry:null,held:null,ride:null})
            avatar.root.updateMatrixWorld(true)
            turn=Math.max(turn,Math.abs(sample.bodyYaw))
            for(const [i,b] of feet.entries()){
              const q=b.getWorldQuaternion(new Quaternion())
              const p=b.getWorldPosition(new Vector3())
              if(tick>48){
                travel=Math.max(travel,p.distanceTo(positions[i])/group)
                rate=Math.max(rate,q.angleTo(rotations[i])/group)
                knee=Math.min(knee,kneeL.position.distanceTo(kneeR.position))
              }
              rotations[i].copy(q)
              positions[i].copy(p)
            }
          }
        }
        const info=JSON.stringify({orient,speed,group,turn,travel,rate,knee})
        assert(orient==='travel'?turn>3.05:turn<.001,info)
        assert(knee>.162&&rate<.27&&travel<(speed>1?.15:speed===1?.102:.074),info)
      }finally{w.dispose()}
    }
  }finally{avatar.dispose()}
})
