// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Fact} from '../src/kernel/events'
import {dist,right,vadd} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {cueFor} from '../src/systems/acoustics'

await ready()
const campus=compile(loadSources('campus'),'campus')
const guest='town.rain'
test('community / only successful steps sound, and the runner keeps the same foot through a save',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'dorm')
  w.advance(40)
  const steps=()=>w.events.since(0,{type:'resident.footstep',subject:guest}).events
  assert.equal(steps().length,0)
  w.run({type:'use'});w.run({type:'use'});w.advance(288)
  const facts=steps()
  assert(facts.length>=4)
  let audible=0
  for(const [i,f] of facts.entries()){
    assert(Number(f.data?.speed)>0)
    if(i)assert.notEqual(f.data?.foot,facts[i-1].data?.foot)
    const cue=cueFor(w,f)
    const d=dist(w.eye,f.data!.at as [number,number,number])
    if(d>22){assert.equal(cue,undefined);continue}
    assert(cue?.sole,JSON.stringify({d,f}))
    audible++
    assert(cue.gain>0)
    assert.equal(cue.label,'resident.footstep')
  }
  assert(audible>1)
  const save=w.save()
  const track=()=>{
    const log:unknown[]=[]
    for(let i=0;i<78;i++)for(const f of w.step()){
      if(f.type==='resident.footstep'&&f.subject===guest)log.push([f.tick,f.data?.foot])
    }
    return log
  }
  const next=track()
  assert(next.length)
  w.load(JSON.parse(JSON.stringify(save)))
  assert.deepEqual(track(),next)
  save.state.social!.people[guest].stride=1.2
  assert.throws(()=>w.load(save))
})
test('community / the two flanks, padding and cloth have physical sources and dialogue remains silent',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'dorm');w.advance(35)
  const cue=(type:string,offset:number)=>{
    const at=vadd(w.eye,right(w.actor.yaw),offset)
    const f:Fact={type,tick:w.state.tick,id:3,subject:guest,target:'player',origin:'physics',data:{at,speed:3,foot:'left'}}
    return cueFor(w,f)
  }
  assert(cue('scrimmage.launched',-5)!.pan<-.4)
  assert(cue('scrimmage.launched',5)!.pan>.4)
  assert(cue('scrimmage.launched',3)!.gain>cue('scrimmage.launched',25)!.gain)
  assert.deepEqual(cue('scrimmage.tagged',3)!.samples?.map(s=>s.group),['palm','cloth'])
  assert.equal(cue('resident.footstep',23),undefined)
  assert.equal(cue('scrimmage.launched',40),undefined)
  assert.equal(cue('resident.spoke',1),undefined)
})
