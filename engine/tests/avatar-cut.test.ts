// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler,Vector3,Quaternion} from 'three'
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

test('third person / walking cuts and direction changes across the jog threshold keep both legs at bind length',()=>{
  for(const group of [1,3])for(const side of [-1,1]){
    const a=createAvatar(bytes),w=new World(floor)
    const prior=[new Vector3(),new Vector3()],origin=new Vector3(),up=new Vector3(0,1,0)
    const euler=new Euler(),p=new Vector3()
    let last=0,tick=0,peak=0,angle=0,minKnee=1,minAnkle=1
    try{
      w.advance(10)
      for(const [forward,right,duration] of [[0,0,36],[0,.5*side,60],[.5,0,90],[0,0,33],
        [0,-.5*side,46],[0,side,75],[-1,0,74],[1,0,77],[0,0,51]]){
        w.request({type:'move',forward,right,orient:'travel',sprint:false})
        for(let t=0;t<duration;t++){
          w.step()
          if(++tick%group)continue
          const sample=actorSample(w.state),yaw=sample.bodyYaw
          const delta=p.fromArray(w.actor.p).sub(origin).applyAxisAngle(up,-yaw)
          const rotation=Math.atan2(Math.sin(yaw-last),Math.cos(yaw-last))
          const motion={x:delta.x,z:delta.z,yaw:rotation,reset:tick===group}
          origin.fromArray(w.actor.p);last=yaw
          a.update({...sample,yaw,locomotion:true,stridePhase:w.actor.stride,dt:DT*group,time:w.state.tick*DT,
            ground:{height:()=>0,rise:0,motion},carry:null,held:null,ride:null})
          const r=a.rig
          minKnee=Math.min(minKnee,r.kneeL.position.distanceTo(r.kneeR.position))
          minAnkle=Math.min(minAnkle,r.footL.position.distanceTo(r.footR.position))
          for(const [i,foot] of [r.footL,r.footR].entries()){
            const current=p.copy(foot.position).applyAxisAngle(up,yaw).add(origin)
            if(tick>36)peak=Math.max(peak,current.distanceTo(prior[i])/group)
            prior[i].copy(current)
            angle=Math.max(angle,Math.abs(euler.setFromQuaternion(foot.quaternion,'YXZ').y))
          }
          for(const b of [r.thighL,r.thighR,r.shinL,r.shinR])assert(Math.abs(1-b.scale.y)<.00001)
        }
      }
      const info=JSON.stringify({group,side,peak,angle,minKnee,minAnkle})
      assert(peak<.115&&angle<.56&&minKnee>.154&&minAnkle>.117,info)
    }finally{a.dispose();w.dispose()}
  }
})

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
