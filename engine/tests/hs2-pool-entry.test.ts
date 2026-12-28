// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {innerRidePoint} from '../src/content/hs2Inner'
import {contacts} from '../src/content/hs2Pool'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {parkingPose} from '../src/systems/chassis'

test('Track / only the two old returns at Four start at the upper fascia',()=>{
  const page={key:'surface.wall-ground.-42.-7',kind:'wall-ground',x:-1344,z:-224,length:6,offset:0}
  const p=Float32Array.from([
    -1341.2,-3.51,-222.4,-1342.5,20.83,-211.8,-1342.5,-3.51,-211.8,
    -1341.2,-3.51,-222.4,-1341.2,20.83,-222.4,-1342.5,20.83,-211.8,
    -1333,-3.51,-222.4,-1341.2,20.83,-222.4,-1341.2,-3.51,-222.4,
    -1333,-3.51,-222.4,-1333,20.83,-222.4,-1341.2,20.83,-222.4,
    -1342.5,-3.51,-211.8,-1324.8,20.83,-210.8,-1324.8,-3.51,-210.8,
    -1310.9,-3.51,-225.3,-1333,20.83,-222.4,-1333,-3.51,-222.4
  ])
  assert.deepEqual(contacts({...page,key:'surface.wall-ground.-42.-8'},p.slice()),p)
  const expected=p.slice()
  for(const i of [1,7,10,19,25,28])expected[i]=1.34
  const corrected=contacts(page,p.slice())
  assert.deepEqual(corrected,expected)
  assert.deepEqual(contacts(page,corrected),expected)
})

test('Track / both directions clear the turn below Four and the stone wall remains solid',async()=>{
  const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
  const at=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
  // F1269–73 cross the former west and north faces on consecutive legs.
  const path=[at(-1344.383,-215.015),at(-1343.108,-217.336),at(-1341.775,-219.829),
    at(-1340.601,-222.287),at(-1339.496,-224.927)]
  await ready()
  const w=new World(def,true)
  try{
    const bike=w.defs.get('fleet.blue')!
    w.physics.refresh(path[2])
    for(const p of path)w.physics.ensure(p)
    for(let i=1;i<path.length;i++){
      const p=path[i-1],q=path[i]
      for(const [a,b] of [[p,q],[q,p]]){
        assert(w.physics.canStand(a))
        const pose=parkingPose(w.physics,bike,a,look(a,b))
        assert(pose&&Math.abs(pose.p[1]-a[1])<.03)
        for(const mode of ['walk','ride'] as const){
          const hit=w.space.trace(a,b,mode)
          assert.equal(hit.status,'clear',JSON.stringify(hit.reason))
          assert.equal(hit.evidence,'live')
        }
      }
    }
    const wall=w.space.trace(path[2],[-1337.8,path[2][1],-218.4],'walk')
    assert.equal(wall.status,'blocked')
    assert.match(wall.reason?.id??'',/^surface\.hs2-outer-1-wall-/)
  }finally{w.dispose()}
})

test('Three / recessed west arcade stays below both stair heads in both directions',async()=>{
  const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
  const walk=(id:string)=>s.roads!.meta.roads.find(r=>r[0]===id)![4]
    .map(([x,z]):Vec=>[x,s.roadHeight(x,z),z])
  const west=walk('hs.walk.d03.1'),east=walk('hs.walk.d03.2')
  const at=(x:number)=>innerRidePoint(x)
  await ready()
  const w=new World(def,true)
  try{
    // The road and the covered passage share a grid cell at the returns.
    // Test the walkable level, including the space between the last step
    // and the pavement, without drawing a straight trace through a riser.
    const connect=(p:Vec[],limit:number,level=false)=>{
      w.physics.refresh(p[0])
      for(const a of p)w.physics.ensure(a)
      for(const a of p)assert(w.physics.canStand(a),a.join())
      const a=p[0],b=p.at(-1)!
      for(const [u,v] of [[a,b],[b,a]]){
        const route=w.space.route({point:v},'walk',u)
        assert(route.reachable&&route.distance<limit,JSON.stringify(route.reasons))
        if(level)for(const [,y] of route.points)assert(y< -2.5&&y> -3,'walk jumped to the upper parking lane')
      }
      if(level)for(let i=1;i<p.length;i++)for(const [u,v] of [[p[i-1],p[i]],[p[i],p[i-1]]]){
        const hit=w.space.trace(u,v,'walk')
        assert.equal(hit.status,'clear',JSON.stringify(hit.reason))
      }
    }
    connect(west,26,true)
    connect(east,8)
    connect([at(-1149),west.at(-1)!],8)
    connect([at(-1105.64),east.at(-1)!],8)
    connect([at(-1170),west[0]],15)
  }finally{w.dispose()}
})
