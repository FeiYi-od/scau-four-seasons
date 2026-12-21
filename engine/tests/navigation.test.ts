// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {matchesPlace,placeMatcher} from '../src/content/places'
import {Navigation} from '../src/systems/route'
import {clamp,dist,look,plane,wave} from '../src/kernel/math'
import {bend,remaining} from '../src/ui/cartography'
import type {Vec} from '../src/content/schema'
await ready()
const def=compile(loadSources('campus'),'campus')

test('the gym and court are discoverable by venue and sport without confusing separate floors',()=>{
  const places=(q:string)=>def.entities.filter(e=>e.anchor?.travel&&matchesPlace(def,e,placeMatcher(q))).map(e=>e.id)
  for(const query of ['体育馆','竞赛馆','篮球场','体育馆主球场','投篮','打篮球','打羽毛球'])
    assert.ok(places(query).includes('arena.point.court'),query)
  for(const id of ['arena.point.lobby','arena.point.north'])assert.ok(places('体育馆').includes(id))
  assert.ok(places('打羽毛球').includes('sport.bird.4'))
  assert.ok(!places('篮球场').includes('sport.bird.4'))
  assert.ok(!places('篮球场').includes('arena.point.lobby'))
  assert.ok(!places('体育馆').includes('arena.point.plaza'))
})

test('navigation / an ordered lock redirects immediately, walk through the west arcade, unlock to return',()=>{
  const w=new World(def,true)
  try{
    const n=new Navigation(w),court='arena.point.court',north='arena.point.north'
    const set=(mode:'open'|'closed')=>{
      for(const d of w.doors)w.request({type:'debug.gate',id:d.id,mode},'debug')
      w.step()
    }
    w.run({type:'travel',id:north});w.advance(21)
    assert.equal(w.place,'竞赛馆北门')
    const direct=n.to(court)
    assert(direct.reachable&&direct.distance<50)
    set('open');w.advance(90)
    set('closed')
    assert(w.doors.every(e=>w.state.gates[e.id].fraction>.9))
    const detour=n.to(court)
    assert(detour.reachable&&detour.distance>direct.distance+40)
    w.advance(90)
    assert.deepEqual(n.to(court).points,detour.points)
    for(const p of detour.points.slice(1)){
      let stalled=0,previous=Infinity
      while(plane(p,w.actor.p)>.17){
        const d=plane(p,w.actor.p)
        assert(stalled++<18,JSON.stringify({at:w.actor.p,goal:p,why:w.explain()}))
        if(previous-d>.017)stalled=0
        previous=d
        w.request({type:'look',yaw:look(w.actor.p,p),pitch:-.12})
        w.request({type:'move',right:0,forward:clamp(d,.38,1),sprint:d>2})
        w.advance(5)
      }
    }
    w.run({type:'move',right:0,forward:0});w.advance(23)
    assert(dist(w.actor.p,w.position(court))<.23)
    assert.equal(w.place,'竞赛馆 · 主球场')
    set('open');w.advance(80)
    assert(n.to(north).distance<50)
  }finally{w.dispose()}
})
test('navigation / 3D floor departure, named areas, height-aware progress and turn prompt',()=>{
  const w=new World(def)
  try{
    w.step()
    const n=new Navigation(w),six='campus.js.sixth',two='campus.js.second'
    const all=w.anchors.filter(e=>e.tags?.includes('campus'))
    assert.equal(new Set(all.map(e=>w.locality.at(e.p).area)).size,10)
    for(const e of all)assert.equal(w.locality.at(e.p).reference,e.id)
    w.run({type:'travel',id:six});w.advance(20)
    const route=n.to(two)
    assert(route.reachable&&route.distance>30)
    assert(plane(w.actor.p,w.position(two))<.02)
    assert(dist(route.points.at(-1)!,w.position(two))<.12)
    assert.equal(w.place,'教三 · 六层南廊')
    const path:Vec[]=[[0,4,0],[0,4,-10],[5,4,-10]]
    const section={points:path,via:[],reachable:true,distance:15}
    assert(!remaining(section,[0,0,0]))
    assert.equal(remaining(section,[0,4,-6])!.distance,9)
    assert.equal(bend(path,[0,4,-5])!.metres,5)
    assert(bend(path,[0,4,-5])!.yaw>0)
  }finally{w.dispose()}
})
test('navigation / a road classification does not brake a moving scooter on supported ground',()=>{
  const w=new World(def),id='fleet.yellow'
  try{
    w.run({type:'travel',id:'campus.east-link'});w.advance(27)
    w.run({type:'summon',id});w.run({type:'ride',id});w.advance(w.actor.transition!.duration+2)
    assert.equal(w.actor.riding,id)
    const v=w.state.vehicles[id],goal=w.position('campus.west-link')
    for(let i=0;i<210;i++){
      const d=plane(goal,w.actor.p),err=wave(look(w.actor.p,goal)-v.yaw)
      w.request({type:'move',forward:1,right:d>1?clamp(-3*err,-1,1):0})
      w.advance(5)
      if(w.actor.p[0]<1026)break
    }
    assert(v.speed>6)
    assert(!w.events.since().events.some(e=>e.type==='actor.blocked'||e.type==='vehicle.impact'))
    assert(w.actor.p[0]<1026)
    w.run({type:'move',forward:0,right:0,brake:true});w.advance(110)
    const end=w.actor.p
    assert.equal(v.speed,0)
    w.run({type:'move',forward:-.7,right:0});w.advance(65)
    assert(v.speed<-.25&&plane(end,w.actor.p)>.3)
  }finally{w.dispose()}
})
