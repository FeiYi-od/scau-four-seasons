// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import R from '@dimforge/rapier3d-compat'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {roundId} from '../src/content/loads'
import type {Vec} from '../src/content/schema'
import {dist,forward,look,plane,vadd,zero} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {DT,G,HZ,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {bench} from '../src/systems/community/arrival'
import {anticipateBound,boundPose,flight,land,lift,push,rest} from '../src/systems/community/bound'
import {start} from '../src/systems/community/game'
import {project} from '../src/systems/community/motion'
import {stature} from '../src/systems/community/stature'
import type {Emit} from '../src/systems/community/state'

await ready()
const campus=compile(loadSources('campus'),'campus')
const apex=push+flight/2,down=push+flight,recovered=down+land
const wire=<T>(s:T):T=>JSON.parse(JSON.stringify(s))

// Reach the court only through player commands, including the handover.
function join(w:World){
  const g=w.society.games.get('town.round')!.scrimmage
  function send(cmd:Cmd){
    const rejection=w.run(cmd).find(f=>f.type==='command.rejected')
    assert(!rejection,JSON.stringify(rejection))
  }
  enterWorld(w,'dorm');w.advance(30)
  send({type:'use'});send({type:'talk',id:g.host,choice:'extra'})
  for(let i=0;i<6*HZ&&w.state.social?.intro?.handoff;i++)w.step()
  for(let i=0;i<128;i++){
    const goal=w.society.objective()!
    if(goal.phase==='signal')break
    send({type:'look',yaw:look(w.actor.p,goal.target),pitch:.12})
    send({type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
    w.advance(5)
  }
  send({type:'move',forward:0,right:0});w.advance(22)
  assert.equal(w.society.objective()?.phase,'signal')
  send({type:'use'})
  const watch=(node:number,height:number,offset=0)=>{
    const to=g.nodes[node]
    send({type:'look',yaw:look(w.actor.p,to),pitch:Math.atan2(to[1]+height-w.eye[1],plane(w.actor.p,to))+offset})
  }
  watch(3,1.38)
  let turned=false
  for(let i=0;i<18*HZ&&!w.state.social?.match;i++){
    const partner=w.state.social?.intro?.partner
    if(!turned&&partner&&w.state.tick-partner.tick>=44){watch(21,1.45,.055);turned=true}
    w.step()
  }
  assert.equal(w.state.social?.match?.slots.length,6)
  send({type:'aim',raised:true})
}

test('bounds / a live runner takes off, restores at the apex, lands once and leaves on foot after a cancellation',t=>{
  const w=new World(campus),p=w.physics
  t.after(()=>w.dispose())
  join(w)
  // Keep the launch and its ownership real. Set up a low, intercepting
  // trajectory on the next defender sample independent of tactical tuning.
  w.advance(120)
  w.run({type:'activate'});w.advance(15)
  const shot=w.events.since(0,{type:'toy.launched'}).events.at(-1)!
  const match=w.state.social!.match!,i=2,defender=w.state.social!.people[match.slots[i].id]
  while((w.state.tick+1+2*i)%7)w.step()
  const dir=forward(defender.yaw+(defender.headYaw??0))
  p.warp(shot.target!,vadd(vadd(defender.p,dir,2.4),[0,.34,0]),undefined,vadd(defender.v,dir,-10))
  const event=w.step().find(f=>f.type==='resident.jumped')
  assert(event,'defender missed the low incoming shot')
  assert.equal(event.subject,match.slots[i].id)
  const {subject:id,tick:at,data}=event
  const runner=()=>w.state.social!.people[id]
  const m=runner(),b=w.state.social!.match!,slot=b.slots.find(a=>a.id===id)!
  assert.equal(event.data?.reason,'low-round')
  assert.equal(event.cause,shot.id)
  assert.deepEqual(m.jump,{at,cause:event.id,lead:event.data?.lead})
  assert.equal(slot.invulnerable,0)
  assert(slot.next>=at+recovered)
  const ignored=['player',...b.slots.map(a=>a.id),...p.dynamic]
  function check(){
    const m=runner(),t=w.state.tick,u=t-at-push
    const h=.5*G*Math.max(0,u*(flight-u))*DT*DT
    assert(Math.abs(lift(m,t)-h)<1e-10)
    const foot=w.position(id),c=p.object(id).collider(0)
    assert(dist(foot,vadd(m.p,[0,h,0]))<1e-6)
    assert(dist(foot,p.p(id))<.001)
    // The capsule has a 14 mm sole margin at any crouch depth.
    assert(Math.abs(c.translation().y-c.halfHeight()-c.radius()-foot[1]-.014)<.001)
    assert.equal(p.standBlocker(foot,ignored,.094),null)
    const pose=boundPose(m,t)
    if(t-at>=recovered)assert.equal(pose,undefined)
    else{
      assert(pose&&Math.abs(pose.height-h)<1e-10)
      assert.equal(pose.lead,data?.lead)
      if(u===flight/2)assert.equal(pose.tuck,1)
      if(u<0&&u>-push||u>flight)assert(pose.squat>0)
    }
  }
  function step(){
    const events=w.step().filter(f=>f.subject===id)
    check()
    assert(!events.some(e=>e.type==='resident.jumped'))
    if(w.state.tick-at<recovered)assert(!events.some(e=>e.type==='scrimmage.launched'))
    const foot=events.find(e=>e.type==='resident.footstep')
    if(foot){
      assert.equal(lift(runner(),w.state.tick),0)
      assert.deepEqual(foot.data?.at,runner().p)
    }
    return foot
  }
  check()
  for(let i=0;i<apex;i++)step()
  const saved=wire(w.save()),high=w.position(id)
  assert(Math.abs(high[1]-runner().p[1]-.1962)<1e-6)
  function landAndWalk(){
    const contacts:unknown[]=[]
    for(let i=0;i<HZ*2;i++){
      const f=step()
      if(f)contacts.push([f.tick,f.data?.foot])
    }
    assert(contacts.length>0,'no footsteps after landing')
    return contacts
  }
  const steps=landAndWalk()
  w.load(saved)
  check()
  assert.deepEqual(w.position(id),high)
  assert.deepEqual(w.events.since().events,[])
  assert.equal(w.events.trace(event.id).path.at(-1)?.type,'resident.jumped')
  assert.deepEqual(landAndWalk(),steps)
  for(const bad of [{cause:b.cause},{at:at+1},{lead:-m.jump!.lead}]){
    const copy=structuredClone(saved)
    Object.assign(copy.state.social!.people[id].jump!,bad)
    assert.throws(()=>w.load(copy),/invalid-community/)
  }
  // A pre-jump save stores the floor point only.
  const old=structuredClone(saved)
  delete old.state.social!.people[id].jump
  w.load(old)
  assert(dist(p.p(id),runner().p)<.001)

  w.load(saved)
  w.run({type:'cancel'})
  assert(!w.state.social!.match&&w.society.active(id))
  check()
  for(let i=0;i<20*HZ&&w.society.active(id);i++){
    if(w.state.tick-at<recovered)step()
    else w.step()
  }
  assert(!w.society.active(id)&&!p.object(id).isEnabled())
  assert.equal(runner().jump,undefined)
  w.load(wire(w.save()))
  assert(!p.object(id).isEnabled())
})

// Replay one approach measured on the actual 16→17 lane. Isolate the
// runner for controlled geometry, cooldown and live ball contact cases.
function approach(){
  const w=new World(campus),p=w.physics,s=w.state.social!
  enterWorld(w,'dorm')
  const game=w.society.games.get('town.round')!,g=game.scrimmage
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  w.state.tick=400
  const cause=emit('scrimmage.accepted',game.id).id
  s.intro={id:game.id,host:g.host,cause,tick:w.state.tick,walk:0,guide:0,from:[...w.actor.p],extra:true}
  start(w,game,cause,emit)
  const b=s.match!,i=4,slot=b.slots[i],id=slot.id,m=s.people[id]
  w.state.tick=601 // (tick + 2 * i) % 7 === 0
  m.p=[825.448,-9.57,-282.17];p.ensure(m.p)
  m.p[1]=p.support(m.p)!.y+.014
  m.v=[2.576,0,.515];m.yaw=look(m.p,g.nodes[17])
  m.seen={id:g.roster[1],tick:w.state.tick,at:g.nodes[21]}
  slot.node=16;slot.path=[17]
  bench(w,s,id,true);p.step(()=>{})
  const attempt=()=>{
    anticipateBound(w,b,slot,i,emit)
    return w.events.flush().find(f=>f.type==='resident.jumped')
  }
  const obstacle=(offset:Vec,half:Vec)=>{
    const c=p.world.createCollider(R.ColliderDesc.cuboid(...half).setTranslation(...vadd(m.p,offset)))
    p.step(()=>{})
    return ()=>p.world.removeCollider(c,false)
  }
  const enemy=g.roster[1],kit=w.society.kits.get(enemy)!,low=roundId(kit.id,0)
  function incoming(moving=false){
    if(!moving){m.v=zero();slot.path=[]}
    m.yaw=-Math.PI*.5
    p.loadRounds(kit,1)
    p.warp(low,vadd(m.p,[2.4,.34,0]),undefined,vadd(m.v,[-10,0,0]))
    const tick=w.state.tick-15
    const f=w.events.emit({type:'scrimmage.launched',subject:enemy,target:low,tick,origin:'system'})
    b.shots[low]={at:tick,by:enemy,cause:f.id,index:1}
    return b.shots[low]
  }
  return {w,p,b,slot,id,m,kit,low,attempt,obstacle,incoming}
}

test('bounds / run uphill on foot, dodge a low shot only with clearance over the entire arc',t=>{
  const {w,id,m,attempt,obstacle,incoming}=approach()
  t.after(()=>w.dispose())
  assert(!attempt(),'ordinary uphill stride caused a jump')
  const wall=obstacle([.63,.86,0],[.003,.83,.64])
  incoming(true);assert(!attempt())
  wall()
  // The runner can stand with 14 cm of headroom (1.90 m on the legacy
  // walk probe). A straight cast still misses the peak of the real arc.
  const height=stature(w,id)??1.76
  const beam=obstacle([.465,height+.17,0],[.026,.03,.6])
  assert.equal(w.physics.standBlocker(m.p,[id],0,0,height),null)
  assert(!attempt())
  beam()
  assert.equal(attempt()?.data?.reason,'low-round')
})

test('bounds / only visible, approaching enemy shots trigger the dodge, once per recovery window',t=>{
  const {w,p,b,slot,id,m,low,attempt,obstacle,incoming}=approach()
  t.after(()=>w.dispose())
  const wall=obstacle([1.04,.86,0],[.003,.83,.64])
  const shot=incoming(),foe=shot.by
  assert(!attempt())
  wall()
  shot.by=b.slots[1].id;assert(!attempt())
  shot.by=foe
  m.yaw=Math.PI*.5;assert(!attempt())
  m.yaw=-Math.PI*.5
  p.warp(low,vadd(m.p,[2.4,.34,0]),undefined,[10,0,0]);assert(!attempt())
  p.warp(low,vadd(m.p,[2.4,1,0]),undefined,[-10,0,0]);assert(!attempt())
  // Relative velocity alone makes the runner appear to approach a
  // spent round. A ball at rest cannot be an incoming threat.
  m.v=[3.6,0,0]
  p.warp(low,vadd(m.p,[.78,.14,0]))
  assert(!attempt())
  incoming()
  slot.reload=w.state.tick;assert(!attempt());delete slot.reload
  m.crouch=.6;assert(!attempt());m.crouch=0
  const now=w.state.tick,jump=attempt()
  assert.equal(jump?.subject,id)
  assert.equal(jump?.target,low)
  assert.equal(jump?.cause,b.shots[low].cause)
  assert.equal(jump?.data?.reason,'low-round')
  w.state.tick=now+Math.floor((rest-1)/7)*7
  incoming();assert(!attempt())
  w.state.tick+=7
  incoming();assert(attempt())
})

test('bounds / a low round passes under lifted feet while a chest shot can still hit',()=>{
  for(const dodge of [false,true]){
    const {w,p,id,m,kit,low,attempt,incoming}=approach()
    try{
      incoming()
      if(dodge)assert(attempt())
      const high=roundId(kit.id,1)
      p.loadRounds(kit,2)
      p.warp(high,vadd(m.p,[2.4,.98,0]),undefined,[-10,0,0])
      const hits=new Set<string>()
      for(let t=0;t<apex;t++){
        w.state.tick++;project(w,id,m)
        p.step((a,b)=>{if(a===id||b===id)hits.add(a===id?b:a)})
      }
      assert.equal(hits.has(low),!dodge)
      assert(hits.has(high))
      if(dodge)assert(p.p(low)[0]<m.p[0]-.18)
    }finally{w.dispose()}
  }
})

test('bounds / the same low shot and beam leave headroom for a short runner only',()=>{
  for(const cm of [145,205]){
    const {w,p,m,id,attempt,obstacle,incoming}=approach()
    try{
      Object.assign(m,{appearance:{height:cm}})
      m.crouch=0;project(w,id,m)
      // Both runners can stand under this beam. Only the taller one
      // would strike it during the unmodified 19.62 cm flight.
      obstacle([.465,2.23,0],[.026,.03,.6])
      assert.equal(p.standBlocker(m.p,[id],0,0,cm/100),null)
      incoming(true)
      assert.equal(!!attempt(),cm===145)
      if(cm===145){
        const y=m.p[1]
        w.state.tick+=apex
        project(w,id,m);p.step(()=>{})
        const c=p.object(id).collider(0)
        assert(Math.abs(c.translation().y+c.halfHeight()+c.radius()-y-1.45-.1962)<.0001)
        assert(Math.abs(c.translation().y-c.halfHeight()-c.radius()-y-.014-.1962)<.0001)
      }
    }finally{w.dispose()}
  }
})
