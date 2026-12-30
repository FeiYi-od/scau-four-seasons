// SPDX-License-Identifier: MIT
// Drive the actual campus character into the two aisles, across the platform
// and down the opposite side in both directions, without warping on the stairs.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {ready} from '../../../src/kernel/physics'
import {look,plane} from '../../../src/kernel/math'
import {driver} from '../../qa/path-driver'
import {World} from '../../../src/kernel/world'

const dir=process.argv[2]
if(!dir)throw Error('Expected trial directory')
process.chdir(resolve(dir))
await ready()
const d=compile(loadSources('campus'),'campus')
const w=new World(d,true),a=.00654886,c=Math.cos(a),s=Math.sin(a)
const p=(x:number,y:number,h=0):Vec=>[1021.35+c*x-s*y,-17.04+h,-153.58-s*x-c*y]
const id='district.qilinstand.track'
function place(from:Vec,to:Vec){
  w.run({type:'debug.pose',p:from,yaw:look(from,to),pitch:0},'debug')
  w.advance(12)
  assert(w.actor.grounded&&plane(w.actor.p,from)<.08)
}
function walk(to:Vec){
  w.run({type:'look',yaw:look(w.actor.p,to),pitch:0})
  w.run({type:'move',forward:.72,right:0})
  let rise=0
  for(let i=0;i<1200&&plane(w.actor.p,to)>.045;i++){
    const h=w.actor.p[1]
    w.advance(1)
    rise=Math.max(rise,Math.abs(h-w.actor.p[1]))
  }
  w.run({type:'move',forward:0,right:0})
  w.advance(28)
  assert(plane(w.actor.p,to)<.19&&Math.abs(w.actor.p[1]-to[1])<.07&&w.actor.grounded,
    JSON.stringify([w.actor.p,to,rise]))
  assert(rise<.20,'sudden vertical step: '+rise)
}
try{
  w.run({type:'travel',id})
  w.advance(30)
  assert(w.actor.grounded&&plane(w.actor.p,w.defs.get(id)!.p)<.06)
  assert.equal(w.physics.standBlocker(w.actor.p,['player'],.12),null)
  for(const side of [-1,1]){
    const y=side*7.28,foot=p(.8,y),top=p(-2.24,y,1.2)
    place(foot,top)
    walk(top)
    walk(p(-2.24,-y,1.2))
    walk(p(.8,-y))
  }
  const blockers=[[p(.9,0),p(-1,0)], [p(-1,0,1.2),p(.6,0,1.2)]]
  // Test both short returns independently of the long front rail.
  for(const side of [-1,1])blockers.push([p(-.75,side*5.4,1.2),p(-.75,side*7.28,1.2)])
  for(const [from,to] of blockers){
    place(from,to)
    w.run({type:'move',forward:1,right:0})
    w.advance(90)
    assert(Math.abs(w.actor.p[1]-from[1])<.07&&plane(w.actor.p,to)>.7)
    w.run({type:'move',forward:0,right:0})
    w.advance(15)
  }
  console.log('West stand: track arrival, two crossings, wall, front and side guards OK')
}finally{w.dispose()}

for(const sign of [-1,1]){
  const world=new World(d,true),bike='fleet.blue'
  try{
    const start:Vec=[1015,-15,-153.58-sign*26],goal:Vec=[1015,-15,-153.58+sign*26]
    const ground=world.physics.stream!.data
    for(const pos of [start,goal])pos[1]=ground.height(pos[0],pos[2])+.02
    world.run({type:'debug.pose',p:start,yaw:look(start,goal),pitch:0},'debug')
    world.advance(24)
    world.run({type:'summon',id:bike})
    world.advance(6)
    world.run({type:'ride',id:bike})
    world.advance(world.actor.transition!.duration+2)
    assert.equal(world.actor.riding,bike)
    driver(world,bike,(cmd,ticks)=>{
      world.request(cmd,'agent')
      for(let i=0;i<ticks;i++)for(const e of world.step())
        assert(!['vehicle.impact','actor.recovered','command.rejected'].includes(e.type),e.type)
    }).rideTo([world.position(bike),goal])
    assert.equal(world.actor.riding,bike)
    assert(plane(world.actor.p,goal)<.5)
    console.log('Qilin South road: 52 m clear, direction',sign)
  }finally{world.dispose()}
}
