// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {dist,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Navigation} from '../src/systems/route'
import type {Vec} from '../src/content/schema'
await ready()
const campus=compile(loadSources('campus'),'campus')

test('meeting directions / plotted routes reach the public side of a meeting without changing the streamed world',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  w.advance(24)
  const n=new Navigation(w),before=w.save(),loads=w.physics.stream!.loads
  for(const [id,stop] of [['town.yang','story.alley'],['town.jun','meet.court'],['town.qiao','meet.south'],
    ['town.wen','errand.pier'],['town.ning','errand.west'],['town.he','errand.steps']]){
    for(const mode of ['ride','walk'] as const){
      const plan=n.to(id,w.actor.p,mode)
      assert(plan.reachable&&!plan.approach,id+' '+mode)
      const arrival=plan.points.at(-1)!
      assert(dist(arrival,w.position(stop))<.08,id)
      const gap=dist(w.position(id),arrival)
      assert(gap>.71&&gap<2.6,id)
      assert.equal(w.space.route({id},mode).allowed,true)
    }
  }
  assert.equal(w.physics.stream!.loads,loads)
  assert.deepEqual(w.save(),before)
})

test('meeting directions / both ends of the final connector are walkable in both directions, on the actual terrain',t=>{
  const w=new World(campus),n=new Navigation(w)
  t.after(()=>w.dispose())
  function walk(begin:Vec,end:Vec){
    const batch=w.run({type:'visit',p:begin,yaw:look(begin,end)})
    assert(!batch.some(f=>f.type==='command.rejected'))
    w.advance(12)
    for(let i=0;i<650&&plane(w.actor.p,end)>.18;i++){
      const last=w.actor.p
      w.request({type:'look',yaw:look(last,end),pitch:0})
      w.request({type:'move',forward:Math.min(.85,plane(last,end)*1.4),right:0})
      w.step()
      assert(Math.abs(w.actor.p[1]-last[1])<.12,'unrealistic step')
      assert(!w.actor.water?.swimming)
    }
    w.run({type:'move',forward:0,right:0})
    w.advance(20)
    assert(dist(w.actor.p,end)<.23,'failed to approach '+end+' from '+begin)
  }
  for(const [id,parent] of [['errand.pier','district.ruting.entry'],['errand.west','campus.xy.dining'],['meet.south','district.poyang.south']]){
    const tail=n.corridors.get(id)!,path=n.corridors.get(parent)!
    assert.deepEqual(tail.points.slice(0,-1),path.points.slice(0,tail.points.length-1))
    const here=tail.points.at(-2)!,end=w.position(id)
    walk(here,end);walk(end,here)
  }
  const court=w.position('arena.point.court'),goal=w.position('meet.court')
  walk(court,goal);walk(goal,court)
})
