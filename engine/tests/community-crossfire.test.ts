// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {delta,dot,forward,look,plane,right,zero} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {bench} from '../src/systems/community/arrival'
import {play,start} from '../src/systems/community/game'
import {atHeight} from '../src/systems/community/motion'
import {nearbyCover} from '../src/systems/community/space'
import type {Emit} from '../src/systems/community/state'

await ready()
const campus=compile(loadSources('campus'),'campus')
function encounter(index=2,station=21,player=19){
  const w=new World(campus)
  enterWorld(w,'dorm')
  const p=w.physics,s=w.state.social!,a=w.actor
  const game=w.society.games.get('town.round')!,g=game.scrimmage
  for(const at of g.nodes)p.ensure(at)
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  start(w,game,emit('activity.started',game.id,'player').id,emit)
  const b=s.match!,slot=b.slots[index],id=slot.id,m=s.people[id],kit=w.society.kits.get(id)!
  w.state.tick=1011
  a.p=[...g.nodes[player]];p.place(a.p)
  m.p=[...g.nodes[station]];m.yaw=look(m.p,a.p);m.v=zero()
  bench(w,s,id,true)
  p.step(()=>{})
  // Keep the isolated runner from acquiring an unmounted third player.
  if(index===2)b.slots[1].invulnerable=w.state.tick+3*HZ
  slot.node=station;slot.throws=1;slot.fire=w.state.tick-9
  slot.next=w.state.tick+180;slot.plan=w.state.tick+169
  const act=()=>{
    play(w,game,b,slot,index,kit,emit)
    p.step(()=>{});w.state.tick++
  }
  return {w,p,a,g,b,s,slot,m,act}
}

test('scrimmage / a sighted retreat preserves the target bearing and alternates the two roles',t=>{
  const {w,p,g,b,s,a,slot,m,act}=encounter()
  t.after(()=>w.dispose())
  assert(!p.cast(atHeight(m.p,1.53),atHeight(a.p,1.14),.015,[],true))
  slot.path=[22,23]
  m.seen={id:'player',at:[...a.p],tick:w.state.tick-2}
  m.intent='cover';m.reason='break-sight'
  const before=plane(m.p,a.p)
  let retreat=0
  for(let i=0;i<65;i++){
    act()
    assert(Math.cos(m.yaw-look(m.p,a.p))>.85)
    if(dot(m.v,forward(m.yaw))<-.8)retreat++
    assert(Math.hypot(...m.v)<2.4)
  }
  assert(retreat>47)
  assert(plane(m.p,a.p)>before+1.05)
  assert(plane(m.p,g.nodes[22])<.7)
  assert.equal(m.intent,'cover')
  // Losing the only other active teammate overrides a voluntary retreat.
  const partner=s.people[b.slots[3].id]
  partner.intent='recover';partner.reason='tagged'
  act()
  assert.notEqual(m.intent,'cover')
  assert.equal(slot.throws,1)
})

test('scrimmage / a brief loss of sight settles the feet without tracking a hidden actor',t=>{
  for(const player of [0,6]){
    const {w,p,g,b,a,slot,m,act}=encounter(2,21,player)
    t.after(()=>w.dispose())
    assert(p.cast(atHeight(m.p,1.53),atHeight(a.p,1.14),.015,[],true))
    const old=g.nodes[19],before=[...m.p]
    m.seen={id:'player',at:[...old],tick:w.state.tick-1}
    m.intent='play';m.reason='sight';m.yaw=look(m.p,old)
    slot.next=w.state.tick;slot.target='player';slot.path=[22]
    for(let i=0;i<11;i++)act()
    assert.deepEqual(m.p,before)
    assert.equal(slot.target,undefined)
    assert.deepEqual(m.seen.at,old)
    assert(Math.cos(m.yaw-look(m.p,old))>.99)
    assert.equal(slot.throws,1)
    assert.deepEqual(b.shots,{})
  }
})

test('scrimmage / support stays within reach and leaves the raised player lane clear at either column',t=>{
  for(const [player,station,foe] of [[6,3,19],[7,1,16]]){
    const {w,p,g,a,slot,m,act}=encounter(1,station,player)
    t.after(()=>w.dispose())
    const target=g.nodes[foe]
    assert(!p.cast(atHeight(m.p),atHeight(target),.015,[],true))
    a.yaw=look(a.p,target)
    a.device={id:'kit.wave',kind:'blaster',lift:1,raised:true}
    m.yaw=look(m.p,target)
    m.seen={id:g.roster[1],at:[...target],tick:w.state.tick-1}
    m.intent='search';m.reason='last-seen'
    slot.next=w.state.tick+37;slot.plan=w.state.tick
    const side=right(a.yaw),sign=Math.sign(dot(side,delta(m.p,a.p)))
    act()
    assert(slot.path.length)
    for(const index of slot.path){
      const point=g.nodes[index]
      assert(sign*dot(side,delta(point,a.p))>.5)
      assert(plane(point,a.p)<7)
    }
  }
})

test('scrimmage / the final step into a pillar shadow also respects the raised player lane',t=>{
  const {w,a,g,slot,m,act}=encounter(1,2,6)
  t.after(()=>w.dispose())
  const target=g.nodes[21],foot=nearbyCover(w,slot.id,m.p,target)
  assert(foot)
  a.yaw=look(a.p,foot)
  a.device={id:'kit.wave',kind:'blaster',lift:1,raised:true}
  const clearance=(at:typeof a.p)=>Math.abs(dot(right(a.yaw),delta(at,a.p)))
  assert(clearance(m.p)>1)
  m.seen={id:g.roster[1],at:[...target],tick:w.state.tick-1}
  m.yaw=look(m.p,target);m.intent='cover';m.reason='break-sight'
  slot.node=1;slot.path=[2]
  act()
  assert(!m.retreat||clearance(m.retreat.p)>.8)
  assert(clearance(m.p)>1)
})
