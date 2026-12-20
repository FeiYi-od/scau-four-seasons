// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {dist,look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {MapViewport,remaining} from '../src/ui/cartography'
import {RouteTracker,floorName,routeHint,routeLevel} from '../src/ui/navigation'

await ready()
const campus=compile(loadSources('campus'),'campus')
const workshop=compile(loadSources('workshop'),'workshop')

test('map / the same pixel survives pinch, drag, resize, fitting, and recentering',()=>{
  const view=new MapViewport([-1600,-1100,1400,700]),a:Vec=[97,.1,467]
  view.draw(316,258,a)
  assert.deepEqual(view.center,[97,467])
  const q=view.at(198,56)
  view.move(-18,21,2.15,180,77)
  const [x,y]=view.project(...q)
  assert(Math.hypot(x-180,y-77)<1e-9)
  view.pin('visible',80,45)
  assert.equal(view.pick(81,43),'visible')
  const before=view.center
  view.draw(446,160,a)
  assert.deepEqual(view.center,before)
  assert(!view.pick(81,43),'stale hit area')
  const goal:Vec=[-1200,8,-250],via:Vec=[-1100,0,621]
  view.reset('route')
  view.draw(320,110,a,{points:[a,via,goal],via:[],distance:1800,reachable:true},goal)
  for(const [x,,z] of [a,via,goal]){
    const [u,v]=view.project(x,z)
    assert(u>=27&&u<294&&v>=27&&v<84)
    const [i,j]=view.at(u,v)
    assert(Math.hypot(i-x,j-z)<1e-10)
  }
  view.reset('player');view.draw(318,280,a)
  assert.deepEqual(view.center,[97,467])
})

test('map / rejoin the same floor without drawing a diagonal across the next corner',()=>{
  const points:Vec[]=[[0,0,0],[60,0,0],[60,0,25],[90,0,25]]
  const path={points,distance:115,reachable:true,via:[]}
  const from:Vec=[59,0,18]
  const rest=remaining(path,from)!
  assert.deepEqual(rest.points,[from,[60,0,18],[60,0,25],[90,0,25]])
  assert.equal(rest.distance,38)
  assert(!remaining(path,[59,4,18]))
  assert(!remaining(path,[55,0,18]))
  assert.deepEqual(path.points,points)
})

test('map / raw tap, route endpoint, deck, floor and preview have the same facts as the agent',()=>{
  const w=new World(campus)
  try{
    w.advance(15)
    const atlas=new RouteTracker(w)
    assert.equal(atlas.space,w.space)
    const stream=w.physics.stream!,before=w.save(),pages=[...stream.active.keys()]
    const water=atlas.point(1037.798,-385.746)
    const draft=atlas.plan('navigation.pin',water)
    assert.deepEqual(draft,w.space.route({point:water}))
    assert.equal(atlas.plan('navigation.pin',water),draft)
    assert.match(routeHint(w,draft)!,/水面/)
    assert(draft.approach&&draft.arrival&&dist(water,draft.arrival)>1)
    assert(Math.abs(atlas.point(417,480)[1]-9.26)<.03)
    assert.deepEqual(w.save(),before)
    assert.deepEqual([...stream.active.keys()],pages)
    w.run({type:'pin',p:water},'agent')
    atlas.update()
    assert.match(atlas.guidance()!.label,/地图标记附近/)
    assert.deepEqual(atlas.path!.arrival,draft.arrival)
    const change=atlas.point(107,480)
    w.run({type:'pin',p:change},'agent')
    atlas.update()
    assert.deepEqual(atlas.path!.requested,change,'same id, new point on the next tick')
    w.run({type:'travel',id:'campus.js.second'});w.advance(18)
    const six=atlas.plan('campus.js.sixth')
    assert.equal(routeLevel(w,six),'二层 → 六层')
    assert.equal(floorName('西园 · 三楼梯口'),undefined)
    const marker=atlas.point(six.requested[0],six.requested[2])
    assert(Math.abs(marker[1]-8.57)<.03,'use the occupied floor at the same XZ')
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('map / real walking decreases HUD mileage and arrives without a second route command',()=>{
  const w=new World(campus)
  try{
    w.advance(24)
    const tracker=new RouteTracker(w),pin=tracker.point(107,480)
    w.run({type:'pin',p:pin});tracker.update()
    const start=tracker.guidance()!
    assert(start.distance>15&&start.reachable)
    w.run({type:'look',yaw:look(w.actor.p,pin),pitch:0})
    w.run({type:'move',forward:1,right:0})
    for(let i=0;i<90&&w.actor.destination;i++){
      w.advance(9);tracker.update()
      if(i===10)assert(tracker.guidance()!.distance<start.distance-1.3)
    }
    assert(!tracker.guidance()&&!tracker.path)
    assert(dist(w.actor.p,pin)<2)
    assert.deepEqual(w.state.pin,pin)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('map / a door order invalidates cached guidance before the panel moves',()=>{
  const w=new World(workshop,true)
  try{
    w.advance(16)
    const tracker=new RouteTracker(w)
    assert(!tracker.nav.outdoor)
    const pt=tracker.point(1,-6)
    assert(w.containsPin(pt)&&tracker.plan('navigation.pin',pt).allowed)
    assert(!w.containsPin(tracker.point(80,105)))
    const bench=tracker.plan('navigation.pin',tracker.point(0,-5))
    assert(!bench.allowed)
    assert.match(routeHint(w,bench)!,/长凳|物品/)
    w.run({type:'mark',id:'workshop.hall'})
    tracker.update()
    assert(tracker.guidance()?.reachable)
    w.run({type:'debug.gate',id:'workshop.door',mode:'closed'},'debug')
    tracker.update()
    assert.equal(tracker.guidance()!.reachable,false)
    assert.match(tracker.guidance()!.hint!,/关闭/)
    w.run({type:'debug.gate',id:'workshop.door',mode:'auto'},'debug')
    tracker.update()
    assert(tracker.guidance()?.reachable)
  }finally{w.dispose()}
})
