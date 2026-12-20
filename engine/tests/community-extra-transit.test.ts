// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Pack,Vec} from '../src/content/schema'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {screened} from '../src/systems/community/screen'

await ready()
// Play the real rematch flow, using a first-to-one game for a short test.
const sources=loadSources('campus')
const pack=sources.find(v=>v.file==='content/packs/campus.people.json')!.data as Pack
pack.actions!.find(v=>v.id==='town.round')!.scrimmage!.points=1
const campus=compile(sources,'campus')
const g=campus.actions.find(v=>v.id==='town.round')!.scrimmage!
const ids=[...g.roster,...g.extra!.roster]
const [first,north,south,friend,middle]=ids
const more:Cmd={type:'talk',id:'town.lin',choice:'extra'}
const use:Cmd={type:'use'}

function observe(w:World){
  const active=new Map<string,Vec>(),entered:string[]=[],left:string[]=[]
  const skip=['player',g.host,...ids,...[...w.defs.keys()].filter(id=>id.includes('.soft.'))]
  const frame=(cmd?:Cmd)=>{
    const batch=cmd?w.run(cmd):w.step()
    assert(!batch.some(e=>e.type==='command.rejected'),JSON.stringify(batch))
    const s=w.state.social!
    for(const id of ids){
      const m=s.people[id],prev=active.get(id),visible=w.society.active(id)
      assert.equal(w.physics.object(id).isEnabled(),visible,id)
      if(!!prev!==visible){
        // Repeat the visibility test without a shortcut through the named panel.
        assert(screened(w,m.p,m.yaw),'visible change at '+w.state.tick+' for '+id)
        if(visible)entered.push(id)
        else{left.push(id);active.delete(id)}
      }
      if(!visible)continue
      if(prev)assert(plane(prev,m.p)<3.8/HZ,id+' jumped at '+w.state.tick)
      if(s.transit)assert.equal(w.physics.standBlocker(m.p,skip,.094),null,id+' entered a solid')
      for(const key of ids)if(key!==id&&w.society.active(key))
        assert(plane(m.p,s.people[key].p)>=.52,'overlap: '+id+'/'+key)
      active.set(id,[...m.p])
    }
  }
  function until(done:()=>boolean,limit=18*HZ){
    for(let n=0;n<limit&&!done();n++)frame()
    assert(done(),'stalled at '+w.state.tick+' '+JSON.stringify(w.state.social!.transit))
  }
  function signup(side=6){
    enterWorld(w,'dorm')
    w.advance(30)
    frame(use);frame(more)
    assert(w.state.social!.intro?.extra)
    assert.deepEqual(Object.keys(w.state.social!.transit!.members),ids)
    until(()=>!w.state.social!.intro?.handoff)
    for(let n=0;n<128;n++){
      const goal=w.society.objective()!
      if(goal.phase==='signal')break
      const target=goal.phase==='cover'?g.nodes[side]:goal.target
      frame({type:'look',yaw:look(w.actor.p,target),pitch:.12})
      frame({type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
      for(let j=1;j<6;j++)frame()
    }
    frame({type:'move',forward:0,right:0})
    for(let i=0;i<22;i++)frame()
    assert.equal(w.society.objective()?.phase,'signal')
    frame({type:'look',yaw:look(w.actor.p,g.nodes[21]),pitch:0})
    frame(use)
  }
  return {active,entered,left,frame,until,signup}
}

test('extra / two concealed starts, three different approach lanes and immediate 3v3 → 2v2 → 3v3',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const {active,entered,left,frame,until,signup}=observe(w)
  const reload=()=>w.load(JSON.parse(JSON.stringify(w.save())))
  const social=()=>w.state.social!
  signup()
  assert.deepEqual(entered,[first,friend])
  reload()
  until(()=>active.has(middle))
  assert.deepEqual(entered,[first,friend,north,south,middle])
  assert.equal(social().intro!.spawned,undefined)
  const members=social().transit!.members
  assert.equal(members[friend].node,g.extra!.spawns[0])
  assert.equal(members[middle].path.at(-1),g.extra!.spawns[1])
  assert.equal(members[north].path.at(-1),g.entrance!.wings[0].path.at(-1))
  assert.equal(members[south].path.at(-1),g.entrance!.wings[1].path.at(-1))
  reload()
  until(()=>!!social().match)
  assert.deepEqual(social().match!.slots.map(slot=>slot.id),['player',...ids])
  for(const a of ['player',first,friend])for(const b of [north,south,middle])
    assert(plane(w.position(a),w.position(b))>7,'opponents too close at start')
  for(const extra of [false,true]){
    until(()=>!!social().result,g.seconds*HZ)
    assert.equal(w.society.dialogue?.page,'again')
    entered.length=0;left.length=0
    frame(extra?more:use)
    assert.equal(active.size,extra?3:5)
    if(!extra)for(const id of g.extra!.roster)assert(social().transit!.members[id].exiting)
    reload()
    frame(use)
    until(()=>!!social().match)
    assert.deepEqual(social().match!.slots.map(slot=>slot.id),['player',...extra?ids:g.roster])
    assert.deepEqual(entered,extra?[friend,north,south,middle]:[north,south])
    assert.deepEqual(left.sort(),(extra?[north,south]:[north,south,friend,middle]).sort())
    reload()
  }
  frame({type:'cancel'})
  reload()
  until(()=>!social().transit)
  assert.equal(active.size,0)
})

test('extra / a caller standing on the supporting runner’s mark leaves space for a full lineup',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const {frame,until,signup}=observe(w)
  signup()
  // Occupy the last waypoint before the second teammate can reach it.
  const mark=g.nodes[g.extra!.spawns[0]]
  w.actor.p=[...mark];w.physics.place(w.actor.p)
  frame({type:'look',yaw:look(mark,g.nodes[21]),pitch:0})
  until(()=>!!w.state.social!.match)
  const gap=plane(w.actor.p,w.position(friend))
  assert(gap>=.52&&gap<1.32)
})

test('extra / a caller sprinting to the far screen can see the first gate, so the centre runner changes wings',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const {frame,until,signup,entered}=observe(w)
  signup(7)
  const wing=g.entrance!.wings[1],gate=wing.path[0]
  const path=[0,5,3,22,67,65,64,50,49,gate]
  for(let i=0;i<8*HZ&&path.length;i++){
    const goal=g.nodes[path[0]]
    if(plane(w.actor.p,goal)<.39){path.shift();continue}
    w.request({type:'look',yaw:look(w.actor.p,goal),pitch:0},'player')
    frame({type:'move',forward:1,right:0,sprint:true})
  }
  frame({type:'move',forward:0,right:0})
  for(let i=1;i<22;i++)frame()
  assert(plane(w.actor.p,g.nodes[gate])<.3)
  frame({type:'look',yaw:look(w.actor.p,g.nodes[0]),pitch:0})
  until(()=>w.society.active(middle),6*HZ)
  assert(wing.path.includes(w.state.social!.transit!.members[middle].node!))
  assert(plane(w.position(middle),w.actor.p)>4)
  assert.deepEqual(entered,[first,friend,north,south,middle])
  until(()=>!!w.state.social!.match,4*HZ)
})
