// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {DT,HZ} from '../src/kernel/protocol'
import {actorSample} from '../src/systems/actor'
import {cadence} from '../src/systems/stride'
import {createAvatar} from '../src/view/avatar'
import {Footing} from '../src/view/avatar/ground'
import {delta} from '../src/kernel/math'
import {Presentation} from '../src/view/presentation'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const floor=compile([{file:'room',data:{schema:1,id:'room',map:'room',title:'Turns',spawn:'room.start',entities:[
  {id:'room.floor',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[40,.2,40]}},
  {id:'room.start',name:'Start',p:[0,0,0],anchor:{target:[-1,1.6,0]}}
]}}],'room')
await ready()

test('walk / leaving rest, rolling off the rear foot and completing a turn use continuous knee arcs',()=>{
  for(const [forward,right] of [[.5,0],[0,.5],[0,-.5],[-.5,0]]){
    const w=new World(floor),ground=new Footing(w),view=new Presentation(w)
    const body=createAvatar(bytes)
    try{
      w.request({type:'look',yaw:0,pitch:-.05})
      w.advance(18)
      let prior=w.actor.p,previous:number[]=[],rate=[0,0]
      let start=0,rolling=0,reverse=0
      const first=w.state.tick
      for(let frame=1;frame<=185;frame++){
        if(frame===19)w.request({type:'move',forward,right,orient:'travel'})
        const at=frame*HZ/60,tick=Math.ceil(at)
        while(w.state.tick<first+tick){
          view.remember(w.physics.mutable)
          w.step()
        }
        const s=view.at(at-tick+1),d=delta(s.actor.p,prior)
        const sample=actorSample(s,{velocity:[d[0]*60,d[1]*60,d[2]*60]})
        const yaw=sample.bodyYaw
        body.update({...sample,locomotion:true,yaw,stridePhase:s.actor.stride,dt:1/60,time:s.tick*DT,
          ground:ground.frame(s.actor.p,yaw,d),moveSpeed:frame>=19?1.46:0,carry:null,held:null,ride:null})
        prior=s.actor.p
        for(const [i,side] of (['L','R'] as const).entries()){
          const r=body.rig,knee=r[`knee${side}`].position
          const up=r[`thigh${side}`].position.clone().sub(knee)
          const down=knee.clone().sub(r[`foot${side}`].position)
          const angle=up.angleTo(down)*180/Math.PI
          const step=angle-(previous[i]??angle)
          if(frame>18&&frame<=68)start=Math.max(start,Math.abs(step))
          if(frame>80){
            rolling=Math.max(rolling,Math.abs(step))
            reverse=Math.max(reverse,Math.abs(step-rate[i]))
          }
          previous[i]=angle;rate[i]=step
        }
      }
      const info=JSON.stringify({forward,right,start,rolling,reverse})
      // Degrees per displayed frame, then difference between adjacent
      // angular steps. A locked toe must not reverse the knee on release.
      assert(start<17,info)
      assert(rolling<9,info)
      assert(reverse<8,info)
    }finally{body.dispose();w.dispose()}
  }
})


test('walk / both shoes have one free swing per cycle at different display rates',()=>{
  for(const hz of [30,60,90,120]){
    const body=createAvatar(bytes)
    const dt=1/hz,speed=1.46,rate=cadence(speed,0)
    const ground={height:()=>0,rise:0,motion:{x:0,z:-speed*dt,yaw:0,reset:false}}
    const recent=[0,0],last=[0,0]
    const swing=[false,false],lifts=[0,0],peaks=[0,0],loss=[0,0]
    let extraBend=0,hipAcceleration=0,step=0,air=0,maxFlexion=0
    try{
      for(let frame=0;frame*dt*rate<5;frame++){
        const time=frame*dt,phase=time*rate%1
        body.update({dt,time,speed,strafe:0,vertical:0,grounded:true,ground,
          moveSpeed:speed,yaw:0,locomotion:true,stridePhase:phase,ride:null,
          steer:0,pitch:0,held:null,charge:0,release:0,carry:null,action:'free'})
        const h=body.rig.hip.position.y
        if(time*rate>=1){
          hipAcceleration=Math.max(hipAcceleration,Math.abs(h-2*recent[0]+recent[1])*hz*hz)
          air=Math.max(air,Math.min(...body.soles.map(c=>c.clearance)))
        }
        recent[1]=recent[0];recent[0]=h
        for(const [i,k] of (['L','R'] as const).entries()){
          const r=body.rig,knee=r[`knee${k}`].position
          const above=r[`thigh${k}`].position.clone().sub(knee)
          const below=knee.clone().sub(r[`foot${k}`].position)
          const angle=above.angleTo(below)*180/Math.PI
          const level=body.soles[i].clearance
          const free=level>(swing[i]?.006:.012)
          if(time*rate>=1){
            step=Math.max(step,Math.abs(angle-last[i])*hz)
            if(free&&!swing[i])lifts[i]++
            const u=(phase+.5*i)%1
            if(u>.50&&u<.898){
              // After the peak, another bend before contact is an
              // extra step, even if each change on its own is small.
              if(angle>peaks[i])peaks[i]=angle
              loss[i]=Math.max(loss[i],peaks[i]-angle)
              extraBend=Math.max(extraBend,loss[i]-(peaks[i]-angle))
              maxFlexion=Math.max(maxFlexion,angle)
            }else peaks[i]=loss[i]=0
          }
          swing[i]=free
          last[i]=angle
        }
      }
      const info=JSON.stringify({hz,step,air,hipAcceleration,lifts,extraBend,maxFlexion})
      // Four complete settled strides after the first cycle. Bound
      // angular speed in degrees/sec and vertical acceleration in m/s².
      assert.deepEqual(lifts,[4,4],info)
      assert(air<.006&&hipAcceleration<20,info)
      assert(maxFlexion>55&&maxFlexion<78&&step<420,info)
      assert(extraBend<2,info)
    }finally{body.dispose()}
  }
})
