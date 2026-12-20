// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {capacity,radiusOf} from '../src/content/loads'
import {delta,dot,look,mul,plane,right,vadd,zero} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {bench} from '../src/systems/community/arrival'
import {play,release,start} from '../src/systems/community/game'
import {atHeight} from '../src/systems/community/motion'
import type {Emit} from '../src/systems/community/state'
import {releaseAt} from '../src/systems/handheld'
import {placeHandPose} from '../src/systems/handPose'
import {carryPose} from '../src/systems/toolPose'

await ready()
const campus=compile(loadSources('campus'),'campus')
// Begin at the six authored stations to isolate combat decisions from
// the entrance. Use physical bodies and the same shot as a real match.
function court(){
  const w=new World(campus)
  enterWorld(w,'dorm')
  const p=w.physics,s=w.state.social!,game=w.society.games.get('town.round')!,g=game.scrimmage
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  for(const node of g.nodes)p.ensure(node)
  w.actor.p=[...g.nodes[6]];p.place(w.actor.p)
  w.state.tick=510
  const cause=emit('scrimmage.accepted',game.id).id
  s.intro={id:game.id,host:g.host,cause,tick:w.state.tick,walk:0,guide:0,from:[...w.actor.p],extra:true}
  start(w,game,cause,emit)
  const b=s.match!,actors=b.slots.slice(1).map((slot,index)=>{
    const id=slot.id,e=w.society.kits.get(id)!,m=s.people[id]
    m.p=[...g.nodes[slot.node]];m.v=zero()
    m.yaw=look(m.p,slot.team==='amber'?w.actor.p:g.nodes[21])
    bench(w,s,id,true)
    return {id,e,m,slot,act:()=>play(w,game,b,slot,index+1,e,emit)}
  })
  p.step(()=>{})
  return {w,p,s,g,b,actors,emit}
}

test('squads / a second partner crossing a clear shot stops the release until the stride is outward',t=>{
  const {w,p,s,g,b,actors,emit}=court()
  t.after(()=>w.dispose())
  const [{id,e,m,slot},target,other,partner]=actors
  bench(w,s,other.id,false)
  target.m.p=[...g.nodes[16]]
  m.yaw=look(m.p,target.m.p)
  slot.target=target.id;slot.next=w.state.tick
  bench(w,s,id,true);bench(w,s,target.id,true)
  const pose=placeHandPose(carryPose(e,'right',false,0,10,1,0),m.p,m.yaw)
  const shot=releaseAt(p,e,0,pose.p,pose.q)
  assert(shot.start)
  const across=right(m.yaw)
  partner.m.p=vadd(vadd(shot.start,shot.velocity,.19),across,.61)
  partner.m.p[1]=p.support(partner.m.p,.2,2)!.y+.014
  bench(w,s,partner.id,true);p.step(()=>{})
  assert(!p.cast(shot.start,atHeight(target.m.p,1.14),radiusOf(e)+.004,[id,target.id]))
  partner.m.v=mul(across,-3.15)
  assert(!release(w,b,slot,e,m,emit))
  assert.equal(slot.spent,0)
  partner.m.v=mul(across,3.15)
  assert(release(w,b,slot,e,m,emit))
  assert.equal(slot.spent,1)
})

test('squads / the last observer stays up and an empty kit waits for the other reload',t=>{
  const {w,p,actors}=court()
  t.after(()=>w.dispose())
  const [,{slot,m,e,act},first,,second]=actors
  const now=w.state.tick
  m.seen={id:'player',at:[...w.actor.p],tick:now}
  slot.fire=now-35;slot.next=now+115;slot.throws=1
  first.m.intent='cover'
  second.m.intent='search'
  act()
  assert.equal(m.intent,'cover')
  second.slot.reload=now-15
  w.state.tick++;act()
  assert.notEqual(m.intent,'cover')
  slot.throws=slot.spent=m.spent=capacity(e);p.loadRounds(e,slot.spent)
  w.state.tick++;act()
  assert.equal(slot.reload,undefined)
  delete second.slot.reload
  w.state.tick++;act()
  assert.equal(slot.reload,w.state.tick)
  assert.equal(m.intent,'reload')
})

