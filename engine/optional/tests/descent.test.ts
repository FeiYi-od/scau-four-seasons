// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import type {Vec} from '../../src/content/schema'
import {DT,G,HZ} from '../../src/kernel/protocol'
import {dot,forward,plane,right,vadd,wave} from '../../src/kernel/math'
import {along,autoOpen,boarding,descend,itinerary,leaveCabin,touchdown} from '../breakout/flight'
import {Network} from '../breakout/lanes'

const net=new Network({coords:[],edges:[],stops:[],sites:[],area:[-1600,-990,3200,1980]})
const ground:Vec=[66,0,-64]
const line=itinerary(net,{p:ground,label:'操场'},()=>.4)
const neutral:Vec=[0,0,0]

test('descent / retain airspeed on exit, load the canopy progressively and flare into the mark',()=>{
  for(const height of [0,15,45]){
    const goal:Vec=[ground[0],height,ground[2]]
    const leg=itinerary(net,{p:goal,label:'操场'},()=>.4)
    const d=boarding(leg)
    let p=along(leg,leg.release)
    const v=leaveCabin(d,leg)
    assert.ok(Math.abs(dot(v,leg.axis)-plane(leg.from,leg.to)/leg.seconds)<.001)
    assert.ok(dot(v,right(leg.yaw))>1)
    let opened=-1,release=0,mid=0,load=0,brake=0,speed5=0,landing=0
    for(let i=0;i<24*HZ&&p[1]>height;i++){
      const alt=p[1]-height,t=i*DT
      if(opened<0&&alt<=autoOpen){opened=t;release=d.sink}
      const before=d.sink
      const u=opened<0?-1:t-opened
      const velocity=descend(d,p,alt,t,u,release,neutral,goal)
      velocity[1]-=G*DT
      p=vadd(p,velocity,DT)
      if(u>.55&&u<.95&&d.inflation>.1&&d.inflation<.9)mid++
      if(u>=0){load=Math.max(load,d.snatch);brake=Math.max(brake,(before-d.sink)/DT)}
      if(alt>=5)speed5=d.speed
      landing=t
    }
    assert.ok(landing>14&&landing<20&&release>=30)
    assert.ok(mid>30&&load>.95&&brake>15&&brake<31)
    assert.ok(speed5>2.5,'the canopy must still glide, not hover')
    assert.ok(d.sink<1.5&&d.flare>.99&&d.speed<1)
    assert.ok(plane(p,goal)<.5,'missed the landing mark')
    touchdown(d,0);assert.equal(d.touch,0)
    touchdown(d,.57);assert.equal(d.touch,1)
  }
})

test('descent / an early opening and a right brake produce a banked turn, not a strafe',()=>{
  const d=boarding(line)
  leaveCabin(d,line)
  let p=along(line,line.release)
  function step(t:number,u:number,sink:number){
    const v=descend(d,p,p[1],t,u,sink,neutral)
    v[1]-=G*DT
    p=vadd(p,v,DT)
  }
  for(let i=0;i<HZ;i++)step(i*DT,-1,0)
  const pull=d.sink
  assert.ok(pull>8&&pull<12)
  for(let i=0;i<2*HZ;i++)step(1+i*DT,i*DT,pull)
  const start=d.heading
  for(let i=0;i<68;i++){
    const prev=d.heading
    const v=descend(d,p,p[1],3+i*DT,2+i*DT,pull,right(line.yaw))
    assert.ok(Math.abs(wave(prev-d.heading))<1.5*DT)
    assert.ok(Math.abs(dot(v,forward(d.heading))-d.speed)<.001)
    v[1]-=G*DT
    p=vadd(p,v,DT)
  }
  assert.ok(d.bank>.8&&wave(start-d.heading)>.6)
  for(let i=0;i<HZ;i++)descend(d,p,p[1],4+i*DT,3+i*DT,pull,neutral)
  assert.ok(Math.abs(d.bank)<.025)
})

test('descent / reflected approaches retain room for a manual exit at all four corners',()=>{
  for(const x of [-1562,1562])for(const z of [-952,952])for(const seed of [.1,.9]){
    const p:Vec=[x,0,z]
    const leg=itinerary(net,{p,label:'校园边界'},()=>seed)
    const release=along(leg,leg.release)
    assert.ok(Math.abs(leg.from[0])<1600&&Math.abs(leg.from[2])<990)
    assert.ok(leg.release>6&&plane(release,p)>165)
  }
})
