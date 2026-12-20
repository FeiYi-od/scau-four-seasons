// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,plane,look,vadd} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'
import {parts} from '../src/authoring/parts'
import type {Cmd} from '../src/kernel/protocol'
import type {Vec} from '../src/content/schema'

await ready()
const inputs=loadSources('campus')
const def=compile(inputs,'campus')
test('lockers / each Blender position maps to two separate, reachable and movable doors',()=>{
  const w=new World(def)
  try{
    const {items}=parts(w,inputs,{schema:1,query:'instance-locker',kind:'slide',limit:50})
    assert.equal(items.length,36)
    const keys=new Set<string>()
    for(const row of items){
      assert.equal(row.host?.id,row.id)
      assert.equal(row.status,'registered')
      assert(row.host?.panel?.pocket)
      const key=row.render!.instance+'-'+row.render!.component
      assert(!keys.has(key));keys.add(key)
    }
    const leaf=items.find(x=>x.id==='arena.locker.w1.upper')!
    assert.equal(leaf.render?.instance,9)
    assert.equal(leaf.render?.component,'upper')
    assert.equal(leaf.host?.panel?.pocket,'arena.storage.w1.upper')
    // Walk each bank at a realistic distance. Only E and camera aim select
    // a particular leaf. Opening neighbours must not disconnect the next one.
    for(const side of ['w','e']){
      w.run({type:'travel',id:'arena.point.lobby'});w.advance(45)
      // Pass in front of the activity counter before turning south.
      if(side==='e')walk(w,[w.defs.get('arena.locker.e1.upper')!.p[0],.11,w.actor.p[2]],-.08)
      for(let i=1;i<=9;i++){
        const name='arena.locker.'+side+i,base=w.defs.get(name+'.upper')!.p
        const goal=vadd(base,[0,.112-base[1],-1.12])
        walk(w,goal,-.11)
        assert(plane(w.actor.p,goal)<.045,JSON.stringify(w.actor.p))
        for(const tier of ['upper','lower']){
          const id=name+'.'+tier
          const point=w.defs.get(id)!.p
          w.run({type:'look',yaw:look(w.actor.p,point),pitch:Math.atan2(point[1]-w.eye[1],plane(w.eye,point))})
          assert.equal(w.panelFocus()?.id,id)
          w.run({type:'use'});w.advance(51)
          assert.equal(w.state.gates[id].fraction,1,JSON.stringify(w.state.gates[id]))
          assert(dist(w.position(id),vadd(point,[.188,0,-.228]))<.001)
        }
      }
    }
  }finally{w.dispose()}
})
function run(w:World,cmd:Cmd,n:number){
  const event=w.run(cmd).find(e=>e.type==='command.rejected')
  assert.equal(event,undefined,JSON.stringify(event))
  w.advance(n-1)
}
function walk(w:World,goal:Vec,pitch:number){
  const d=plane(goal,w.actor.p),speed=Math.min(1,Math.max(.105,d))
  run(w,{type:'look',yaw:look(w.actor.p,goal),pitch},65)
  run(w,{type:'move',forward:speed,right:0},Math.round(90*d/(2.92*(w.actor.held?.84:1)*speed)))
  run(w,{type:'move',forward:0,right:0},56)
}

for(const upper of [true,false])test('lockers / carry, release, shut, reopen and retrieve the same ball in the '+(upper?'upper':'lower')+' bay',()=>{
  const w=new World(def),copy=new World(def)
  try{
    const door='arena.locker.w1.'+(upper?'upper':'lower'),ball='sport.ball'
    const point=w.defs.get(door)!.p,bin=w.defs.get(door)!.slide!.pocket!
    const key=ball+'/'+bin
    run(w,{type:'travel',id:'arena.point.court'},30)
    run(w,{type:'action',id:'sport.practice'},55)
    run(w,{type:'travel',id:'arena.point.lobby'},45)
    assert.equal(w.actor.held,ball)
    walk(w,vadd(point,[-.19,0,-1.14]),-.08)
    run(w,{type:'look',yaw:Math.PI+.13,pitch:upper?-.16:-.78},65)
    assert.equal(w.panelFocus()?.id,door)
    run(w,{type:'panel',id:door,open:true},74)
    assert.equal(w.state.gates[door].fraction,1)
    walk(w,vadd(point,[-.19,0,-.425]),upper?-.25:-.94)
    run(w,{type:'look',yaw:look(w.actor.p,point),pitch:upper?-.45:-1.17},upper?65:92)
    assert.equal(w.storageFocus()?.id,bin)
    assert(w.storageFocus()?.inside)
    assert(!w.state.settled.includes(key),'a held item cannot count as delivered')
    run(w,{type:'use'},320)
    assert(w.state.settled.includes(key))
    const stored=w.position(ball)
    assert(Math.abs(stored[1]-(upper?1.192:.292))<.005)
    assert.equal(w.events.since(0,{type:'zone.settled',subject:ball,target:bin}).events.length,1)
    run(w,{type:'look',yaw:Math.PI,pitch:-.23},65)
    run(w,{type:'move',forward:-.6,right:0},35)
    run(w,{type:'move',forward:0,right:0},40)
    run(w,{type:'look',yaw:look(w.actor.p,point),pitch:upper?-.19:-.77},65)
    run(w,{type:'panel',id:door,open:false},84)
    assert.equal(w.state.gates[door].fraction,0)
    assert.equal(w.run({type:'grab',id:ball}).find(e=>e.type==='command.rejected')?.data?.reason,'not-in-reach')
    assert(!w.actor.held)
    copy.load(w.save());copy.advance(26)
    assert(copy.state.settled.includes(key))
    assert(dist(copy.position(ball),stored)<.004)
    run(w,{type:'use'},83)
    assert.equal(w.state.gates[door].fraction,1)
    run(w,{type:'use'},74)
    assert.equal(w.actor.held,ball)
    assert(!w.state.inside.includes(key))
    assert.equal(w.events.since(0,{type:'zone.exited',subject:ball,target:bin}).events.length,1)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose();copy.dispose()}
})
