// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Navigation} from '../src/systems/route'
import type {Vec} from '../src/content/schema'
import {dist,plane,delta,vadd,look,wave,clamp} from '../src/kernel/math'

await ready()
const def=compile(loadSources('campus'),'campus')

test('pin routing / water, structures, actual bridge decks, wrong elevations and outside bounds',()=>{
  const w=new World(def)
  try{
    w.advance(20)
    const nav=new Navigation(w),road=nav.outdoor!,data=road.data
    const pin=(x:number,z:number):Vec=>[x,road.surfaceAt(x,z),z]
    const before=JSON.stringify([w.state,w.recording,w.events.seq])
    const wet=pin(1037.798,-385.746)
    assert(data.isWet(wet[0],wet[2]))
    for(const goal of [wet,pin(-712,-89),pin(102,466)]){
      const path=nav.toPoint(goal),last=path.points.at(-1)!
      assert(path.reachable&&path.approach)
      assert(dist(last,goal)>1&&!w.physics.outside(last))
    }
    for(const goal of [pin(417,480),pin(1037.798,-377.746),pin(1030.297,-482.3365),pin(620.2,483.4)]){
      const path=nav.toPoint(goal)
      assert(path.reachable&&!path.approach)
      assert(dist(path.points.at(-1)!,goal)<.06)
      for(let i=1;i<path.points.length;i++){
        const a=path.points[i-1],b=path.points[i],n=Math.ceil(plane(a,b)/.25)
        for(let j=0;j<n;j++){
          const p=vadd(a,delta(b,a),j/n)
          assert(!w.physics.outside(p))
          assert(Math.abs(road.surfaceAt(p[0],p[2])-p[1])<.16)
        }
      }
    }
    assert.equal(nav.toPoint([417,data.height(417,480),480]).blocked,'road.level')
    for(const point of [pin(1580,700),pin(1800,23),pin(NaN,0)]){
      const trip=nav.toPoint(point)
      assert(!trip.reachable&&trip.points.length===1&&Number.isFinite(trip.distance))
    }
    assert.equal(JSON.stringify([w.state,w.recording,w.events.seq]),before)
  }finally{w.dispose()}
})

test('road routes / check both cells at diagonals, do not reuse stale visits on a detour',()=>{
  const w=new World(def)
  try{
    const road=new Navigation(w).outdoor!,g=road.roads
    const a=road.point(g.cell(113,481)),b=road.point(g.cell(114,482))
    assert(road.clear(a,b))
    for(const k of [g.cell(114,481),g.cell(113,482)]){
      const avoid=new Set([k])
      assert(!road.clear(a,b,{avoid})&&!road.clear(b,a,{avoid}))
    }
    const goal=road.point(g.cell(596,-261)),trip=road.route(w.actor.p,goal)
    assert(trip&&trip.visits<100000&&trip.distance<2100)
    assert(trip.points.slice(1).every((p,i)=>road.clear(trip.points[i],p)))
    assert.equal(road.route(a,b)?.points.length,2)
  }finally{w.dispose()}
})

test('mixed routes / full paths to every travel anchor, optional safe stops only before rough ground',()=>{
  const w=new World(def)
  try{
    w.advance(24)
    const id='fleet.blue'
    w.run({type:'summon',id});w.run({type:'ride',id});w.advance(w.actor.transition!.duration+2)
    const nav=new Navigation(w),road=nav.outdoor!
    for(const e of w.anchors.filter(a=>a.anchor?.travel)){
      const route=nav.to(e.id)
      assert(route.reachable&&!route.approach,e.id)
      const link=e.anchor?.transfer
      const end=link?w.defs.get(link.entrance)!.p:e.p
      assert.equal(route.transfer?.entrance,link?.entrance,e.id)
      if(link)assert.equal(route.transfer?.destination,e.id)
      assert(dist(route.points.at(-1)!,end)<.1,e.id)
      if(['campus.js.sixth','campus.xy.terrace'].includes(e.id))assert(route.parking,e.id)
      if(['campus.red','arena.point.court','arena.point.lobby','campus.xy.dining'].includes(e.id))assert(!route.parking,e.id)
      const park=route.parking
      if(park)assert(plane(park,e.p)>2.5,e.id)
      let reached=false
      for(let i=1;i<route.points.length;i++){
        const a=route.points[i-1],b=route.points[i]
        if(park&&Math.abs(dist(a,b)-dist(a,park)-dist(park,b))<.01)reached=true
        const end=reached?park!:b,n=Math.ceil(plane(a,end)/.33)
        for(let j=0;j<n;j++){
          const [x,,z]=vadd(a,delta(end,a),j/n)
          assert(!road.data.isWet(x,z),e.id)
        }
        if(reached)break
      }
      if(park)assert(reached,e.id)
    }
  }finally{w.dispose()}
})

test('ride directions / the door sensor opens and both scooters enter the lobby without a mode change',()=>{
  for(const id of ['fleet.blue','fleet.yellow']){
    const w=new World(def)
    try{
      w.run({type:'travel',id:'arena.point.north'});w.advance(24)
      w.run({type:'summon',id});w.run({type:'ride',id});w.advance(w.actor.transition!.duration+2)
      const destination='arena.point.lobby',v=w.state.vehicles[id],goal=w.position(destination)
      const plan=new Navigation(w).to(destination)
      assert(plan.reachable&&!plan.parking)
      w.run({type:'mark',id:destination})
      for(let j=0;j<280&&w.actor.p[2]<goal[2]-.72;j++){
        const err=wave(look(w.actor.p,goal)-v.yaw)
        w.request({type:'move',forward:.46,right:clamp(-3*err,-1,1)})
        w.advance(5)
        assert.equal(w.actor.riding,id)
      }
      assert(dist(w.actor.p,goal)<1.25&&v.speed>2.5)
      const events=w.events.since().events
      assert(events.some(e=>e.type==='navigation.arrived'&&e.target===destination))
      assert(!events.some(e=>['actor.blocked','vehicle.impact','command.rejected','vehicle.parked'].includes(e.type)))
    }finally{w.dispose()}
  }
})
