// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {drivingStick} from '../src/app/drivingStick'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {DT,HZ,rest,type Vehicle} from '../src/kernel/protocol'
import {controls} from '../src/systems/riding'
import {handwheel} from '../src/systems/steering'
import {designs} from '../scripts/qa/vehicle-designs'

test('thumb travel / cardinal dead zones, both axes at full lock and smooth small corrections',()=>{
  for(const sign of [1,-1]){
    for(let degree=0;degree<=90;degree++){
      const q=degree*Math.PI/180
      const {forward,right}=drivingStick(sign*Math.sin(q),Math.cos(q))
      if(degree<=45)assert(forward>.99999)
      if(degree>=45)assert(right*sign>.99999)
      assert(Math.max(Math.abs(right),Math.abs(forward))<=1.000001)
    }
    assert.equal(drivingStick(sign*.065,.935).right,0)
    assert.equal(drivingStick(.94,.066).forward,0)
    const tiny=drivingStick(sign*.08,.98)
    assert(tiny.right*sign>0&&Math.abs(tiny.right)<.018)
    const half=drivingStick(.36,.36)
    assert(half.forward>.39&&half.forward<.49&&half.right>.46&&half.right<.57)
    let prev=0
    for(let i=0;i<=256;i++){
      const right=drivingStick(sign*i/256,.79).right*sign
      assert(right>=prev-1e-6&&right-prev<.011)
      prev=right
    }
  }
})
const units=designs(compile(loadSources('campus'),'campus').entities)
test('road response / at 43 km/h the first 200 ms matter, including a reversal. Steering never applies a brake',()=>{
  for(const e of units){
    const s=e.ride!,speed=s.cabin?Math.min(12,s.maxSpeed):s.maxSpeed*.98
    const v:Vehicle={speed,roll:0,pitch:0,yaw:0,steer:0,steerRate:0,wheelTravel:0,frontTravel:0,odometer:0,lastBell:0,support:1,side:1}
    for(const sign of [1,-1]){
      let angle=0,first=0,through=Infinity
      for(let n=1;n<=HZ;n++){
        const q=controls(v,s,{...rest(),sprint:!!s.cart,forward:speed/s.maxSpeed,right:-sign})
        assert(Math.abs(q.speed-speed)<1e-6)
        v.steer=q.steer;v.steerRate=q.steerRate;v.roll=q.roll
        angle+=q.change*sign
        if(n===18)first=angle
        if(q.change*sign>0)through=Math.min(through,n*DT)
      }
      if(sign===1)assert(first*180/Math.PI>(s.cabin?5.6:8),e.id+' initial heading '+first)
      else assert(through<=.1,e.id+' reverse '+through)
    }
    if(!s.cabin)continue
    for(const forward of [-.73,0,1]){
      for(const sign of [1,-1,0,1,0]){
        for(let n=0;n<40;n++){
          const old=handwheel(s,v.steer),q=controls(v,s,{...rest(),forward,right:sign})
          const move=Math.abs(handwheel(s,q.steer)-old)
          assert(move<=6*DT+1e-6,e.id+' handwheel moved too quickly')
          Object.assign(v,q)
        }
      }
    }
  }
})
