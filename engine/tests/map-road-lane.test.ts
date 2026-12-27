// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Sample} from '../src/content/roadCrossing'
import {surveyedLane} from '../src/content/roadLane'
import {surfaceFor,type SurfaceData} from '../src/content/surface'
import {RoadPlanner} from '../src/systems/roadPlanner'

const campus=compile(loadSources('campus'),'campus')
const s=surfaceFor(campus)!,g=s.roads!

test('Taishan 1st Road / both directions stay on the registered service road at the laboratory lip',()=>{
  const planner=new RoadPlanner(s,campus.entities)
  const row=(z:number)=>[816,817,818,819,820].map(x=>g.at(x,z))
  assert.deepEqual(row(550),[64,12,10,12,64])
  for(const z of [549,551])assert.deepEqual(row(z),[93,93,91,93,93])
  for(const x of [817,818,819]){
    const k=g.cell(x,550)
    assert(planner.allowed(k,{walkClearance:true})&&planner.allowed(k,{riding:true,wide:true}))
    assert(!planner.allowed(k,{avoid:new Set([k])}))
  }
  for(const opt of [{walkClearance:true},{riding:true,wide:true}]){
    for(const [u,v] of [[545,555],[536,566],[500,640]])for(const [a,b] of [[u,v],[v,u]]){
      const r=planner.route(planner.point(g.cell(818,a)),planner.point(g.cell(818,b)),opt)
      assert(r&&r.distance<Math.abs(b-a)+.5&&r.startGap===0&&r.endGap===0)
      assert(r.points.every(([x,,z])=>Math.abs(z-550)>10||Math.abs(x-818)<=1))
    }
  }
})

// Isolate each malformed input from the compiled world's tables and caches.
function previous(){
  const roads=Object.assign(Object.create(g),{cost:g.cost.slice(),portals:g.portals.slice(),survey:undefined})
  for(const x of [817,818,819])roads.cost[g.cell(x,550)]=64
  return Object.assign(Object.create(s),{roads}) as SurfaceData
}
test('Taishan lane / reject a changed wall, detached pavement or competing restriction before writing',()=>{
  const wall=previous(),bed=previous(),limited=previous()
  wall.triangles=row=>{
    const v=s.triangles(row).slice()
    if(row.key==='surface.wall-urban.25.17'){
      const i=v.findIndex((n,i)=>i%3===2&&Math.round(n*100)===55014&&Math.round(v[i-1]*100)===-84)
      assert(i>0)
      v[i-1]+=.2
    }
    return v
  }
  const levels=bed.levels.bind(bed)
  bed.levels=(x,z)=>x===819.5&&z===552?[]:levels(x,z)
  limited.roads!.cost[g.cell(819,550)]=128
  for(const [d,reason] of [[wall,/Stale Taishan lane/],[bed,/Detached Taishan lane/],
    [limited,/Conflicting Taishan road cost/]] as const){
    const roads=d.roads!,cost=roads.cost.slice(),ports=roads.portals.slice()
    const unused:Sample=()=>assert.fail('unexpected projection before source validation')
    assert.throws(()=>surveyedLane(d,unused),reason)
    assert.deepEqual(roads.cost,cost)
    assert.deepEqual(roads.portals,ports)
  }
})

test('Taishan lane / query the flat laboratory paving and retain the original bed and other crossings',()=>{
  for(const z of [552,572,576,592,608,618])for(const x of [817,818,819]){
    const hit=g.survey?.(x,z)
    assert(hit&&hit.way==='205493508.0'&&'isBridge'in hit&&hit.isBridge===false)
    assert(hit.id.startsWith('surface.relief-steps-205381523.'))
    assert(Math.abs(hit.y+.84)<.0001&&hit.y>s.height(x,z))
    assert.equal(s.roadHeight(x,z),hit.y)
  }
  for(const [x,z] of [[813,572],[815,572],[822,592],[818,549],[818,623]])assert.equal(g.survey?.(x,z),undefined)
  assert.equal(g.survey?.(-440,-217)?.way,'205495144.0')
})

test('Taishan lane / the east wheel follows only the signed south approach back to the bank',()=>{
  const row=s.pages.get(s.cell(820.75,624))?.find(r=>r.key==='surface.relief-steps-205381523.25.19')
  assert(row&&row.length===90)
  const ground=s.height(820.75,624)
  assert(Math.abs(ground+.9375)<.0001)
  const v=s.triangles(row)
  if(!v.some((value,i)=>i%3===2&&v[i-2]>820&&value>625)){
    // The previous packet stops at the lip. Never invent a continuation.
    assert.equal(g.survey?.(820.75,624),undefined)
    assert.equal(s.roadHeight(820.75,624),ground)
    return
  }
  const planner=new RoadPlanner(s,campus.entities)
  assert(Math.abs(s.roadHeight(820.75,624)+.89)<.0001)
  // The stored rim is Float32. The lower bank must not supply a
  // second standing height on the shared edge with the flat paving.
  for(const x of [820.8,820.95,821,821.1]){
    const ledge=s.levels(x,Math.fround(622.84))
    assert.equal(ledge.length,1)
    assert(Math.abs(ledge[0].y+.84)<.0001)
  }
  for(const x of [820.5,820.71,820.75]){
    let last=s.roadHeight(x,622.83)
    for(let k=0;k<=317;k++){
      const z=622.84+k*.01,y=planner.surfaceAt(x,z),levels=s.levels(x,z)
      assert.equal(levels.length,1)
      assert(Math.abs(levels[0].y-y)<.005&&Math.abs(y-last)<.002)
      assert(!s.isWet(x,z)&&s.height(x,z)<=y+.0001)
      last=y
    }
  }
  for(const [x,z] of [[819.9,623],[821.2,623],[820.75,626.01]])assert.equal(g.survey?.(x,z),undefined)
})
