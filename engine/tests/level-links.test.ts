// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {dist,look,plane,vadd,delta} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {RouteTracker} from '../src/ui/navigation'
import {Rays,type Observation} from '../scripts/qa/support-pages'
import {Section} from '../scripts/qa/support-section'

await ready()
const def=compile(loadSources('campus'),'campus')
const fan='campus.xy.fan',lake='campus.xy.lake'
for(const [start,id] of [[fan,lake],[lake,fan]]){
  test('level links / '+start+' to '+id+' stays on its own floor during live replanning',()=>{
    const w=new World(def)
    try{
      w.run({type:'travel',id:start});w.advance(40)
      w.run({type:'mark',id})
      const guide=new RouteTracker(w),before=w.save(),stat=w.physics.stream!.stats
      const route=w.space.route({id}),goal=w.position(id)
      assert(route.reachable&&!route.approach&&!route.parking)
      assert(route.distance<plane(w.actor.p,goal)+1.5)
      assert(route.points.every(q=>Math.abs(q[1]-goal[1])<.05))
      assert.deepEqual(w.space.route({point:goal}).points,route.points)
      assert.deepEqual(w.save(),before)
      assert.deepEqual(w.physics.stream!.stats,stat)
      const track:Observation[]=[]
      let travelled=0
      for(let i=0;i<600&&w.actor.destination;i++){
        guide.update()
        const hint=guide.guidance(),p=w.actor.p
        assert(hint?.reachable)
        // Both HUD updates and independent Agent queries must avoid a
        // jump back to the upper entrance partway along the connector.
        assert(hint.distance<dist(p,goal)+2.5)
        if(i%40===0)assert(w.space.route({id}).distance<dist(p,goal)+2)
        track.push({tick:w.state.tick,part:'feet',p:[...p],faces:[]})
        w.request({type:'look',yaw:look(p,hint.target),pitch:-.17},'agent')
        w.run({type:'move',forward:1,right:0},'agent');w.advance(3)
        assert(w.actor.grounded&&!w.actor.water)
        assert(Math.abs(w.actor.p[1]-goal[1])<.05)
        travelled+=plane(w.actor.p,p)
      }
      assert(!w.actor.destination&&travelled<66)
      assert(w.events.since(0,{type:'navigation.arrived'}).events.some(e=>e.target===id))
      assert(!w.events.since(0,{type:'actor.blocked'}).events.length)
      assert.equal(w.recording.steps.filter(k=>k.cmd.type==='travel').length,1)
      const section=new Section(track)
      new Rays(def,track,false,undefined,section).read()
      assert.deepEqual(section.hits,[],'the walked centreline crossed a visible wall')
      assert(track.every(t=>t.faces.some(f=>f.up>.97&&Math.abs(t.p[1]-f.y)<.05)))
    }finally{w.dispose()}
  })
}

test('level links / live blockage, storey changes and riding retain the authored corridors',()=>{
  const w=new World(def)
  try{
    w.run({type:'travel',id:fan});w.advance(36)
    const path=w.space.navigation.to(lake)
    const rider=w.space.navigation.to(lake,w.actor.p,'ride')
    assert(rider.via.length>0&&rider.distance>path.distance+10)
    const a=path.points[0],b=path.points[1]
    const obstacle=vadd(a,delta(b,a),.54)
    w.physics.warp('freight.crate',vadd(obstacle,[0,.24,0]))
    w.advance(4)
    const fallback=w.space.navigation.to(lake)
    assert(fallback.reachable&&fallback.via.length>0&&fallback.distance>path.distance+10)
    const floors=w.space.navigation.to('campus.xy.terrace')
    assert(floors.reachable&&floors.via.length>0&&floors.points.some(p=>p[1]>7))
  }finally{w.dispose()}
})
