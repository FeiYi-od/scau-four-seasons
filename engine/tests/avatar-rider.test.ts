// SPDX-License-Identifier: MIT
// A synthetic cockpit; no map, vehicle name or physics bootstrap.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {RiderBalance} from '../src/view/avatar/rider'

const raw=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
type Ride=NonNullable<AvatarFrame['ride']>
function frame(length:number):AvatarFrame&{ride:Ride}{
  return {time:0,dt:1/90,speed:4,strafe:0,action:'ride',grounded:true,vertical:0,contact:1,
    steer:0,carry:null,held:null,charge:0,release:0,pitch:0,still:0,
    ride:{seat:[0,.74,.27],leftGrip:[-.23,.987,.27-length],rightGrip:[.23,.987,.27-length],
      leftRest:[-.09,.245,-.051],rightRest:[.09,.245,-.051]}}
}

for(const length of [.44,.56])test('rider / balance, gaze and positive bar contact at '+length+' m',()=>{
  const a=createAvatar(raw),f=frame(length)
  try{
    let gaze=0,lean=0,lastGaze=0,maxStep=0,contact=0,ankle=0
    for(let i=0;i<375;i++){
      const pitch=.55*Math.sin(2*Math.PI*i/180)
      a.root.rotation.set(pitch,0,0,'YXZ')
      f.time=i*f.dt
      f.vertical=f.speed*Math.sin(pitch)
      f.ride.air=i>150&&i<177?3:0
      a.update(f)
      const sight=new Vector3(0,0,-1).applyQuaternion(a.rig.head.quaternion).applyQuaternion(a.root.quaternion)
      const head=Math.asin(sight.y)
      gaze=Math.max(gaze,Math.abs(head))
      if(i>0)maxStep=Math.max(maxStep,Math.abs(head-lastGaze))
      lastGaze=head
      const trunk=a.rig.thorax.position.clone().sub(a.rig.hip.position).applyQuaternion(a.root.quaternion)
      if(pitch>.4)lean=Math.max(lean,Math.atan2(trunk.z,trunk.y))
      for(const k of ['L','R'] as const){
        const hand=a.rig[`hand${k}`]
        const palm=new Vector3(0,-.071,0).applyQuaternion(hand.quaternion).add(hand.position)
        palm.y-=.039
        contact=Math.max(contact,palm.distanceTo(new Vector3(...(k==='L'?f.ride.leftGrip:f.ride.rightGrip))))
        const rest=new Vector3(...(k==='L'?f.ride.leftRest:f.ride.rightRest)).add(new Vector3(0,.108,.076))
        ankle=Math.max(ankle,a.rig[`foot${k}`].position.distanceTo(rest))
      }
    }
    assert(gaze<.31&&maxStep<.024,JSON.stringify({gaze,maxStep}))
    assert(lean<.09,'hanging backwards '+lean)
    assert(contact<.009&&ankle<.003,JSON.stringify({contact,ankle}))
  }finally{a.dispose()}
})

test('rider / flight releases the saddle, landing loads the elbows, exit releases both',()=>{
  const trace=(hz:number)=>{
    const f=frame(.49),balance=new RiderBalance()
    const hold=(seconds:number,air:number,vy:number)=>{
      f.ride.air=air;f.vertical=vy
      for(let i=0;i<Math.round(seconds*hz);i++)balance.advance(f,1/hz,0,0)
    }
    hold(1,0,0);hold(.3,3,-3.67)
    const lift=balance.lift
    hold(.1,1,.1)
    const brace=balance.brace
    const bend=balance.lean
    hold(1,0,0)
    assert(Math.abs(balance.lift)+Math.abs(balance.lean)<.002)
    hold(.17,3,-2.8)
    balance.advance({...f,action:'free',ride:null},1/hz,0,0)
    assert.deepEqual([balance.lean,balance.lift,balance.gaze,balance.brace],[0,0,0,0])
    return {lift,brace,bend}
  }
  const a=trace(30),b=trace(90)
  assert(a.lift>.025&&a.brace>.39&&a.bend<-.033)
  assert(Math.abs(a.lift-b.lift)<.002&&Math.abs(a.brace-b.brace)<.12,JSON.stringify({a,b}))
})

test('rider / steering against a downhill grade while looking past either shoulder',()=>{
  const f=frame(.56),a=createAvatar(raw)
  try{
    let miss=0,stretch=1
    for(let i=0;i<360;i++){
      f.time=i*f.dt
      f.looking=1.52*Math.cos(i*Math.PI/120)
      const pitch=-.61+.22*Math.cos(i*Math.PI/90)
      a.root.rotation.set(pitch,0,0,'YXZ')
      f.steer=.55*Math.sin(i*Math.PI/90)
      const x=.23*Math.cos(f.steer),z=.23*Math.sin(f.steer)
      f.ride.leftGrip=[-x,.987,-.29+z]
      f.ride.rightGrip=[x,.987,-.29-z]
      f.vertical=f.speed*Math.sin(pitch)
      a.update(f)
      for(const k of ['L','R'] as const){
        const h=a.rig[`hand${k}`]
        const palm=new Vector3(0,-.071,0).applyQuaternion(h.quaternion).add(h.position)
        palm.y-=.039
        miss=Math.max(miss,palm.distanceTo(new Vector3(...(k==='L'?f.ride.leftGrip:f.ride.rightGrip))))
        stretch=Math.max(stretch,a.rig[`arm${k}`].scale.y)
      }
    }
    assert(miss<.001&&stretch<1.035,JSON.stringify({miss,stretch}))
  }finally{a.dispose()}
})
