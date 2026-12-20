// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import type {Quat,Vec} from '../src/content/schema'
import {dist,euler,norm,vadd,yawQ} from '../src/kernel/math'
import {angularDrive,composeQ,gripAt,placeHandPose,poseAtGrip,rotateBy} from '../src/systems/handPose'

test('prop centres and both grip observations share the facing frame under a general rotation',()=>{
  const p:Vec=[.24,1.13,-.471],grip:Vec=[.04,-.265,.026],at:Vec=[6,.08,11]
  for(const yaw of [0,Math.PI*.5,-2.7,3.13]){
    const q=euler([1.07,.491,-2.62]),pose=poseAtGrip(p,q,grip)
    assert(dist(gripAt(pose,grip),p)<1e-9)
    const world=placeHandPose(pose,at,yaw)
    assert(dist(gripAt(world,grip),vadd(at,rotateBy(p,yawQ(yaw))))<1e-9)
    assert(Math.abs(norm(rotateBy(grip,world.q))-norm(grip))<1e-9)
  }
})

test('the angular drive sees quaternion signs as equivalent, takes the short turn and stays bounded',()=>{
  const q=euler([.2,.7,-.6]),opposite=(v:Quat)=>v.map(x=>-x) as Quat
  const goal=composeQ(yawQ(.2),q)
  assert(dist(angularDrive(q,goal),[0,3.8,0])<1e-9)
  assert(dist(angularDrive(q,goal),angularDrive(opposite(q),goal))<1e-9)
  assert.equal(norm(angularDrive(q,opposite(q))),0)
  assert(dist(angularDrive(yawQ(3.14),yawQ(3.15)),[0,.19,0])<1e-9)
  assert.equal(norm(angularDrive(yawQ(0),yawQ(3),6)),6)
  assert(dist(angularDrive(yawQ(0),[1,0,0,0]),angularDrive(yawQ(0),[-1,0,0,0]))<1e-9)
})
