// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {ExchangePose} from '../src/online/exchange'
import type {RoomFrame} from '../src/online/types'
test('food exchange turns the nearest pair, then releases the pose without rewriting player input',()=>{
  const f:RoomFrame={tick:0,actors:['p1','p2','p3'].map((id,i)=>({id,name:id,p:[i,0,0],yaw:0,speed:0,mode:'foot'})),events:[],
    parcel:{holder:'p1',first:'p1',since:0,offerUntil:720}}
  const pose=new ExchangePose()
  for(let n=0;n<9;n++)pose.sample(f,n*50)
  assert.ok(Math.abs(pose.facing('p1')!+Math.PI/2)<.001)
  assert.ok(Math.abs(pose.facing('p2')!-Math.PI/2)<.001)
  assert.equal(pose.facing('p3'),undefined)
  assert.deepEqual(f.actors.map(a=>a.yaw),[0,0,0])
  f.parcel={holder:'p2',first:'p1',accepted:'p2',since:0}
  pose.sample(f,500)
  assert.ok(pose.facing('p1'))
  f.actors[0].speed=1.1
  pose.sample(f,550)
  assert.equal(pose.facing('p1'),undefined)
  for(let n=12;n<36;n++)pose.sample(f,n*50)
  assert.equal(pose.facing('p2'),undefined)
})

test('a person already signed up for sports cannot draw the handover away from the recipient',()=>{
  const f:RoomFrame={tick:0,actors:['giver','busy','free'].map((id,i)=>({id,name:id,p:[i,0,0],yaw:0,speed:0,mode:'foot'})),events:[],
    offer:{host:'busy',sport:'football',format:'versus',ready:[],extra:[],ends:3900},
    parcel:{holder:'giver',first:'giver',since:0,offerUntil:720}}
  const pose=new ExchangePose()
  for(let n=0;n<9;n++)pose.sample(f,n*50)
  assert.equal(pose.facing('busy'),undefined)
  assert.ok(Math.abs(pose.facing('free')!-Math.PI/2)<.001)
})
