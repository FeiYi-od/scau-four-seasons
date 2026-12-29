// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {innerRidePoint} from '../src/content/hs2Inner'
import {contacts} from '../src/content/hs2Pool'
import {onRoad} from '../src/content/huashanAvenue'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {parkingPose} from '../src/systems/chassis'

test('Pool / engineering side-step travel settles on the widened lane at its signed XZ',async()=>{
  await ready()
  const id='campus.engineering',def=compile(loadSources('campus'),'campus')
  const w=new World(def,true)
  try{
    const source=def.entities.find(q=>q.id===id)!.p
    const anchor=w.defs.get(id)!,[x,y,z]=anchor.p
    assert.deepEqual(source,[-1367.75,-.267,-137.25])
    assert.equal(x,source[0])
    assert.equal(z,source[2])
    assert(Math.abs(y-.1195)<.001)
    const target=w.landing(anchor)
    w.physics.ensure(target.p)
    const hit=w.physics.support(target.p,.25,1.6)
    assert(hit?.id.startsWith('surface.hs2-pool-drive-deck-')&&Math.abs(hit.y-y)<.001)
    assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
    w.advance(54)
    const p=w.actor.p
    assert(w.actor.grounded&&Math.hypot(p[0]-x,p[1]-y,p[2]-z)<.03)
    assert.deepEqual(def.entities.find(q=>q.id===id)!.p,source)
  }finally{w.dispose()}
})

test('Pool and Engineering / old standing saves follow the same concrete through the change of grade',async()=>{
  await ready()
  const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,w=new World(def,true)
  try{
    // Positions after settling on the former pour at F0797, F0808,
    // F0834 and the engineering landing. The last five points cover
    // the pool bend, Engineering apron, steep lane and bare approach.
    const blank=w.save()
    for(const [x,y,z,apron] of [[-1365.0282,2.18062,-79.40044],[-1365.05164,.35833,-117.34933],
      [-1363.10876,-2.69486,-181.12759],[-1367.75,-.21971,-137.25],[-1361.4,1.7948,-55],
      [-1290.65,1.156221,-89.56,2.264871],[-1286.81,.835679,-87.86],
      [-1281.69,1.767391,-103.5],[-1280.73,.3253,-69.5]]){
      w.load(blank)
      const h=apron??s.roadHeight(x,z)
      assert(w.run({type:'visit',p:[x,h+.015,z],yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(24)
      assert(w.actor.grounded)
      const old=w.save(),p=old.state.actor.p
      p[1]=y
      old.state.lastSafe.p=[...p]
      assert.equal(w.resume(old),'exact')
      const q=w.actor.p
      assert.equal(q[0],p[0]);assert.equal(q[2],p[2])
      assert(Math.abs(q[1]-h-.015)<.003)
      assert.deepEqual(w.state.lastSafe.p,q)
      assert.equal(w.resume(w.save()),'exact')
      assert.deepEqual(w.actor.p,q)
      w.advance(54)
      assert(w.actor.grounded&&Math.abs(w.actor.p[1]-h)<.025)
      const unrelated=structuredClone(old)
      unrelated.state.actor.p[1]+=.094
      w.resume(unrelated)
      assert.deepEqual(w.actor.p,unrelated.state.actor.p)
    }
  }finally{w.dispose()}
})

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

test('Track / the turn into One follows the finished brick apron across both tyre lines',()=>{
  const s=surfaceFor(compile(loadSources('campus'),'campus'))!
  const side=onRoad(s,'614119191.0'),through=onRoad(s,'865860585.0')
  const check=(point:(i:number)=>Vec,n:number)=>{
    let previous:number|undefined,overlap=0
    for(let i=0;i<=n;i++){
      const [x,,z]=point(i),y=s.roadHeight(x,z),levels=s.levels(x,z)
      const drive=levels.find(p=>p.id.startsWith('surface.hs2-pool-drive-deck'))
      const apron=levels.find(p=>p.id.startsWith('surface.hs2-inner-walk1-deck-'))
      if(drive&&apron)overlap++
      assert(drive||apron,'missing paving at '+[x,z])
      const top=Math.max(drive?.y??-Infinity,apron?.y??-Infinity)
      assert(Math.abs(y-top)<.001,'buried contact at '+[x,z,y,top])
      if(previous!==undefined)assert(Math.abs(y-previous)<.01,'ledge at '+[x,z,previous,y])
      previous=y
    }
    assert(overlap>0,'missed the joint')
  }
  for(const d of [-1.1,-.58,0,.58,1.1]){
    check(i=>side.at(i*.05,d),116)
    for(let i=0;i<=240;i++){
      const [x,,z]=through.at(34+i*.05,d)
      const drive=s.levels(x,z).find(p=>p.id.startsWith('surface.hs2-pool-drive-deck'))
      assert(drive&&Math.abs(drive.y-s.roadHeight(x,z))<.001,'through lane at '+[x,z])
    }
  }
  // F1273–74 cross the two decks obliquely, just inside the tiled return.
  check(i=>[-1338.547+2.633*i/64,0,-226.39-1.729*i/64],64)
  // F0912–14. The old 3.25 m return put pavement on the concrete.
  // Check that the old point is now road, then test the raised edge
  // at the same Z on the outside of the turn.
  const old=s.levels(-1335.1,-236.8)
  const drive=old.find(p=>p.id.startsWith('surface.hs2-pool-drive-deck'))
  assert(drive&&s.roadHeight(-1335.1,-236.8)===drive.y)
  assert(!old.some(p=>p.id.startsWith('surface.hs2-inner-walk1-deck-')&&p.y>drive.y+.01))
  for(const [x,z] of [[-1338.2,-225.6],[-1333.41,-236.8]]){
    const levels=s.levels(x,z)
    const drive=levels.find(p=>p.id.startsWith('surface.hs2-pool-drive-deck'))
    const walk=levels.find(p=>p.id.startsWith('surface.hs2-inner-walk1-deck-'))
    assert(drive&&walk&&walk.y>drive.y+.09)
    assert.equal(s.roadHeight(x,z),drive.y)
  }
})

test('Track / both directions clear the turn below Four and the stone wall remains solid',async()=>{
  const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
  const at=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
  // F1269–74 cross the former west and north faces and turn onto the apron.
  const path=[at(-1344.383,-215.015),at(-1343.108,-217.336),at(-1341.775,-219.829),
    at(-1340.601,-222.287),at(-1339.496,-224.927),at(-1338.547,-226.39),
    at(-1338.136,-226.66),at(-1335.914,-228.119)]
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
