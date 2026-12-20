// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {surveyFaces} from '../scripts/campus/triangles'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {clamp,dist,look,plane} from '../src/kernel/math'

await ready()
const def=compile(loadSources('campus'),'campus')

test('district paths / bypass both old shortcuts through the stadium wall and retain the east gate',()=>{
  const w=new World(def)
  try{
    w.advance(24)
    const nav=w.space.navigation,road=nav.outdoor!,grid=road.roads
    const snapshot=()=>JSON.stringify([w.state,w.events.seq,w.recording,[...w.physics.stream!.active.keys()]])
    const before=snapshot()
    const point=(x:number,z:number):Vec=>[x,road.surfaceAt(x,z),z]
    for(const z of [346,365]){
      const cell=grid.cell(673,z)
      assert(grid.cost[cell]&63,'old road lattice no longer crosses the wall')
      assert(!road.allowed(cell)&&!road.allowed(cell,{riding:true}))
      assert(!road.clear(point(667,z),point(676,z)))
    }
    assert(road.clear(point(667,447),point(676,447)),'open east passage')
    for(const stop of ['north','field']){
      const id='district.weststand.'+stop
      for(const mode of ['walk','ride'] as const){
        const route=nav.to(id,w.actor.p,mode)
        assert(route.reachable&&!route.approach&&dist(route.points.at(-1)!,w.position(id))<.1)
        for(let i=1;i<route.points.length;i++){
          const a=route.points[i-1],b=route.points[i]
          // The signed entrances to the plaza and the stair are outside
          // the one metre street lattice. Check the wall crossing itself.
          if(Math.max(a[0],b[0])<669||Math.min(a[0],b[0])>676||Math.min(a[2],b[2])>443)continue
          assert(road.clear(a,b),JSON.stringify({id,a,b}))
        }
        if(stop==='north'&&mode==='ride'){
          assert(route.parking&&plane(route.parking,w.position(id))>2.5)
          assert(route.via.includes('walk.'+id))
        }
      }
    }
    assert.equal(snapshot(),before)
  }finally{w.dispose()}
})

test('district paths / travel to the dry west approach of TS-007 and walk to its stairs',()=>{
  // Locate the step on the same level-1 triangles the renderer receives.
  const faces=surveyFaces(([level,,,,x0,,z0,x1,,z1])=>{
    if(level!==1||x0>743||x1<742||z0>433||z1<428)return
    return (x,y,z)=>x>742&&x<743&&y> -3.2&&y< -2.3&&z>428&&z<433
  })
  const front=faces.map(t=>t.points).filter(t=>t.every(([x])=>Math.abs(x-742.96)<.05)&&
    Math.max(...t.map(q=>q[2]))-Math.min(...t.map(q=>q[2]))>4).flat()
  assert(front.length>0,'west steps changed')
  const xs=front.map(q=>q[0]),zs=front.map(q=>q[2])
  const x=Math.min(...xs),z=(Math.min(...zs)+Math.max(...zs))/2
  const w=new World(def),a=w.actor,nav=w.space.navigation
  try{
    const id='campus.cafe',p=w.position(id)
    assert(w.defs.get('campus.plot.205495147')!.plot!.entries.includes(id))
    assert.equal(w.physics.water.at(730,454)?.body.id,'district.eastpool.lanes')
    assert(x-p[0]>2.8&&x-p[0]<3.1&&Math.abs(p[2]-z)<.01)
    assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
    w.advance(24)
    assert.equal(w.locality.at(a.p).reference,id)
    assert(Math.abs(a.p[1]-nav.outdoor!.surfaceAt(p[0],p[2]))<.025)
    const apron:Vec=[x-.53,nav.outdoor!.surfaceAt(x-.53,z),z]
    for(const goal of [apron,p]){
      const plan=nav.toPoint(goal)
      assert(plan.reachable&&!plan.approach&&dist(plan.points.at(-1)!,goal)<.05)
      for(const target of plan.points.slice(1)){
        for(let i=0;plane(a.p,target)>.08;i++){
          assert(i<180,JSON.stringify({at:a.p,target}))
          w.request({type:'look',yaw:look(a.p,target),pitch:0},'agent')
          w.request({type:'move',forward:clamp(1.8*plane(a.p,target),.18,1),right:0},'agent')
          const prev:Vec=[...a.p]
          for(const e of w.step())assert(!['actor.travelled','actor.recovered','command.rejected'].includes(e.type))
          assert(dist(a.p,prev)<.05&&a.grounded&&!a.water)
        }
      }
      w.run({type:'move',forward:0,right:0})
      w.advance(20)
      assert(a.grounded&&!a.water&&dist(a.p,goal)<.15)
    }
  }finally{w.dispose()}
})
