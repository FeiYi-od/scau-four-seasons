// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {radiusOf} from '../src/content/loads'
import {dot,forward,look,mul,plane,right,vadd,wave,yawQ} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {bench} from '../src/systems/community/arrival'
import {play,release} from '../src/systems/community/game'
import {atHeight} from '../src/systems/community/motion'
import {matchGraph} from '../src/systems/community/routes'
import {nearbyCover} from '../src/systems/community/space'
import type {Emit,SoftMatch} from '../src/systems/community/state'
import {releaseAt} from '../src/systems/handheld'
import {placeHandPose} from '../src/systems/handPose'
import {carryPose} from '../src/systems/toolPose'

await ready()
const campus=compile(loadSources('campus'),'campus')
// Isolate a single participant, retaining the actual court, equipment,
// walking capsule, player and obstacles. Keep the entrance choreography
// independent of the small, reproducible encounters below.
function court(){
  const w=new World(campus)
  enterWorld(w,'dorm')
  const p=w.physics,a=w.actor,game=w.society.games.get('town.round')!,g=matchGraph(game.scrimmage),s=w.state.social!
  for(const node of g.nodes)p.ensure(node)
  const id=g.roster[1],m=s.people[id],e=w.society.kits.get(id)!
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  const step=()=>{p.step(()=>{});w.state.tick++}
  const begin=()=>{
    p.place(a.p);bench(w,s,id,true)
    w.state.tick=503;step()
  }
  a.p=[...g.nodes[6]];m.p=[...g.nodes[18]]
  const b:SoftMatch={
    id:game.id,start:450,end:450+g.seconds*HZ,cause:emit('scrimmage.started',game.id).id,
    slots:['player',...g.roster].map((key,i)=>({
      id:key,team:i<2?'jade':'amber',spent:0,throws:0,tags:0,next:680,invulnerable:i===1?700:0,
      node:i===2?18:g.spawns[i],path:[],blocked:0,plan:620,role:i?'bot':'player',readyAt:450
    })),score:[0,0],shots:{}
  }
  const slot=b.slots[2]
  const act=()=>{play(w,game,b,slot,2,e,emit);step()}
  return {w,p,a,game,g,id,m,e,b,slot,emit,act,begin}
}

test('scrimmage / a clear muzzle around a pillar cannot substitute for a sighting',t=>{
  const {w,p,a,id,m,e,b,slot,emit,begin}=court()
  t.after(()=>w.dispose())
  // The player ducked behind the column between observation and release.
  m.p=[829.05587,-9.26209,-281.83332];m.yaw=.52;m.pitch=-.16
  a.p=[826.78796,-9.76644,-285.16611]
  begin()
  slot.next=w.state.tick;slot.target='player'
  const at=atHeight(a.p,1.14)
  const pose=placeHandPose(carryPose(e,'right',false,m.pitch,10,1,0),m.p,m.yaw)
  const launch=releaseAt(p,e,slot.spent,pose.p,pose.q)
  assert(launch.start&&launch.blocked===undefined)
  assert(p.cast(atHeight(m.p,1.53),at,.015,[id,'player']))
  assert(!p.cast(launch.start,at,radiusOf(e)+.004,[id,'player']))
  assert(!release(w,b,slot,e,m,emit))
  assert.equal(slot.throws,0)
  assert.deepEqual(b.shots,{})
})

test('scrimmage / a hidden foothold protects both shoulders and has a walkable approach',t=>{
  const {w,p,id,g,begin}=court()
  t.after(()=>w.dispose())
  begin()
  const base=g.nodes[10],mark=g.nodes[6],eye=atHeight(mark,1.32)
  assert(!p.cast(atHeight(base,1.08),eye,.025,[],true))
  const goal=nearbyCover(w,id,base,mark)
  assert(goal)
  assert(!p.traceWalk(base,goal,[id]))
  assert(!p.standBlocker(goal,[id],.094))
  for(const offset of [-.13,0,.13]){
    const at=vadd(atHeight(goal,1.08),right(look(goal,mark)),offset)
    assert(p.cast(at,eye,.025,[],true))
  }
})

