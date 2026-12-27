// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {roadFoot} from '../src/content/roadFoot'
import type {Vec} from '../src/content/schema'
import {surfaceFor,type SurfaceData} from '../src/content/surface'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {RoadPlanner} from '../src/systems/roadPlanner'

const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,g=s.roads!
const south=Array.from({length:8},(_,i)=>g.cell(69,561+i))
const east=Array.from({length:7},(_,i)=>g.cell(688+i,-434))

test('only the two surveyed ground lines beneath the buildings, with independent stale-source guards',()=>{
  // Node may expose the archive as a Buffer. Its slice() aliases the live map.
  const cost=new Uint8Array(g.cost),ports=new Uint8Array(g.portals)
  assert.deepEqual(roadFoot(s),new Map([...south,...east].map(k=>[k,17])))
  assert.deepEqual(cost,new Uint8Array(g.cost))
  assert.deepEqual(ports,new Uint8Array(g.portals))
  const view=(changes:Partial<SurfaceData>):SurfaceData=>Object.assign(Object.create(s),changes)
  assert.equal(roadFoot(view({roads:undefined})).size,0)
  const roads=Object.assign(Object.create(g),{cost})
  cost[east[2]]=0
  assert.deepEqual([...roadFoot(view({roads})).keys()],south)
  const changed=view({roadHeight:(x,z)=>s.roadHeight(x,z)+(x===69&&z===562 ? .01 : 0)})
  assert.deepEqual([...roadFoot(changed).keys()],east)
  const roof=view({levels:(x,z)=>s.levels(x,z).filter(q=>!q.id.includes('roof-1492101746.'))})
  assert.deepEqual([...roadFoot(roof).keys()],east)
})

test('the planner keeps the 128 restriction and produces continuous walkable routes in both directions',async()=>{
  const p=new RoadPlanner(s,d.entities),walk={walkClearance:true}
  for(const k of [...south,...east]){
    assert.equal(g.cost[k],128)
    assert(p.allowed(k,walk)&&!p.allowed(k,{riding:true})&&!p.allowed(k,{riding:true,wide:true}))
    assert(!p.allowed(k,{...walk,avoid:new Set([k])}))
  }
  for(const k of [g.cell(68,564),g.cell(70,564),g.cell(690,-435),g.cell(690,-433)])
    assert(!p.allowed(k,walk))
  await ready()
  const crossings:[Vec,Vec,number][]=[
    [[68,-.16,537],[69,-.185,585],south[3]],
    [[726,-9.85,-434],[678,-9.13,-434],east[3]]
  ]
  for(const [a,b,k] of crossings){
    const route=p.route(a,b,walk),back=p.route(b,a,walk)
    assert(route&&back&&route.distance<49&&back.distance<49)
    for(const path of [route,back]){
      const cells=path.points.slice(1).map((q,i)=>p.clear(path.points[i],q,{...walk,avoid:new Set([k])}))
      assert(cells.includes(false),'the route did not use the signed passage')
    }
    const world=new World(d,true)
    try{
      const trip=traverse(world,a,b,false,route.points.slice(1,-1))
      assert.equal(trip.stage,'complete',trip.error)
      assert.equal(trip.air,0)
      assert.deepEqual(trip.blockedBy,[])
      assert(trip.supports.length&&trip.supports.every(id=>id.startsWith('surface.ground.')))
    }finally{world.dispose()}
  }
})
