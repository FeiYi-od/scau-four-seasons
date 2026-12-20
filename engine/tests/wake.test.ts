// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {Wakes} from '../src/systems/wake'
import type {Splash} from '../src/systems/fluid'
import {slopes} from '../src/view/water/waves'

const sample=(x:number,speed:number,depth=.35):Map<string,Splash>=>new Map([['ball',
  {id:'harbour',at:[x,0,8],level:0,immersion:depth,speed,vertical:-.33}]])

test('a wake follows actual motion, not dry, resting or sunken shapes',()=>{
  const trail=new Wakes(),dry=new Map()
  trail.record(4,dry,sample(1,5))
  assert.equal(trail.samples.length,1)
  assert.equal(trail.samples[0].impulse,true)
  for(let t=5;t<19;t++)trail.record(t,sample(t-1,2),sample(t,2))
  assert.equal(trail.samples.length,2)
  assert.deepEqual(trail.samples.at(-1)!.heading,[1,0])
  for(let t=20;t<=120;t++)trail.record(t,sample(t-1,0),sample(t,0))
  trail.record(130,sample(4,1,1.68),sample(4,1,1.7))
  assert.equal(trail.samples.length,2)
  trail.record(140,sample(5,1),dry)
  assert.equal(trail.samples.at(-1)!.impulse,true)
  trail.record(500,dry,dry)
  assert.equal(trail.samples.length,0)
})

test('long, busy interactions retain only a bounded trail, and reset does not emit an impact',()=>{
  const trail=new Wakes()
  for(let t=1;t<920;t++)trail.record(t,new Map(),sample(7,1))
  assert.equal(trail.samples.length,96)
  trail.clear()
  trail.record(923,sample(1,1),sample(1.1,1))
  assert.equal(trail.samples.length,0)
})

test('periodic lake slopes are reproducible, finite and independent of map coordinates',()=>{
  const a=slopes(),b=slopes()
  try{
    const bytes=a.image.data as Uint8Array
    assert.deepEqual(bytes,b.image.data)
    const mid=bytes.reduce((v,x)=>v+x,0)/bytes.length
    assert.ok(mid>126&&mid<130)
    assert.ok(bytes.filter((x,i)=>i%4!==3&&(x===0||x===255)).length<bytes.length*.01)
  }finally{a.dispose();b.dispose()}
})
