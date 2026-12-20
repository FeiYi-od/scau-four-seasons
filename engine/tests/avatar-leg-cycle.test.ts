// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler} from 'three'
import {cadence} from '../src/systems/stride'
import {createAvatar} from '../src/view/avatar'
import {legs} from '../src/view/avatar/legCapture'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const rad=Math.PI/180

function cycle(speed:number,strafe:number,count:number){
  const avatar=createAvatar(data)
  const dt=1/(count*cadence(Math.hypot(speed,strafe),strafe?1:0))
  const ground={height:()=>0,rise:0,motion:{x:strafe*dt,z:-speed*dt,yaw:0,reset:false}}
  const track=[0,1].map(()=>({angle:[] as number[],pitch:[] as number[],heel:[] as number[]}))
  const orientation=new Euler()
  try{
    for(let i=0;i<4*count;i++){
      const phase=(i%count)/count
      avatar.update({dt,time:i*dt,speed,strafe,grounded:true,vertical:0,stridePhase:phase,
        action:'free',charge:0,release:0,steer:0,pitch:-.052,carry:null,held:null,ride:null,ground})
      if(i<3*count)continue
      for(const [index,key] of (['L','R'] as const).entries()){
        const foot=avatar.rig[`foot${key}`],knee=avatar.rig[`knee${key}`],thigh=avatar.rig[`thigh${key}`]
        const upper=knee.position.clone().sub(thigh.position),lower=foot.position.clone().sub(knee.position)
        // Compare the solved bones at the same local phase for each foot.
        const sample=track[index],frame=(i+index*count/2)%count
        sample.angle[frame]=upper.angleTo(lower)/rad
        sample.pitch[frame]=orientation.setFromQuaternion(foot.quaternion,'YXZ').x/rad
        sample.heel[frame]=foot.position.y
      }
    }
    return track
  }finally{avatar.dispose()}
}

test('walking and jogging preserve measured knee timing across heel strike and toe off',()=>{
  for(const [speed,clip] of [[1.46,legs.walk],[2.92,legs.jog]] as const)for(const n of [30,120]){
    for(const {angle} of cycle(speed,0,n)){
      let error=0,peak=0
      for(let i=0;i<n;i++){
        const t=2*Math.PI*i/n
        let target:number=clip[0][0]
        for(let j=1;j<=5;j++)target+=Math.cos(j*t)*clip[0][j*2-1]+Math.sin(j*t)*clip[0][j*2]
        error+=(angle[i]-target*.001/rad)**2
        peak=Math.max(peak,Math.abs(2*angle[i]-angle[(i+n-1)%n]-angle[(i+1)%n]))
      }
      const rms=Math.sqrt(error/n),minimum=Math.min(...angle)
      const message=JSON.stringify({speed,n,rms,minimum,peak})
      assert(rms<3.2&&minimum>11,message)
      // Checking only the maximum bend misses a brief second straightening
      // of the knee under the trailing hip as the heel comes off the floor.
      if(n===120)assert(peak<3.5,message)
    }
  }
})

test('a backpedal rolls heel to toe in recovery, and both cross-step heels clear the floor',()=>{
  for(const {pitch,heel} of cycle(-2.92,0,120)){
    assert(pitch[0]<-2&&Math.max(...pitch.slice(36,64))>8&&Math.min(...pitch.slice(73,99))< -18)
    assert(Math.max(...heel)-Math.min(...heel)<.15)
  }
  for(const sign of [-1,1])for(const {pitch,heel} of cycle(0,1.46*sign,120)){
    const rise=Math.max(...heel)-Math.min(...heel)
    assert(rise>.064&&rise<.142&&Math.min(...pitch)<-14)
  }
})
