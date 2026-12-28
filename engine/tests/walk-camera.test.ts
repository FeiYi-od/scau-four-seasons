// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {World} from '../src/kernel/world'
import {panSensor,sensorAim,type PhoneLens} from '../src/systems/phoneAim'
import {exchangePitch} from '../src/systems/walkFrame'
import {phoneFrame} from '../src/view/phoneLens'

test('third person, eye and saved actor aim are reversible, including upward and downward look',()=>{
  for(const pitch of [-1.25,-.38,0,.061,.28,.74,1.12]){
    let aim=pitch
    for(let i=0;i<40;i++){
      const first=i%2===1
      aim=exchangePitch(exchangePitch(aim,first),first)
    }
    assert(Math.abs(aim-pitch)<1e-12)
  }
})

test('photography can change the picture without changing the actor, home view or other lens',()=>{
  const actor=Object.freeze({yaw:.4,pitch:.061})
  const lens:PhoneLens={side:'rear',zoom:1}
  const w={actor,eye:[1,1.61,3]} as unknown as World
  const rear=()=>phoneFrame(w,lens,[1,1.52,3],.4,16/9)
  const initial=rear()
  panSensor(lens,actor,.6,-.24)
  const photo=rear()
  assert.notDeepEqual(photo.q,initial.q)
  assert.deepEqual(photo.p,initial.p)
  lens.side='selfie'
  assert.deepEqual(sensorAim(lens,actor),actor)
  panSensor(lens,actor,4,8)
  const front=sensorAim(lens,actor)
  assert(Math.abs(front.yaw-actor.yaw)<.5&&front.pitch>=-.671)
  lens.side='rear'
  assert.deepEqual(rear(),photo)
  assert.deepEqual(sensorAim({side:'rear',zoom:1},actor),actor)
  assert.deepEqual(actor,{yaw:.4,pitch:.061})
})

test('telephoto panning is finer and large touch swipes cannot invert the sensor',()=>{
  const a={yaw:.5,pitch:0},lens:PhoneLens={side:'rear',zoom:2}
  panSensor(lens,a,.2,.4)
  const aim=sensorAim(lens,a)
  assert(Math.abs(aim.yaw-.4)<1e-9&&Math.abs(aim.pitch+.2)<1e-9)
  panSensor(lens,a,-100,50)
  const limit=sensorAim(lens,a)
  assert(Math.abs(limit.yaw)<=Math.PI&&Math.abs(limit.pitch)<Math.PI/2)
})
