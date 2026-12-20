// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {axes,isField,localPoint,worldPoint} from '../src/content/pitch'
import {goalFrame} from '../src/view/groundBoard'
import {cueFor} from '../src/systems/acoustics'
import {FootballKeys} from '../src/app/footballKeys'
import {ready} from '../src/kernel/physics'
import {checkCommand,HZ,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {dist,look,plane,yawQ} from '../src/kernel/math'
import {crossing,lane,outOfPlay,pass,shot} from '../src/systems/football/strikes'
import {setUp} from '../src/systems/football/tactics'
import {matchOverlay,type Footballer} from '../src/systems/football/state'
await ready()
const pitch='liuyi.pitch',ball='liuyi.ball',start='liuyi.kickoff'
const base:Pack=JSON.parse(readFileSync('content/packs/campus.football.json','utf8'))
function fixture(extra:Entity[]=[],override:Partial<NonNullable<Entity['pitch']>>={}){
  const entities=structuredClone(base.entities!),f=entities.find(isField)!
  const player=entities.find(e=>e.id===start)!
  f.p=[4,0,6];f.yaw=.87;Object.assign(f.pitch,override)
  player.p=worldPoint(f,[0,.017,4])
  player.anchor!.target=worldPoint(f,[0,1,0])
  for(const e of entities)if(e.footballer)e.p=worldPoint(f,e.id===f.pitch.host?[1.25,.015,2.25]:[10,.015,7])
  entities.find(e=>e.id===ball)!.p=worldPoint(f,[0,.136,3])
  const data:Pack={schema:1,id:'test',title:'test',map:'test',spawn:start,entities:[
    {id:'ground',name:'grass',p:[0,-.05,0],body:{mode:'fixed',shape:'box',size:[250,.1,250]}},
    ...entities,...extra]}
  return {data,f}
}
const make=(extra?:Entity[],config?:Partial<NonNullable<Entity['pitch']>>)=>{
  const {data}=fixture(extra,config)
  const w=new World(compile([{data,file:'test.json'}],'test'),true)
  w.advance(8)
  return w
}
function send(w:World,cmd:Cmd){
  const events=w.run(cmd,'agent')
  assert(!events.some(e=>e.type==='command.rejected'),JSON.stringify([cmd,events]))
  return events
}
function match(w:World){
  send(w,{type:'football',op:'invite'})
  send(w,{type:'football',op:'start'})
  w.advance(HZ)
  assert.equal(w.state.football?.phase,'gather')
  assert.equal(w.state.football?.players.length,0)
  w.advance(53)
  assert.equal(matchOverlay(w.state.football!,w.state.tick),1)
  assert.equal(w.state.football?.players.length,9)
  w.advance(118)
  assert.equal(w.state.football?.phase,'huddle')
  send(w,{type:'football',op:'play'})
  w.advance(96)
  assert.equal(w.state.football?.phase,'play')
  return w.state.football!
}
function place(w:World,p:Vec,v:Vec){
  const f=w.football.fields[0].field
  w.physics.warp(ball,worldPoint(f,p),yawQ(0),axes(v,f.yaw))
}
function pos(w:World){
  return localPoint(w.football.fields[0].field,w.physics.p(ball))
}

test('a pitch compiles its own rotated goals and stable sources, with only the organiser present',()=>{
  const w=make(),g=w.football.fields[0]
  assert.equal(g.players.length,9)
  const frame=goalFrame(g.field)
  for(const a of Object.values(frame.geometry.attributes))assert(a.array.every(Number.isFinite))
  frame.geometry.computeBoundingBox()
  const box=frame.geometry.boundingBox!,{length,goal:[width,height,depth]}=g.field.pitch
  assert(Math.abs(box.max.x-width/2)<.1&&Math.abs(box.max.y-height)<.1)
  assert(Math.abs(box.max.z-length/2-depth)<.05&&Math.abs(box.min.z+length/2+depth)<.05)
  frame.geometry.dispose()
  frame.material.dispose()
  assert.equal(w.nearby(120).filter(e=>e.capabilities.includes('footballer')).length,1)
  for(const e of g.players)assert.equal(w.physics.object(e.id).isEnabled(),g.host===e)
  const members=w.def.entities.filter(x=>x.tags?.some(t=>t.startsWith('goal.')))
  assert.equal(members.length,14)
  for(const e of members)assert(w.def.index[e.id]&&e.body?.mode==='fixed')
  let count=0
  w.physics.world.forEachCollider(c=>{if(!c.parent())count++})
  assert.equal(count,1+members.length)
  const {data}=fixture()
  data.entities!.pop()
  assert.throws(()=>compile([{file:'test',data}],'test'),/pitch-roster|squad/i)
  assert.equal(checkCommand({type:'football',op:'shoot',power:1}),null)
  assert.equal(checkCommand({type:'football',op:'pass',power:.6}),'unexpected-power')
  assert.equal(checkCommand({type:'football',op:'shoot',power:2}),'invalid-power')
  assert.equal(checkCommand({type:'football',op:'goal'}),'invalid-op')
  w.dispose()
})
test('a player passing the camera is still solid to bodies and does not hide a wall from the boom',()=>{
  const {f}=fixture(),p=(x:number)=>worldPoint(f,[x,1,2.25])
  const w=make([{id:'wall',p:p(3),name:'wall',body:{mode:'fixed',shape:'box',size:[.28,2,.28]}}])
  try{
    assert.equal(w.physics.cast(p(0),p(4),.16)?.id,f.pitch.host)
    assert.equal(w.physics.castCamera(p(0),p(4),.16,[],true)?.id,'wall')
    assert.equal(w.physics.castCamera(p(0),p(2),.16),null)
    assert.equal(w.physics.cast(p(0),p(2),.16)?.id,f.pitch.host)
  }finally{w.dispose()}
})

test('the complete ball must enter from the front, not beside the upright or above the crossbar',()=>{
  const {f}=fixture(),r=.11,z=f.pitch.length/2
  const line=(x:number,y:number,a=0,b=.2)=>crossing(f,[x,y,z+a],[x,y,z+b],r)
  assert(!line(0,.5,0,.09))
  assert(!line(0,.5,.15,-.1))
  assert.equal(line(0,.3)?.team,1)
  assert.equal(line(3.3,.3)?.goal,true)
  assert.equal(line(3.5,.3)?.goal,false)
  assert.equal(line(0,2.33)?.goal,false)
  assert.equal(line(0,-.5)?.goal,false)
  const corner=crossing(f,[33.7,.4,z-.16],[34,.41,z+.45],r)!
  assert.equal(corner.axis,0)
  assert.equal(corner.goal,false)
})
test('unattended practice is physical, posts and net stop the ball, reset and carrying keep one entity',()=>{
  const w=make(),f=w.football.fields[0].field,z=f.pitch.length/2
  const seq=w.events.seq,obj=w.physics.object(ball)
  place(w,[0,1,-z+.33],[0,0,-23]);w.advance(40)
  const goals=w.events.since(seq,{type:'football.goal'}).events
  assert.equal(goals.length,1)
  assert.equal(goals[0].data!.practice,true)
  assert(pos(w)[2]>-z-f.pitch.goal[2]-.05)
  place(w,[f.pitch.goal[0]/2,1,-z+.73],[0,0,-24]);w.advance(22)
  assert(pos(w)[2]>-z)
  assert.equal(w.events.since(seq,{type:'football.goal'}).events.length,1)
  send(w,{type:'football',op:'reset'});w.advance(32)
  assert(w.football.context()?.kick)
  send(w,{type:'grab',id:ball});w.advance(80)
  assert.equal(w.actor.held,ball)
  assert.equal(w.actor.dribble,undefined)
  assert(w.football.context()?.carrying)
  assert(!w.state.training)
  assert.equal(w.physics.object(ball),obj)
  w.dispose()
})
test('one command starts close control on the ground or drops the ball from the hands, cancel hands control back',()=>{
  const w=make()
  assert(w.football.context()?.kick&&!w.football.context()!.training)
  send(w,{type:'football',op:'practice'})
  assert.equal(w.state.training,pitch)
  send(w,{type:'cancel'});assert(!w.state.training)
  send(w,{type:'grab',id:ball});w.advance(104)
  const p=w.position(ball),body=w.physics.object(ball)
  assert.equal(w.actor.held,ball)
  send(w,{type:'football',op:'practice'})
  assert(w.football.context()?.training&&!w.actor.held)
  assert.equal(w.physics.object(ball),body)
  assert(dist(p,w.position(ball))<.1)
  w.advance(96)
  assert(plane(w.actor.p,w.position(ball))<1.49)
  assert(w.football.context()?.kick)
  send(w,{type:'football',op:'shoot',power:.33})
  w.advance(22)
  assert(plane(w.actor.p,w.position(ball))>3)
  send(w,{type:'cancel'})
  assert(!w.state.training)
  w.dispose()
})
test('joining is optional, line-up and time skip happen under black, only the organiser stays after everyone leaves',()=>{
  const w=make(),hour=w.state.hour
  assert(w.run({type:'football',op:'start'}).some(e=>e.data?.reason==='invite-first'))
  send(w,{type:'football',op:'invite'});w.advance(60)
  assert.equal(w.state.football?.players.length,0)
  send(w,{type:'cancel'})
  assert(!w.state.football)
  const m=match(w)
  assert(Math.abs(w.state.hour-hour-.2)<1e-5)
  assert.equal(w.nearby(120).filter(e=>e.capabilities.includes('footballer')).length,9)
  assert(w.football.context()?.kick)
  send(w,{type:'cancel'})
  w.advance(33)
  assert.equal(matchOverlay(m,w.state.tick),1)
  assert.equal(m.players.length,9)
  w.advance(5);assert.equal(m.players.length,0);assert.equal(matchOverlay(m,w.state.tick),1)
  w.advance(65);assert(!w.state.football)
  const g=w.football.fields[0]
  for(const e of g.players)assert.equal(w.physics.object(e.id).isEnabled(),g.host===e)
  assert(plane(g.host!.p,w.position(g.host!.id))<.01)
  w.dispose()
})
test('kick power, a lead pass, and a defender crossing the passing lane change play',()=>{
  const {f}=fixture()
  const b={p:[0,.108,-35] as Vec,v:[0,0,0] as Vec}
  const low=shot(f,b,0,[0,0,-1],.12,-.16),hard=shot(f,b,0,[0,0,-1],.92,-.16)
  assert(hard.v[2]<low.v[2]-10)
  assert(pass([0,0,0],[0,0,14],'a',true).v[2]>pass([0,0,0],[0,0,14],'a').v[2])
  const blocker:Footballer={id:'r',p:[.5,0,-42],v:[-2,0,0],team:1,role:'back',yaw:0}
  assert(lane(b.p,[0,0,-51],0,[blocker])<lane(b.p,[0,0,-51],0,[]))
  const w=make();match(w)
  const events=send(w,{type:'football',op:'pass'})
  const hit=events.find(e=>e.type==='football.kick')!
  assert(hit.data?.receiver)
  assert.equal(w.state.football!.passes[0],1)
  assert.equal(w.state.footwork?.kind,'pass')
  assert(w.run({type:'football',op:'shoot'}).some(e=>e.data?.reason==='cooldown'))
  w.advance(96)
  assert(plane(pos(w),[0,0,0])>4)
  assert(w.state.football!.players.some(r=>r.task==='receive'||r.task==='press'))
  w.dispose()
})
test('a striker facing away moves the ball off the standing leg before shooting',()=>{
  const player:Footballer={id:'demo',team:0,role:'forward',p:[0,0,0],v:[0,0,0],yaw:Math.PI}
  const strike={v:[0,1,-20] as Vec,kind:'shot' as const}
  const turn=setUp(player,{p:[0,.11,.54],v:[0,0,0]},strike)
  assert.equal(turn.kind,'touch')
  assert(Math.abs(turn.v[0])>2.5)
  assert.equal(setUp(player,{p:[0,.11,-.54],v:[0,0,0]},strike),strike)
  assert.equal(setUp(player,{p:[.52,.11,.28],v:[0,0,0]},strike),strike)
})

test('the referee awards the right restart, counts once, and gives the next kickoff to the conceding side',()=>{
  const w=make(),m=match(w),f=w.football.fields[0].field,z=f.pitch.length/2
  const x=crossing(f,[6,.2,-z+.3],[6,.2,-z-.3],.11)!
  m.last={id:'player',at:w.state.tick,team:0,kind:'shot'}
  assert.equal(outOfPlay(f,m,x).type,'goal-kick')
  m.last={id:m.players[6].id,at:w.state.tick,team:1,kind:'clear'}
  assert.equal(outOfPlay(f,m,x).type,'corner')
  place(w,[f.pitch.width/2-.12,.2,0],[18,0,0]);w.advance(4)
  assert.equal(m.phase,'out');assert.equal(m.serve,0);assert.equal(m.restart,'sideline')
  w.advance(380);assert.equal(m.phase,'play')
  place(w,[-1,1,-z+.15],[0,0,-24]);w.advance(3)
  assert.equal(m.phase,'goal');assert.equal(m.score[0],1)
  w.advance(180);assert.equal(matchOverlay(m,w.state.tick),1)
  w.advance(60)
  assert.equal(m.phase,'play');assert.equal(m.score[0],1);assert.equal(m.serve,1)
  assert.equal(m.last?.team,1)
  w.dispose()
})
test('a reachable shot can be parried, a ball beyond the keeper goes in, extra time ends on a goal',()=>{
  const w=make(),m=match(w),g=w.football.fields[0],z=g.field.pitch.length/2
  const r=m.players.find(q=>q.role==='keeper'&&q.team===1)!
  m.last={id:'player',team:0,kind:'shot',at:w.state.tick-16}
  place(w,[r.p[0]+.53,.56,r.p[2]+1.24],[0,.15,-18]);w.advance(3)
  assert.equal(m.saves[1],1);assert(r.dive)
  m.elapsed=HZ*g.field.pitch.seconds-1
  w.step();assert.equal(m.extra,true)
  place(w,[1,1,-z+.1],[0,0,-22]);w.advance(5)
  assert.equal(m.phase,'result');assert.equal(m.end,'golden')
  assert.equal(m.score[0],1);w.advance(HZ*8)
  assert(!w.state.football)
  w.dispose()
})
test('the shot clock and NPC positions can be restored, bad rosters fail atomically, travel cleans up',()=>{
  const w=make(),m=match(w)
  send(w,{type:'football',op:'pass'});w.advance(28)
  const snap=w.save(),id=m.players[2].id,at=w.position(id)
  w.advance(128);assert(dist(at,w.position(id))>.35)
  w.load(snap)
  assert(dist(at,w.position(id))<.001)
  assert.equal(w.football.context()?.phase,'play')
  const before=w.save()
  for(const bad of ['player','liuyi.ball','unknown']){
    const invalid=structuredClone(snap)
    invalid.state.football!.players[2].id=bad
    assert.throws(()=>w.load(invalid),/invalid-football/)
    assert.deepEqual(w.save(),before)
  }
  send(w,{type:'travel',id:start})
  assert(!w.state.football);assert(!w.physics.object(id).isEnabled())
  w.dispose()
})
test('a replay follows the same running, passing and scoring decisions',()=>{
  const w=make()
  match(w)
  send(w,{type:'football',op:'through'})
  w.advance(240)
  const x=replay(w.def,w.recording)
  assert.deepEqual(x.snapshot.state.football,w.state.football)
  assert.deepEqual(x.snapshot.objects[ball],w.save().objects[ball])
  w.dispose()
})
test('campus entry has a reachable ball and a real goal on the authored grass',()=>{
  const w=new World(compile(loadSources('campus'),'campus'),true)
  send(w,{type:'travel',id:start});w.advance(34)
  assert(w.football.context()?.kick);assert.equal(w.state.football,undefined)
  assert.equal(w.football.context()?.canAsk,false)
  assert(w.run({type:'football',op:'invite'}).some(e=>e.data?.reason==='host-too-far'))
  send(w,{type:'football',op:'practice'})
  send(w,{type:'look',yaw:look(w.actor.p,w.position(ball)),pitch:-.19})
  send(w,{type:'football',op:'shoot',power:.85})
  w.advance(44)
  assert(plane(w.actor.p,w.position(ball))>7)
  send(w,{type:'football',op:'reset'})
  const pt=worldPoint(w.football.fields[0].field,[4.55,.02,48.55])
  send(w,{type:'visit',p:pt,yaw:Math.PI});w.advance(30)
  assert(w.football.context()?.canAsk)
  const m=match(w)
  const f=w.football.fields[0].field
  for(const r of m.players){
    const q=worldPoint(f,r.p),support=w.physics.support(q,.3,.5,w.football.fields[0].ignore)
    assert(support&&Math.abs(q[1]-support.y)<.05,JSON.stringify({p:r.id,q,support}))
  }
  w.dispose()
})

test('one keyboard can play without a pointer, movement and shots never share a key',()=>{
  const keys=new FootballKeys('unknown')
  const arrows=new Set(['ArrowRight','ArrowUp','KeyE'])
  keys.begin(true,new Set())
  assert(keys.pending)
  keys.press('ArrowRight',2)
  assert(keys.classic)
  assert.deepEqual(keys.axes(arrows),{x:1,y:1,run:true})
  assert.deepEqual(['KeyS','KeyD','KeyW','KeyA'].map(c=>keys.press(c,3)),['pass','shoot','through','loft'])
  assert.deepEqual(keys.aim(arrows,{x:0,y:0},0,'shoot'),{heading:-Math.PI/4,corner:1})
  keys.begin(false,arrows)
  assert(!keys.classic)
  assert.equal(keys.press('KeyD',6),undefined)
  const walk=new Set(['KeyW','KeyA'])
  keys.begin(true,walk)
  keys.press('ArrowUp',8)
  assert(!keys.classic)
  assert.deepEqual(keys.axes(walk),{x:-1,y:1,run:false})
  assert.deepEqual(['KeyJ','KeyK','KeyI','KeyO'].map(c=>keys.press(c,9)),['pass','shoot','through','loft'])
  assert.equal(keys.swap(12),'classic')
  keys.begin(false,new Set())
  keys.begin(true,new Set())
  assert(keys.classic)
})

test('football / contact sound is tied to the strike, the save and restart do not double it',()=>{
  const w=make()
  try{
    send(w,{type:'football',op:'practice'})
    const fact=send(w,{type:'football',op:'shoot',power:.78}).find(a=>a.type==='football.kick')!
    const sound=cueFor(w,fact)!
    assert(sound.parts.length>0&&sound.samples?.length)
    assert(sound.distance<3&&sound.gain>0&&Math.abs(sound.pan)<1)
    const far={...fact,data:{...fact.data,at:[80,5,80]}}
    assert.equal(cueFor(w,far),undefined)
    assert.equal(cueFor(w,{...fact,type:'football.save'}),undefined)
    assert.equal(cueFor(w,{...fact,type:'football.restart',data:{kind:'sideline'}}),undefined)
    assert.equal(cueFor(w,{...fact,type:'football.finished'})?.parts.length,9)
  }finally{w.dispose()}
})
