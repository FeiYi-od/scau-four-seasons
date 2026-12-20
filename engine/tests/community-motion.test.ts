// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import R from '@dimforge/rapier3d-compat'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {dist,dot,forward,look,plane,vadd,wave,zero} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {DT,HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {bench} from '../src/systems/community/arrival'
import {advance,project,runLeg} from '../src/systems/community/motion'
import {matchGraph} from '../src/systems/community/routes'

await ready()
const campus=compile(loadSources('campus'),'campus')

function lane(t:TestContext){
  const w=new World(campus),p=w.physics
  t.after(()=>w.dispose())
  enterWorld(w,'dorm')
  const g=matchGraph(w.society.games.get('town.round')!.scrimmage)
  const id=g.roster[0],s=w.state.social!,m=s.people[id]
  for(const a of g.nodes)p.ensure(a)
  p.step(()=>{})
  const reset=(at:Vec,face:Vec)=>{
    m.p=[...at];m.v=zero();m.yaw=look(at,face);m.stride=.25
    bench(w,s,id,true)
  }
  return {w,p,g,id,m,reset}
}

test('match motion / every surveyed leg accelerates, brakes and stops on the supporting floor in both directions',t=>{
  const {w,g,id,m,reset}=lane(t)
  for(const [a,b] of g.edges)for(const [i,j] of [[a,b],[b,a]]){
    const dest=g.nodes[j],key=i+' → '+j
    reset(g.nodes[i],dest)
    const deadline=HZ*(2+plane(m.p,dest)/3)
    for(let step=0;step<deadline;step++){
      const v=m.v
      w.state.tick++
      assert(runLeg(w,id,m,dest,3.7),key)
      assert(Math.hypot(...m.v)<=3.701)
      assert(dist(v,m.v)<=13*DT,key+' changed velocity abruptly')
      if(step>0&&!Math.hypot(...m.v))break
    }
    assert.deepEqual(m.v,zero(),key)
    assert(plane(m.p,dest)<.012,key)
    assert(Math.abs(w.physics.support(m.p,.24,.31,[id])!.y+.014-m.p[1])<.002,key)
  }
})

test('match motion / a saved velocity carries a sprint around a corner without a frame reversal or oscillating at rest',t=>{
  const {w,p,g,id,m,reset}=lane(t)
  const n=g.nodes
  reset(n[18],n[19])
  for(let i=0;i<46;i++){
    assert(runLeg(w,id,m,n[19],3.72,n[20]))
    w.state.tick++
  }
  assert(Math.hypot(...m.v)>3.55)
  const save=JSON.parse(JSON.stringify(m))
  function traverse(){
    const route=[19,20,2,3],trace:number[][]=[]
    let carried=0,corner=0
    for(let i=0;i<6*HZ;i++){
      const v=m.v,yaw=m.yaw,dest=n[route[0]]
      w.state.tick++
      assert(runLeg(w,id,m,dest,3.72,n[route[1]]))
      assert(dist(v,m.v)<=13*DT)
      assert(Math.abs(wave(m.yaw-yaw))<6.5*DT)
      trace.push([...m.p,...m.v,m.yaw])
      if(plane(m.p,dest)<.065){
        if(route.length===1&&!Math.hypot(...m.v))break
        if(route[0]===19)carried=Math.hypot(...m.v)
        if(route[0]===20)corner=Math.hypot(...m.v)
        if(route.length>1)route.shift()
      }
    }
    assert(carried>3.4&&corner<1.25)
    assert(plane(m.p,n[3])<.012)
    assert.deepEqual(m.v,zero())
    return trace
  }
  const trace=traverse()
  Object.assign(m,save)
  assert.deepEqual(traverse(),trace)
  // A stop just behind the heel needs one adjustment, not a half turn.
  const yaw=m.yaw,goal=vadd(m.p,forward(yaw),-.075)
  for(let i=0;i<60;i++)assert(runLeg(w,id,m,goal,3.7))
  assert.equal(m.yaw,yaw)
  assert(plane(m.p,goal)<.012)
  assert.deepEqual(m.v,zero())
  assert.equal(p.standBlocker(m.p,[id],.094),null)
})

test('match motion / a real wall stops the runner, and a short withdrawal keeps the opponent in view',t=>{
  const {w,p,g,id,m,reset}=lane(t)
  const n=g.nodes
  reset(n[19],n[20])
  const z=m.p[2]+.95
  const wall=p.world.createCollider(R.ColliderDesc.cuboid(.85,1,.003).setTranslation(m.p[0],m.p[1]+1,z))
  p.step(()=>{})
  let stopped=0
  for(let i=0;i<HZ;i++){
    w.state.tick++
    if(!runLeg(w,id,m,n[20],3.7))stopped++
    project(w,id,m);p.step(()=>{})
    assert(dist(p.p(id),m.p)<.001)
    assert(m.p[2]<z-.27)
  }
  assert(stopped>20)
  assert.deepEqual(m.v,zero())
  p.world.removeCollider(wall,false)
  assert(runLeg(w,id,m,n[20],3.7))
  assert(Math.hypot(...m.v)<.11)
  reset(n[21],n[19])
  for(let i=0;i<49;i++){
    assert(runLeg(w,id,m,n[22],3.6,n[23],n[19]))
    assert(Math.cos(m.yaw-look(m.p,n[19]))>.85)
    assert(Math.hypot(...m.v)<2.4)
  }
  assert(dot(m.v,forward(m.yaw))<-1.9)
  const before=m.p
  for(let i=0;i<30;i++)assert(runLeg(w,id,m,undefined,0,undefined,n[19]))
  assert(plane(before,m.p)>.1&&plane(before,m.p)<.26)
  assert.deepEqual(m.v,zero())
})

test('match motion / a glancing shoulder at the circular arcade can clear the post during a round and on exit',t=>{
  const {w,g,p,m,id,reset}=lane(t)
  // Player weaving between both teams once left a participant here for
  // 401 ticks and unable to leave for the entire 3,360-tick observation.
  const foot:Vec=[828.2597674,-9.735855,-287.1520216],goal=g.nodes[21]
  for(const transit of [false,true]){
    reset(foot,goal)
    for(let tick=0;tick<HZ*2&&plane(m.p,goal)>.05;tick++){
      const before=m.p
      if(transit)advance(w,id,m,goal,2.45,{run:true})
      else runLeg(w,id,m,goal,3.2)
      project(w,id,m);p.step(()=>{});w.state.tick++
      assert(plane(m.p,before)<.038)
      assert.equal(p.standBlocker(m.p,[id],.094),null)
    }
    assert(plane(m.p,goal)<.05,'failed to clear the pillar')
  }
})