test('scrimmage / a player and their held kit at shoulder contact leave an outward step',t=>{
  const {w,p,a,game,id,m,begin,act}=court()
  t.after(()=>w.dispose())
  m.p=[829.05652,-9.2541,-281.782];a.p=[828.51862,-9.2748,-281.738]
  m.yaw=look(m.p,a.p);a.yaw=look(a.p,m.p)
  const initial=[...a.p],held=a.held=game.item!
  p.hold(held,true);p.warp(held,vadd(atHeight(a.p,1.25),forward(a.yaw),.2),yawQ(a.yaw))
  begin()
  assert.equal(p.standBlocker(m.p,[id,'player'],.094),held)
  assert.equal(p.standBlocker(m.p,[id,held],.094),'player')
  let gap=plane(m.p,a.p)
  for(let i=0;i<90&&gap<1.15;i++){
    act()
    assert(plane(m.p,a.p)>=gap-1e-6)
    gap=plane(m.p,a.p)
  }
  assert(gap>=1.15)
  assert.deepEqual(a.p,initial)
  assert.equal(a.held,held)
})

test('scrimmage / a running entrant keeps the supplied flank through the ready delay',t=>{
  const {w,g,b,m,slot,begin,act}=court()
  t.after(()=>w.dispose())
  const course=forward(look(m.p,g.nodes[19]))
  m.yaw=look(m.p,g.nodes[19]);m.v=mul(course,2)
  begin()
  b.slots[0].invulnerable=w.state.tick+200
  slot.path=[19,20,21];slot.readyAt=w.state.tick+130;slot.plan=w.state.tick-1
  for(let i=0;i<30;i++){
    act()
    assert(dot(m.v,course)>1)
  }
  assert.deepEqual(slot.path,[19,20,21])
  assert(plane(m.p,g.nodes[18])>.5)
})

test('scrimmage / rear proximity is not a sighting and recovery cannot preserve stale targets',t=>{
  const {w,g,a,m,b,slot,begin,act}=court()
  t.after(()=>w.dispose())
  a.p=[...g.nodes[19]];m.yaw=wave(look(m.p,a.p)+Math.PI)
  begin()
  assert(plane(m.p,a.p)<2.45)
  act()
  assert.equal(m.seen,undefined)
  assert.equal(slot.target,undefined)
  m.yaw=look(m.p,a.p);m.headYaw=0
  w.state.tick+=9;act()
  assert.equal(slot.target,'player')
  slot.tag=w.state.tick
  m.seen={id:'player',at:[...a.p],tick:w.state.tick-3*HZ}
  m.heard={at:[...a.p],tick:w.state.tick-2*HZ,cause:b.cause}
  act()
  assert.equal(m.seen,undefined)
  assert.equal(m.heard,undefined)
  assert.equal(slot.target,undefined)
})

test('scrimmage / the distant wing keeps its floor when a spectator stays behind the start column',t=>{
  const {w,p,g,m,b,slot,begin,act}=court()
  t.after(()=>w.dispose())
  const [,turn,next,...tail]=g.entrance!.wings[0].path
  m.p=[...g.nodes[turn]];m.yaw=look(m.p,g.nodes[next]);m.v=mul(forward(m.yaw),1.94)
  slot.node=turn;slot.path=[next,...tail]
  begin()
  b.slots[0].invulnerable=w.state.tick+2*HZ
  for(let i=0;i<HZ;i++){
    act()
    assert(p.support(m.p,.24,.31,[slot.id]))
  }
  assert(plane(m.p,g.nodes[turn])>1.7)
  assert.equal(slot.blocked,0)
})

test('scrimmage / a runner boxed into the screen exit backs up, then changes angle after a shot',t=>{
  const {w,g,m,a,slot,begin,act}=court()
  t.after(()=>w.dispose())
  const [entry,exit,...tail]=g.entrance!.wings[0].path
  const heading=look(g.nodes[entry],g.nodes[exit]),dir=forward(heading),side=right(heading)
  a.p=[...g.nodes[exit]]
  m.p=vadd(a.p,dir,-.75);m.yaw=heading;m.v=mul(dir,2.25)
  slot.node=entry;slot.path=[exit,...tail]
  begin()
  const spectator=[...a.p]
  for(let i=0;i<HZ;i++){
    act()
    assert(Math.cos(m.yaw-heading)>.8)
    assert(plane(m.p,a.p)>.53)
  }
  assert(plane(m.p,a.p)>1.75)
  const from=dot(m.p,side)
  let lateral=0
  for(let i=0;i<3*HZ;i++){
    act()
    if(slot.throws)lateral=Math.max(lateral,Math.abs(dot(m.p,side)-from))
  }
  assert(slot.throws>0)
  assert(lateral>.6)
  assert.deepEqual(a.p,spectator)
})
