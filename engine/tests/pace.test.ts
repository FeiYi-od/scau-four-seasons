// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {footSpeed,walkStick} from '../src/systems/pace'

function target(x:number,y:number,low=0){
  const move=walkStick(x,y,low)
  return Math.hypot(move.x,move.y)*footSpeed(move.sprint,low)
}

test('touch / thumb travel gives a continuous physical speed in every direction and stance',()=>{
  for(const low of [0,.25,.7,1])for(let j=0;j<32;j++){
    const angle=j*Math.PI/16,c=Math.cos(angle),s=Math.sin(angle)
    let last=0
    for(let n=0;n<=2000;n++){
      const x=n*c/2000,y=n*s/2000,speed=target(x,y,low)
      assert(speed>=last-1e-9&&speed-last<.012,JSON.stringify({angle,n,low,speed,last}))
      last=speed
      if(!(n%11))assert(Math.abs(speed-target(n/2000,0,low))<1e-9)
    }
    assert(Math.abs(last-footSpeed(true,low))<1e-9)
  }
})
test('touch / ordinary walk, jog and full travel retain their ranges, with no drift in the centre',()=>{
  for(const r of [.405,.6,1/1.24])assert(Math.abs(target(0,r)-r*1.24*2.92)<1e-10)
  assert.deepEqual(walkStick(.04,-.04,0),{x:0,y:0,sprint:false})
  assert.equal(walkStick(.021,.9,0).x,0)
  assert.equal(target(0,1.12),5.7)
  assert(target(0,.8901)-target(0,.8899)<.005)
  assert(target(0,.1)<.01)
})
test('touch / small corrections near cardinal axes preserve heading order',()=>{
  let prev=0
  for(let i=0;i<=1000;i++){
    const t=i*Math.PI/2000,v=walkStick(.54*Math.cos(t),.54*Math.sin(t),0)
    const yaw=Math.atan2(v.y,v.x)
    assert(yaw>=prev-1e-8&&yaw-prev<.004)
    assert(Math.abs(yaw-t)<.086)
    prev=yaw
  }
})
