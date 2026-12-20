// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {wave} from '../src/kernel/math'
import {ease,FlightPath} from '../src/view/flightPath'
import {overfly} from '../src/view/flightCamera'

test('overflight preserves screen right through first person, wall, off-shoulder and chase lifts and landings',()=>{
  for(const aspect of [.65,1.75])for(const yaw of [-Math.PI,-1.7,0,1.13,Math.PI-.001]){
    const path=new FlightPath({p:[-210,9,135],yaw,pitch:0},{p:[156,0,370],yaw:yaw-2.75,pitch:-.1},aspect)
    for(const hither of [0,1])for(const pitch of [-1.25,-.1,1.12]){
      const frame=path.sample(hither),a=frame.yaw
      for(const [back,side] of [[-.15,.01],[0,0],[0,.03],[.25,-.42],[3.4,.12]]){
        const eye=new PerspectiveCamera(78,aspect)
        eye.rotation.set(pitch,a,0,'YXZ')
        eye.position.fromArray(frame.p).add(new Vector3(back*Math.sin(a)+side*Math.cos(a),1.6,back*Math.cos(a)-side*Math.sin(a)))
        const c=eye.clone(),last=c.quaternion.clone()
        for(let i=0;i<=60;i++){
          c.copy(eye,false)
          overfly(c,frame,ease(hither?1-i/60:i/60))
          const r=new Vector3(1,0,0).applyQuaternion(c.quaternion)
          assert.ok(Math.abs(wave(Math.atan2(-r.z,r.x)-a))<1e-6)
          if(i)assert.ok(last.angleTo(c.quaternion)<.25)
          if(i===(hither?0:60)){
            assert.ok(c.getWorldDirection(r).y<-.99999)
            assert.equal(c.fov,60)
          }else if(i===(hither?60:0))assert.ok(c.quaternion.angleTo(eye.quaternion)<1e-6)
          last.copy(c.quaternion)
        }
      }
    }
  }
})
