// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {traverse} from '../scripts/inspection/entries/replay'
import {groundProbe} from '../src/adapters/mapGroundSite'
import {compile} from '../src/content/compiler'
import {freshRoads} from '../src/content/compileAtlas'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {WaterField} from '../src/content/water'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {RoadPlanner} from '../src/systems/roadPlanner'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,g=s.roads!
const original=freshRoads(def.atlas!)!,water=new WaterField(def.entities,s)
const planner=new RoadPlanner(s,def.entities)
const pin=(x:number,z:number):Vec=>[x,planner.surfaceAt(x,z),z]
const cases=[
  {name:'Ningyin',a:pin(-596,-335),b:pin(-549,-335),id:'surface.relief-steps-693383709.',at:[-577,-335]},
  {name:'channel',a:pin(-338,349),b:pin(-385,344),id:'surface.relief-walk-deck.',at:[-356,344]}
]
for(const {name,a,b,id,at:[u,v]} of cases){
  test(name+' / walk the actual planner turns, including both approaches and the tile seam',async()=>{
    await ready()
    const w=new World(def,true)
    try{
      for(const [start,end] of [[a,b],[b,a]]){
        const path=planner.route(start,end,{walkClearance:true,startRadius:.51,radius:.51})
        assert(path&&path.distance<52)
        const trip=traverse(w,path.points[0],path.points.at(-1)!,true,path.points.slice(1,-1))
        const note=JSON.stringify([start,trip.error,trip.end,trip.blockedBy])
        assert.equal(trip.stage,'complete',note)
        assert.deepEqual(trip.blockedBy,[],note)
        assert.equal(trip.air,0,note)
        assert.ok(trip.peak<.055&&trip.rise<.04,note)
        assert(trip.supports.some(f=>f.startsWith(id)))
        const avoid=new Set(g.walk!.cells.keys())
        const bypass=planner.route(start,end,{walkClearance:true,avoid})
        assert(!bypass||bypass.distance>100)
      }
    }finally{w.dispose()}
  })

  test(name+' / the new walking corridor cannot change driving costs, adjacent water or route modes',()=>{
    const k=g.cell(u,v),z=g.sampleZ(k)
    assert.equal(original.cost[k]&63,0)
    assert.equal(g.cost[k],original.cost[k])
    assert.equal(g.walkCost(k),17)
    assert(planner.allowed(k,{walkClearance:true}))
    assert(!planner.allowed(k,{riding:true}))
    assert(!planner.allowed(k,{avoid:new Set([k])}))
    const nav=groundProbe(def,s,water,[u,z]).navigation!
    assert.equal(nav.walkCost,17)
    assert.equal(nav.cost,0)
    assert.equal(nav.pedestrian,true)
    assert.equal(s.describe([u,nav.y,z]).walkCost,17)
    assert(s.levels(u,z).some(hit=>hit.id.startsWith(id)&&Math.abs(hit.y-nav.y)<.002))
    for(const x of [u-1,u,u+1]){
      for(const r of [-3,3]){
        const j=g.cell(x,v+r)
        assert.equal(g.walk?.cells.has(j),false)
        assert.equal(g.cost[j],original.cost[j])
      }
    }
    if(name==='channel')for(const x of [-357,-356]){
      assert(s.isWet(x,343)&&s.isWet(x,346))
      assert(!s.isWet(x,g.sampleZ(g.cell(x,v))))
    }
    const cross=()=>planner.route(a,b,{walkClearance:true})!.distance
    const drive=()=>planner.route(a,b,{riding:true})!.distance
    const first=cross(),other=drive()
    assert(other>150)
    assert.equal(cross(),first)
    assert.equal(drive(),other)
  })
}