test('squads / both additional runners use their own angles, move and stagger real planted launches',t=>{
  const {w,p,b,actors}=court()
  t.after(()=>w.dispose())
  const last=new Map<string,number>(),walked=actors.map(()=>0)
  let shared=0,tucked=0
  for(let step=0;step<675;step++){
    const goals=new Set<string>()
    for(const [i,{slot,m,act}] of actors.entries()){
      const before=m.p
      act()
      walked[i]+=plane(before,m.p)
      if(slot.path.length){
        const key=slot.team+'-'+slot.path.at(-1)
        if(goals.has(key))shared++
        goals.add(key)
      }
      if(m.intent==='cover'&&m.seen&&p.cast(atHeight(m.p,1.08),atHeight(m.seen.at,1.32),.025,[],true))tucked++
      if(slot.fire!==w.state.tick)continue
      assert.deepEqual(m.v,zero())
      assert(w.state.tick-m.since>=25)
      assert(w.state.tick-(last.get(slot.team)??0)>=17)
      last.set(slot.team,w.state.tick)
    }
    p.step(()=>{});w.state.tick++
  }
  assert.equal(b.slots.length,6)
  assert(walked.every(d=>d>2),String(walked))
  assert(actors.every(a=>a.slot.throws>0))
  assert(tucked>20)
  assert(shared<40)
})

test('squads / support slips out of a newly raised player lane, but never reacts through a column',t=>{
  for(const [here,player,blocked,camera] of [[7,5,false,false],[19,21,false,false],[7,15,true,false],[7,5,false,true]] as const){
    const {w,p,g,s,actors}=court()
    t.after(()=>w.dispose())
    const [{id,m,slot,act}]=actors
    for(const peer of actors.slice(1))bench(w,s,peer.id,false)
    const a=w.actor
    a.p=[...g.nodes[player]];p.place(a.p)
    m.p=[...g.nodes[here]];m.yaw=a.yaw=look(a.p,m.p);a.pitch=0
    bench(w,s,id,true);p.step(()=>{})
    slot.node=here;slot.plan=w.state.tick+220;slot.readyAt=w.state.tick
    const side=right(a.yaw),offset=()=>Math.abs(dot(delta(m.p,a.p),side))
    assert.equal(!!p.cast(atHeight(m.p),atHeight(a.p),.015,[],true),blocked)
    // The camera also has a fully raised pose. It isn't a firing lane.
    a.device=camera?{id:'kit.camera',kind:'camera',lift:1,raised:true}:{id:'kit.wave',kind:'blaster',lift:1,raised:true}
    for(let i=0;i<47;i++){
      const before=offset()
      act();p.step(()=>{});w.state.tick++
      assert(offset()>=before-.001)
      assert(plane(m.p,g.nodes[here])<1.24)
    }
    assert(blocked||camera?offset()<.001:offset()>.91)
  }
})

test('squads / turning on planted feet does not abandon a verified retreat',t=>{
  const {w,p,g,s,actors}=court()
  t.after(()=>w.dispose())
  const [{m,slot,act},foe]=actors
  for(const peer of actors.slice(1))bench(w,s,peer.id,false)
  const mark=g.nodes[16],goal=vadd(m.p,delta(g.nodes[1],m.p),.25)
  m.yaw=look(goal,m.p);m.seen={at:[...mark],id:foe.id,tick:w.state.tick}
  m.retreat={p:[...goal],until:w.state.tick+90}
  slot.throws=1;slot.fire=w.state.tick-3;slot.next=w.state.tick+186
  const initial=plane(m.p,goal)
  assert(!p.traceWalk(m.p,goal,[slot.id]))
  for(let tick=0;tick<45;tick++){
    act();p.step(()=>{});w.state.tick++
    assert.equal(slot.blocked,0)
    assert.deepEqual(m.retreat?.p,goal)
    if(tick<12)assert.equal(plane(m.p,goal),initial)
  }
  assert(plane(m.p,goal)<initial-.15)
})
