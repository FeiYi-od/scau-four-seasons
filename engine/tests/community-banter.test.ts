// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {PackSchema} from '../src/content/schema'
import {loadSources} from '../src/content/load'
import type {Fact} from '../src/kernel/events'
import {look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {callout} from '../src/systems/community/banter'
import {atHeight} from '../src/systems/community/motion'
import {players,teamAt} from '../src/systems/community/squads'
import type {Emit,SoftMatch} from '../src/systems/community/state'

await ready()
const campus=compile(loadSources('campus'),'campus')
const game=campus.actions.find(v=>v.id==='town.round')!,g=game.scrimmage!
const [rain,peng,yu]=g.roster

// Use the actual court and its column colliders, with short, controlled
// event batches for situations that depend on two actions in one tick.
function fixture(world=campus){
  const w=new World(world)
  enterWorld(w,'dorm')
  const s=w.state.social!,a=w.actor
  for(const p of g.nodes)w.physics.ensure(p)
  a.p=[...g.nodes[0]];a.yaw=-Math.PI/2
  w.physics.place(a.p);w.physics.step(()=>{})
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  const b:SoftMatch={id:game.id,cause:emit('scrimmage.started',game.id).id,start:w.state.tick,
    end:w.state.tick+90*HZ,score:[0,0],shots:{},slots:['player',...players(g)].map((id,i)=>({
      id,team:teamAt(i),role:i?'bot':'player',spent:0,throws:0,tags:0,next:0,invulnerable:0,
      node:g.spawns[i],path:[],blocked:0,plan:0,readyAt:0
    }))}
  delete s.reply // the host's automatic entrance invitation is over
  s.match=b
  s.people[rain].p=[...g.nodes[1]]
  s.people[peng].p=[...g.nodes[3]]
  s.people[yu].p=[...g.nodes[5]]
  const trigger=(...batch:Fact[])=>{
    const old=b.call
    callout(w,b,batch,emit)
    return old===b.call?undefined:b.call
  }
  const reload=(i:number)=>{
    const v=b.slots[i]
    v.reload=w.state.tick
    return emit('scrimmage.reloading',v.id,w.defs.get(v.id)?.resident?.kit,{ticks:108},b.cause)
  }
  return {w,b,emit,trigger,reload,m:s.people[rain]}
}

test('banter / actual crossing, player priority and only one attributed remark per readable interval',t=>{
  const {w,b,emit,trigger,m}=fixture()
  t.after(()=>w.dispose())
  const step=()=>emit('resident.footstep',rain)
  m.p[2]+=.45;m.v=[0,0,-1.9]
  assert.equal(trigger(step()),undefined)
  w.state.tick+=4*HZ
  m.v=[0,0,1.9]
  assert.equal(trigger(step()),undefined)
  m.v=[0,0,-1.9]
  const crossing=trigger(step())
  assert.equal(crossing?.who,rain)
  assert.equal(trigger(step()),undefined)
  w.state.tick+=8*HZ
  b.score=[2,2];b.slots[2].tag=w.state.tick
  const tag=emit('scrimmage.tagged','player',peng,{jade:2,amber:2})
  const reply=trigger(step(),tag)
  assert.equal(reply?.who,rain)
  assert.match(reply!.line,/平/)
  w.events.flush()
  assert.equal(w.events.trace(reply!.cause).path.at(-2)?.id,tag.id)
  w.state.tick+=9*HZ
  assert.equal(trigger(tag),undefined)
  b.score=[g.points,2]
  assert.equal(trigger(step()),undefined)
})

test('banter / silent beyond earshot and through a real pillar, opponents only address a nearby teammate',t=>{
  const {w,m,trigger,reload}=fixture()
  t.after(()=>w.dispose())
  w.state.tick+=5*HZ
  m.p=[...g.nodes[41]]
  assert.equal(trigger(reload(1)),undefined)
  w.actor.p=[826.78796,-9.76644,-285.16611]
  m.p=[829.05587,-9.26209,-281.83332]
  assert(w.physics.cast(atHeight(m.p,1.52),w.eye,.025,[],true))
  assert.equal(trigger(reload(1)),undefined)
  w.actor.p=[...g.nodes[0]];m.p=[...g.nodes[1]]
  assert.equal(trigger(reload(2)),undefined)
  assert.equal(trigger(reload(1))?.who,rain)
  w.state.tick+=9*HZ
  w.state.social!.people[yu].p=[...g.nodes[41]]
  assert.equal(trigger(reload(2)),undefined)
  w.state.social!.people[yu].p=[...g.nodes[5]]
  const aside=trigger(reload(2))
  assert.equal(aside?.who,peng)
  assert(aside!.line.includes(w.defs.get(yu)!.name))
  w.state.tick+=9*HZ
  assert.equal(trigger(reload(2)),undefined)
})

test('banter / the player gets cover on a real held reload only if a teammate is ready',t=>{
  const {w,b,emit,trigger}=fixture()
  t.after(()=>w.dispose())
  w.state.tick+=5*HZ
  w.actor.held=game.item!
  const change=()=>emit('toy.reloading','player',game.item,{ticks:108})
  assert.equal(trigger(emit('toy.reloading','player','kit.sun')),undefined)
  b.slots[1].reload=w.state.tick
  assert.equal(trigger(change()),undefined)
  delete b.slots[1].reload
  const line=trigger(change())
  assert.equal(line?.who,rain)
  w.state.tick+=6*HZ
  assert.equal(trigger(change()),undefined)
})

test('banter / authored overrides, silence and semantic cues survive a new content pack',t=>{
  for(const variant of [['等我两秒。'],[],undefined]){
    const sources=loadSources('campus')
    const pack=sources.find(s=>s.file==='content/packs/campus.people.json')!
    const content=PackSchema.parse(pack.data)
    content.entities.find(e=>e.id===rain)!.resident!.calls={playerReload:variant}
    pack.data=JSON.parse(JSON.stringify(content))
    const {w,trigger,emit}=fixture(compile(sources,'campus'))
    t.after(()=>w.dispose())
    w.state.tick+=5*HZ
    w.actor.held=game.item!
    const event=emit('toy.reloading','player',game.item,{ticks:108})
    const out=trigger(event)
    if(!variant?.length&&variant!==undefined){assert(!out);continue}
    assert(out)
    assert(variant?variant.includes(out.line):g.calls!.playerReload!.includes(out.line))
    w.events.flush()
    const fact=w.events.trace(out.cause).path.at(-1)!
    assert.equal(fact.data?.cue,'playerReload')
    assert.equal(fact.cause,event.id)
  }
})
test('banter / reject invalid context names, long lines and blank alternatives',()=>{
  const data=loadSources('campus').find(s=>s.file==='content/packs/campus.people.json')!.data
  for(const calls of [{fireAt:['hello']},{praise:[' ']},{praise:['x'.repeat(17)]},{praise:Array(7).fill('好')}]) {
    const pack=structuredClone(data) as {entities:{resident:{calls:unknown}}[]}
    pack.entities[0].resident.calls=calls
    assert(!PackSchema.safeParse(pack).success)
  }
})

test('banter / real 3v3 calls survive restore with a live cause and never replay on load',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'dorm')
  w.advance(30)
  w.run({type:'use'})
  w.run({type:'talk',id:g.host,choice:'extra'})
  for(let n=0;n<6*HZ&&w.state.social!.intro?.handoff;n++)w.step()
  for(let n=0;n<128;n++){
    const goal=w.society.objective()!
    if(goal.phase==='signal')break
    const target=goal.phase==='cover'?g.nodes[6]:goal.target
    w.run({type:'look',yaw:look(w.actor.p,target),pitch:.12})
    w.run({type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
    w.advance(5)
  }
  w.run({type:'move',forward:0,right:0});w.advance(22)
  w.run({type:'use'})
  w.run({type:'look',yaw:look(w.actor.p,g.nodes[g.spawns[3]])+.014,pitch:.215})
  const match=()=>w.state.social!.match
  for(let n=0;n<18*HZ&&!match()?.call;n++)w.step()
  const b=match()!
  assert.equal(b.slots.length,6)
  const first=b.call!
  assert(first&&first.tick-b.start>=3*HZ)
  assert(b.slots.some(v=>v.id===first.who&&v.role==='bot'&&v.team===b.slots[0].team))
  assert(first.line.length<=18)
  const trace=w.events.trace(first.cause).path
  assert.equal(trace.at(-1)?.type,'scrimmage.call')
  assert.equal(trace.at(-2)?.tick,first.tick)
  const snapshot=JSON.parse(JSON.stringify(w.save()))
  w.load(snapshot)
  assert.deepEqual(match()!.call,first)
  assert.deepEqual(w.events.trace(first.cause).path,JSON.parse(JSON.stringify(trace)))
  w.advance(5*HZ)
  assert.equal(w.events.since(0,{type:'scrimmage.call'}).events.length,0)
})
