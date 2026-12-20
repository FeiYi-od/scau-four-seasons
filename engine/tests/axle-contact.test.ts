// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {Physics,ready} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {rollAxles} from '../src/systems/axles'
import {toVehicle} from '../src/systems/riding'

await ready()
const campus=compile(loadSources('campus'),'campus')
const spec=campus.entities.find(e=>e.id==='fleet.blue')!.ride!
// Front tyre witness from the plaza to dining recording, tick 12846.
// Keep the measured precision: rounding X by 0.3 mm masks the Rapier miss.
const point:Vec=[-389.99972325648037,-3.367002703702331,221.34340328530493]
const foot:Vec=[point[0],point[1],point[2]-spec.frontHub![2]]
const pose={p:foot,yaw:0,pitch:0,roll:0,steer:0}
const solve=(p:Physics,speed=0)=>rollAxles(p,spec,pose,foot,0,0,0,undefined,speed,DT/2)

test('axles / an actual shared edge supports the front tyre at rest and at cruising speed',()=>{
  const p=new Physics(campus,foot)
  try{
    const face=p.support(point)
    assert.ok(face)
    for(const speed of [0,5.5]){
      const result=solve(p,speed)
      assert.ok(typeof result!=='string',String(result))
      assert.equal((result.axles?.air??0)&1,0)
      const hub=toVehicle(spec.frontHub!,0,result.pitch)
      const bottom=result.p[1]+hub[1]-spec.wheelRadius
      assert.ok(Math.abs(bottom-face.y-.003)<.0001)
      assert.equal(result.p[0],foot[0])
      assert.equal(result.p[2],foot[2])
    }
  }finally{p.dispose()}
})

test('axles / a ray alone, an unrelated collider or an out-of-travel witness cannot support a wheel',()=>{
  const p=new Physics(campus,foot)
  try{
    const face=p.support(point)!
    for(const reply of [null,{id:'other',distance:.17},{id:face.id,distance:0},{id:face.id,distance:22}]){
      let attempts=0
      p.cast=(from,to,r,ignore,fixed,witness,refine)=>{
        assert.equal(r,spec.wheelRadius)
        assert.ok(fixed&&refine&&witness)
        assert.equal(from[0],point[0]);assert.equal(from[2],point[2])
        assert.equal(to[0],point[0]);assert.equal(to[2],point[2])
        if(++attempts===1)return null
        assert.ok(from[1]-to[1]<r)
        return reply
      }
      assert.equal(solve(p),'road.edge')
      assert.equal(attempts,2)
    }
    p.support=()=>undefined
    p.cast=()=>assert.fail('no supporting face')
    assert.equal(solve(p),'road.edge')
  }finally{p.dispose()}
})
