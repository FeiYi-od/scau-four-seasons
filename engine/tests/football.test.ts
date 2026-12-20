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
import {FootballKeys,footballActions} from '../src/app/footballKeys'
import {ready} from '../src/kernel/physics'
import {checkCommand,HZ,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {dist,look,plane,yawQ} from '../src/kernel/math'
import {crossing,lane,outOfPlay,pass,shot} from '../src/systems/football/strikes'
import {lateContact} from '../src/systems/football/setPieces'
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
  const run=w.state.footRun!
  assert(run.ticks>0&&run.right)
  w.advance(run.ticks-1)
  assert(plane(w.actor.p,w.position(ball))<.7,'take the last stride before striking')
  w.step()
  assert.equal(w.state.footwork?.at,w.state.tick)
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
  const seq=w.events.seq
  assert.equal(footballActions(w.football.context()!),'all')
  const events=send(w,{type:'football',op:'pass'})
  assert.equal(footballActions(w.football.context()!),'watch')
  assert(!events.some(e=>e.type==='football.kick'))
  const run=w.state.football?.set?.run
  assert(run)
  w.advance(run.ticks-1)
  assert(plane(pos(w),[0,0,0])<.012)
  assert.equal(w.state.football!.elapsed,0)
  w.step()
  const hit=w.events.since(seq).events.find(e=>e.type==='football.kick')!
  assert(hit.data?.receiver)
  assert.equal(w.state.football!.passes[0],1)
  assert.equal(w.state.footwork?.kind,'pass')
  assert(w.run({type:'football',op:'shoot'}).some(e=>e.data?.reason==='cooldown'))
  w.advance(96)
  assert(plane(pos(w),[0,0,0])>4)
  assert(w.state.football!.players.some(r=>r.task==='receive'||r.task==='press'||r.task==='carry'&&r.id===hit.data?.receiver),'the intended receiver must either be running onto this pass or already have it')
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

test('both teams read the outgoing through ball immediately and an intervening player can win it',()=>{
  // Mirror a cross-field pass on the rotated pitch, with a runner already
  // advancing. The same defence is open unless the player steps into it.
  for(const [side,cut] of [[0,false],[1,false],[1,true]] as const){
    const w=make(),m=match(w),f=w.football.fields[0].field
    try{
      send(w,{type:'football',op:'pass'});w.advance(17)
      const sign=side?-1:1
      const here=(x:number,z:number,y=.012):Vec=>[sign*x,y,sign*z]
      const passer=m.players.find(r=>r.team===side&&r.role===(side?'right':'left'))!
      const wing=m.players.find(r=>r.team===side&&r.role===(side?'left':'right'))!
      const marker=m.players.find(r=>r.team!==side&&r.role==='back')!
      w.actor.p=worldPoint(f,cut?[0,.012,8.6]:here(0,44))
      w.actor.yaw=f.yaw??0;w.actor.v=[0,0,0];w.physics.place(w.actor.p)
      for(const [i,r] of m.players.entries()){
        r.p=r===passer?here(-9,-.2):r===wing?here(16,-6.5):r===marker?here(-9,1.84):here(-26+i*4,r.team===side?39:-42)
        r.v=here(0,r===passer?-4.4:r===wing?-5.4:0,0);r.yaw=r.team?Math.PI:0
        r.task=r===wing?'run':'wait';r.aim=[...r.p]
        delete r.kick
        w.physics.warp(r.id,worldPoint(f,r.p),yawQ((f.yaw??0)+r.yaw))
      }
      place(w,here(-8.76,-.84,.11),here(2,-3,0))
      delete m.firstTouch
      m.last={id:passer.id,team:side,kind:'touch',at:w.state.tick-11}
      m.owner=passer.id;m.controlAt=w.state.tick-71
      w.step()
      const sent=w.state.football!.last!
      assert.equal(sent.kind,'through');assert.equal(sent.to,wing.id)
      assert.equal(wing.task,'receive')
      assert(wing.aim[0]*sign>0&&wing.aim[2]*sign<-7,'run into the lane on the contact tick')
      if(cut)send(w,{type:'move',forward:1,right:0,sprint:true,brake:false})
      for(let i=0;i<150&&m.last===sent;i++)w.step()
      assert.equal(m.last?.id,cut?'player':wing.id)
      assert.equal(m.last?.kind,'stop')
    }finally{w.dispose()}
  }
})

test('the referee awards the right restart, counts once, and gives the next kickoff to the conceding side',()=>{
  const w=make(),m=match(w),f=w.football.fields[0].field,z=f.pitch.length/2
  send(w,{type:'football',op:'pass'});w.advance(21)
  assert(!m.set)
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
  assert(m.set);assert.equal(!!m.last,false)
  assert.equal(footballActions(w.football.context()!),'watch')
  w.advance(50)
  assert.equal(footballActions(w.football.context()!),'all')
  assert.equal(w.state.football?.last?.team,1)
  w.dispose()
})
test('a reachable shot can be parried, a ball beyond the keeper goes in, extra time ends on a goal',()=>{
  const w=make(),m=match(w),g=w.football.fields[0],z=g.field.pitch.length/2
  send(w,{type:'football',op:'pass'});w.advance(21)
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
    const seq=w.events.seq
    send(w,{type:'football',op:'shoot',power:.78})
    assert.equal(w.events.since(seq,{type:'football.kick'}).events.length,0)
    w.advance(w.state.footRun!.ticks)
    const shots=w.events.since(seq,{type:'football.kick'}).events
    assert.equal(shots.length,1)
    const fact=shots[0]
    assert.equal(fact.tick,w.state.tick)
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

test('a live kickoff waits for the pass, respects both halves and survives a mid-stride save',()=>{
  const w=make(),m=match(w),f=w.football.fields[0].field
  try{
    const start=pos(w),seq=w.events.seq
    send(w,{type:'move',forward:1,right:0,sprint:true,brake:false})
    w.advance(480)
    assert.equal(m.server,'player')
    assert.equal(m.elapsed,0)
    assert(plane(start,pos(w))<.008)
    assert(plane(localPoint(f,w.actor.p),start)<1)
    for(const r of m.players){
      assert(r.team?r.p[2]<=0:r.p[2]>=0)
      if(r.team)assert(plane(r.p,start)>=9.15)
    }
    assert.equal(w.events.since(seq,{type:'football.kick'}).events.length,0)
    send(w,{type:'football',op:'pass'});w.advance(4)
    const snap=w.save(),run=m.set?.run
    assert(run&&run.ticks>5)
    assert(w.run({type:'football',op:'shoot'}).some(e=>e.data?.reason==='cooldown'))
    w.advance(32)
    const kicked=pos(w)
    assert(plane(start,kicked)>2)
    assert.equal(m.passes[0],1);assert(m.elapsed>0)
    w.load(snap);w.advance(33)
    assert(plane(kicked,pos(w))<.01)
    assert.equal(w.state.football?.passes[0],1)
    for(const change of [{ticks:0},{target:[11,0,0]},{hit:{v:[0,100,0],kind:'shot'}}]){
      const invalid=structuredClone(snap)
      Object.assign(invalid.state.football!.set!.run!,change)
      assert.throws(()=>w.load(invalid),/invalid-football/)
    }
  }finally{w.dispose()}
})

test('a late shoulder through the runner differs from a clean interception inside or outside the box',()=>{
  const {f}=fixture()
  const attacker:Footballer={id:'player',team:0,role:'forward',p:[0,0,-37],v:[0,0,-1],yaw:0}
  const defender:Footballer={id:'away',team:1,role:'back',p:[0,0,-36.17],v:[0,0,-5],yaw:0}
  const b={p:[0,.11,-37.52] as Vec,v:[0,0,-2] as Vec}
  assert.equal(lateContact(f,b,attacker,defender)?.type,'penalty')
  assert(!lateContact(f,b,attacker,{...defender,v:[0,0,0]}))
  assert(!lateContact(f,b,attacker,{...defender,p:[.60,0,-36.38]}),'a parallel run outside shoulder width is clean')
  assert(!lateContact(f,b,{...attacker,yaw:Math.PI},defender),'shielding in front is not a chase from behind')
  assert(!lateContact(f,b,attacker,{...defender,p:[0,0,-37.8]}))
  b.p[2]+=10;attacker.p[2]+=10;defender.p[2]+=10
  assert.equal(lateContact(f,b,attacker,defender)?.type,'free-kick')
  assert(!lateContact(f,b,attacker,{...defender,team:0},true))
})

test('penalty and free-kick drills share the match ball, wait for contact and let the keeper play',()=>{
  const w=make(),f=w.football.fields[0].field,end=f.pitch.length/2
  try{
    assert(w.run({type:'football',op:'penalty'}).some(e=>e.data?.reason==='not-practising'))
    send(w,{type:'football',op:'practice'})
    send(w,{type:'football',op:'penalty'})
    w.load(w.save())
    w.advance(132)
    const m=w.state.football!
    assert(m.set)
    assert.equal(m.drill,'penalty');assert.equal(m.elapsed,0)
    assert.equal(m.players.length,1)
    assert.equal(m.players[0].role,'keeper')
    const left=w.football.practiceAim(.55,{corner:-1})!,right=w.football.practiceAim(.55,{corner:1})!
    assert(localPoint(f,left)[0]<-2.5&&localPoint(f,right)[0]>2.5)
    assert(Math.abs(localPoint(f,left)[2]+end)<.001)
    assert(right[1]<w.football.practiceAim(.82,{corner:1})![1])
    assert.equal(footballActions(w.football.context()!),'shoot')
    assert.equal(m.server,'player')
    const b=pos(w),keeper=m.players.find(r=>r.role==='keeper'&&r.team===1)!
    assert(Math.abs(b[2]+end-11)<.02&&Math.abs(b[0])<.01)
    assert(Math.abs(keeper.p[2]+end)<.14)
    for(const r of m.players)if(r!==keeper)assert(plane(b,r.p)>9.15&&r.p[2]>b[2])
    send(w,{type:'football',op:'shoot',power:.6,corner:0})
    w.advance(9)
    assert(plane(b,pos(w))<.01)
    w.advance(90)
    assert.equal(m.shots[0],1)
    assert.equal(m.saves[1],1)
    send(w,{type:'football',op:'reset'});w.advance(135)
    send(w,{type:'football',op:'shoot',power:.67,corner:-1});w.advance(104)
    assert.equal(m.score[0],1)
    assert.equal(m.shots[0],2)
    w.advance(274)
    assert(m.set&&m.phase==='play')
    send(w,{type:'football',op:'free-kick'});w.advance(148)
    assert.equal(m.drill,'free-kick');assert.equal(m.shots[0],0)
    assert.equal(m.players.length,3)
    assert.equal(m.players.filter(r=>r.team===1&&Math.abs(plane(pos(w),r.p)-9.43)<.1).length,2)
    send(w,{type:'football',op:'shoot',power:.69,corner:1});w.advance(38)
    assert.equal(m.shots[0],1)
    assert(pos(w)[1]>.26)
    const wall=m.players.filter(r=>r.blockAt!==undefined)
    assert.equal(wall.length,2)
    for(const r of wall)assert(w.position(r.id)[1]-worldPoint(f,r.p)[1]>.025,'both wall capsules should leave the grass')
    assert(wall.every(r=>r.team===1))
    w.load(w.save());w.advance(540)
    assert.equal(w.state.football?.drill,'free-kick')
    assert(w.state.football?.set)
    send(w,{type:'cancel'})
    assert(!w.state.football)
  }finally{w.dispose()}
})

test('solo drills release movement, the ball and the temporary cast on the very next step',()=>{
  for(const stage of ['lineup','ready','aim','approach','flying','result','next']){
    const w=make(),g=w.football.fields[0]
    try{
      send(w,{type:'football',op:'practice'})
      send(w,{type:'football',op:'penalty'})
      if(stage!=='lineup')w.advance(stage==='ready'?15:40)
      if(['approach','flying','result','next'].includes(stage)){
        send(w,{type:'football',op:'shoot',power:.67,corner:-1})
        w.advance(stage==='approach'?6:stage==='flying'?30:stage==='result'?90:207)
      }
      const m=w.state.football!
      if(stage==='approach')assert(m.set?.run)
      if(stage==='flying')assert(m.attempt!==undefined)
      if(stage==='result')assert.equal(m.phase,'goal')
      if(stage==='next')assert(m.set&&!m.set.run)
      if(stage==='ready'||stage==='lineup')assert.equal(m.phase,stage)
      w.load(w.save())
      const p=[...w.actor.p] as Vec
      const events=send(w,stage==='result'?{type:'cancel'}:{type:'football',op:'leave'})
      assert.equal(events.filter(e=>e.type==='football.ended').length,1)
      assert(!w.state.football&&!w.state.training&&!w.state.footwork&&!w.state.footRun,stage)
      for(const r of g.players)assert.equal(w.football.active(r.id),r===g.host)
      assert(!w.football.practiceAim(.5,{}))
      const before=pos(w)
      send(w,{type:'move',forward:-1,right:0,sprint:false,brake:false})
      w.advance(36)
      assert(plane(p,w.actor.p)>.18,stage)
      if(stage==='approach')assert(plane(before,pos(w))<.06,'cancel must not dispatch a late shot')
      assert(!w.state.football)
    }finally{w.dispose()}
  }
})

test('a late challenge at our goal sets an away penalty, waits for their run and charges no clock time',()=>{
  const w=make(),m=match(w),g=w.football.fields[0],f=g.field
  try{
    send(w,{type:'football',op:'pass'});w.advance(100)
    const away=m.players.find(r=>r.role==='forward')!
    away.p=[0,.01,38];away.yaw=Math.PI;away.v=[0,0,1];m.owner=away.id
    w.physics.warp(away.id,worldPoint(f,away.p),yawQ(Math.PI+(f.yaw??0)))
    w.actor.p=worldPoint(f,[0,.01,37.17]);w.actor.v=[0,0,0]
    w.actor.yaw=(f.yaw??0)-Math.PI;delete w.actor.facing
    w.physics.place(w.actor.p);place(w,[0,.11,38.47],[0,0,1])
    const at=m.elapsed,seq=w.events.seq
    const facts=send(w,{type:'football',op:'challenge'})
    assert(facts.some(e=>e.type==='football.foul'&&e.subject==='player'&&e.target===away.id))
    assert.equal(m.phase,'out');assert.equal(m.serve,1);assert.equal(m.restart,'penalty')
    assert(Math.abs(m.spot[2]-f.pitch.length/2+11)<.02)
    w.advance(150)
    assert.equal(w.football.context()?.taker,away.id)
    assert.equal(w.football.context()?.kick,false)
    assert.equal(m.elapsed,at)
    w.advance(90)
    const hits=w.events.since(seq,{type:'football.kick'}).events
    assert.equal(hits.length,1)
    assert.equal(hits[0].subject,away.id)
    assert.equal(hits[0].data?.kind,'shot')
    assert.equal(m.shots[1],1)
    assert(m.elapsed>at&&m.elapsed<at+16)
  }finally{w.dispose()}
})
test('a wall deflection awards the corner to the shooters without a phantom second strike',()=>{
  const w=make(),m=match(w),g=w.football.fields[0],z=g.field.pitch.length/2
  try{
    send(w,{type:'football',op:'pass'});w.advance(100)
    const d=m.players.find(r=>r.role==='back'&&r.team===1)!
    const seq=w.events.seq
    m.last={id:'player',kind:'shot',at:w.state.tick,team:0}
    w.football.contact('liuyi.ball',d.id)
    w.football.contact(d.id,'liuyi.ball')
    place(w,[7,.18,-z+.15],[0,0,-22]);w.advance(4)
    assert.equal(m.phase,'out');assert.equal(m.restart,'corner')
    assert.equal(m.serve,0)
    assert.equal(w.events.since(seq,{type:'football.deflected'}).events.length,1)
    assert.equal(w.events.since(seq,{type:'football.kick'}).events.length,0)
    w.advance(150)
    assert.equal(m.server===undefined,false)
    assert.equal(w.football.context()?.restart,'corner')
    w.advance(100)
    assert.equal(m.last?.kind,'loft')
    assert.equal(m.passes[0],2)
  }finally{w.dispose()}
})
test('a practice run-up is cancelled if another body moves the ball or the player travels',()=>{
  const w=make()
  try{
    send(w,{type:'football',op:'practice'})
    const seq=w.events.seq
    send(w,{type:'football',op:'shoot'})
    w.advance(3);const snap=w.save()
    assert(snap.state.footRun)
    place(w,[0,.12,-2],[0,0,0]);w.advance(32)
    assert.equal(w.state.footRun,undefined)
    assert.equal(w.events.since(seq,{type:'football.kick'}).events.length,0)
    w.load(snap)
    send(w,{type:'travel',id:start})
    assert.equal(w.state.footRun,undefined)
    assert.equal(w.state.training,undefined)
    const invalid=structuredClone(snap)
    invalid.state.footRun!.hit.v=[NaN,0,1]
    assert.throws(()=>w.load(invalid),/invalid-football/)
  }finally{w.dispose()}
})
