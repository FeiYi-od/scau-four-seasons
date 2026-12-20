// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {dist,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {handoffTicks,offerTicks,recoverTicks,settleTicks} from '../src/systems/community/handoff'
import type {Handoff} from '../src/systems/community/state'

await ready()
const campus=compile(loadSources('campus'),'campus')
const game=campus.actions.find(e=>e.id==='town.round')!,host=game.scrimmage!.host,item=game.item!
const intro=(w:World)=>w.state.social!.intro
const hand=(w:World)=>intro(w)?.handoff
const member=(w:World)=>w.state.social!.people[host]
const journal=(w:World,type:string)=>w.events.since(0,{type}).events
function command(w:World,c:Cmd){
  const log=w.run(c)
  const error=log.find(row=>row.type==='command.rejected')
  assert(!error,JSON.stringify(error))
}
function wait(w:World,ok:()=>boolean,limit=5*HZ){
  for(let i=0;i<limit&&!ok();i++)w.step()
  assert(ok(),JSON.stringify({a:w.actor.p,yaw:w.actor.yaw,pitch:w.actor.pitch,hips:w.actor.facing,v:w.actor.v,b:member(w).p,t:w.state.tick,hand:hand(w)}))
}
function reload(w:World){
  const s=JSON.parse(JSON.stringify(w.save()))
  w.load(s)
  assert.deepEqual(JSON.parse(JSON.stringify(w.state)),s.state)
  assert(!w.events.since(0).events.length)
}
function visit(t:TestContext){
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'dorm')
  w.advance(30)
  assert.equal(w.society.dialogue?.id,host)
  return w
}
function accept(w:World){
  command(w,{type:'use'});command(w,{type:'use'})
  assert(intro(w))
}
function face(w:World){
  command(w,{type:'look',yaw:look(w.actor.p,member(w).p),pitch:.08})
}
test('handoff / one unbroken object, one owner change, ordered causes and a stationary, unlocked player',t=>{
  const w=visit(t)
  const start=[...w.actor.p] as Vec,yaw=w.actor.yaw,original=[...w.physics.p(item)] as Vec
  command(w,{type:'use'})
  assert(!w.actor.held&&!w.state.social!.loan&&dist(w.physics.p(item),original)<.02)
  command(w,{type:'use'})
  assert.equal(w.society.objective()?.phase,'receive')
  assert.equal(w.equipment().find(e=>e.id===item)?.owner,host)
  const object=w.physics.object(item)
  let p=w.physics.p(item),jump=0
  for(let i=0;i<6*HZ&&hand(w)?.taken===undefined;i++){
    w.step()
    const next=w.physics.p(item)
    jump=Math.max(jump,dist(p,next))
    p=next
    assert.equal(w.physics.object(item),object)
    assert.equal(w.actor.held===item,hand(w)?.taken!==undefined)
    assert(!w.state.challenge)
    const arrivals=w.state.social!.transit
    assert.equal(arrivals?.mode,'in')
    assert.deepEqual(game.scrimmage!.roster.filter(id=>arrivals?.members[id].active),[game.scrimmage!.roster[0]])
    assert(plane(w.actor.p,start)<.005&&w.actor.yaw===yaw)
  }
  assert(jump<.046,'unexpected displacement '+jump)
  const h=hand(w)!
  assert.equal(h.taken!-h.at!,handoffTicks)
  assert.equal(w.actor.held,item)
  assert.equal(journal(w,'grip.taken').filter(f=>f.target===item).length,1)
  assert.equal(journal(w,'item.served').length,1)
  assert.equal(w.equipment().find(e=>e.id===item)?.owner,'player')
  const log=w.events.trace(h.receipt!).path.map(f=>f.type)
  assert.deepEqual(log.slice(-3),['scrimmage.accepted','resident.offered','resident.handed'])
  w.advance(settleTicks)
  assert(!hand(w)&&w.society.objective()?.phase==='follow')
  assert.deepEqual(replay(campus,w.recording).snapshot,w.save())
})
test('handoff / a turn or a step away interrupts a reach, even over the receiver’s palm',t=>{
  const w=visit(t);accept(w)
  for(const turn of [true,false]){
    wait(w,()=>hand(w)?.at!==undefined)
    w.advance(offerTicks+4)
    const p=[...w.physics.p(item)] as Vec
    if(turn)command(w,{type:'look',yaw:w.actor.yaw+2.3,pitch:0})
    else command(w,{type:'move',forward:-1,right:0})
    wait(w,()=>hand(w)?.back!==undefined,12)
    assert(dist(p,w.physics.p(item))<.055)
    assert(!w.actor.held&&!hand(w)?.taken)
    reload(w)
    if(!turn)command(w,{type:'move',forward:0,right:0})
    w.advance(recoverTicks+1)
    assert(!hand(w)?.at&&!hand(w)?.source&&!w.actor.held)
    face(w)
    if(!turn){
      command(w,{type:'move',forward:.36,right:0});w.advance(18)
      command(w,{type:'move',forward:0,right:0})
    }
  }
  wait(w,()=>!!w.actor.held)
  assert.equal(journal(w,'resident.handed').length,1)
})
test('handoff / refusal, withdrawal, re-acceptance and a reload at each side of the grip',t=>{
  const w=visit(t),start=[...w.physics.p(item)] as Vec
  command(w,{type:'cancel'})
  assert(dist(start,w.physics.p(item))<.02&&!w.state.social!.loan)
  command(w,{type:'action',id:game.id});accept(w)
  w.advance(43);reload(w)
  wait(w,()=>hand(w)?.at!==undefined);w.advance(26);reload(w)
  command(w,{type:'cancel'})
  const h=w.state.social!.loan!
  assert(!intro(w)&&!w.actor.held&&h.host===host&&h.item===item)
  reload(w)
  w.advance(recoverTicks+12)
  assert(dist(w.physics.p(item),member(w).p)<1.44)
  reload(w)
  face(w)
  command(w,{type:'action',id:game.id});accept(w)
  assert(!w.state.social!.loan)
  wait(w,()=>hand(w)?.at!==undefined)
  w.advance(handoffTicks-1);reload(w)
  assert(!w.actor.held)
  w.step()
  assert.equal(w.actor.held,item)
  assert.equal(journal(w,'resident.handed').length,1)
  reload(w);w.advance(settleTicks+4)
  assert(!journal(w,'resident.handed').length&&!journal(w,'item.served').length)
  assert(!hand(w)&&w.actor.held===item)
})
test('handoff / broken clocks, impossible grips, duplicate owners and detached receipts fail before mutation',t=>{
  const w=visit(t);accept(w)
  wait(w,()=>hand(w)?.at!==undefined);w.advance(21)
  const probes=(bad:((h:Handoff)=>void)[])=>{
    const initial=w.save(),at=w.physics.p(item)
    for(const change of bad){
      const next=structuredClone(initial)
      change(next.state.social!.intro!.handoff!)
      assert.throws(()=>w.load(next),/invalid-community/)
      assert.deepEqual(w.physics.p(item),at)
      assert.deepEqual(w.save(),initial)
    }
  }
  probes([h=>h.host='player',h=>h.item='sport.ball',h=>h.cause++,h=>h.at=w.state.tick+1,
    h=>h.back=w.state.tick,h=>h.receipt=h.cause,h=>h.taken=w.state.tick])
  const next=w.save()
  next.state.social!.loan=structuredClone(hand(w))
  assert.throws(()=>w.load(next),/invalid-community/)
  wait(w,()=>!!w.actor.held)
  probes([h=>h.receipt=h.cause,h=>h.taken!--,h=>h.source!.q=[0,0,0,0],h=>h.source!.p[0]+=9,h=>delete h.source])
})
test('handoff / a player who already brought the toy keeps it and goes straight to the walk',t=>{
  const w=visit(t)
  command(w,{type:'equip',id:item})
  assert.equal(w.society.dialogue?.page,'invite')
  accept(w)
  assert(!hand(w))
  assert.equal(w.society.objective()?.phase,'follow')
  assert.equal(w.actor.held,item)
  assert.equal(journal(w,'resident.offered').length,0)
  assert.equal(journal(w,'item.served').length,1)
})

test('handoff / a close approach lets the donor step back and finish after restoring both sides of contact',t=>{
  const w=visit(t),gap=()=>plane(w.actor.p,member(w).p)
  // Follow the moving host with ordinary movement. No visited coordinates,
  // pose writes or redirects after accepting the invitation.
  for(let i=0;i<86&&gap()>.52;i++){
    command(w,{type:'look',yaw:look(w.actor.p,member(w).p),pitch:.065})
    command(w,{type:'move',forward:Math.min(.52,Math.max(.3,2*(gap()-.52))),right:0})
    w.advance(5)
  }
  command(w,{type:'move',forward:0,right:0})
  w.advance(77);face(w);w.advance(30)
  assert(gap()<.575,'expected shoulder contact, got '+gap())
  const start=gap(),initial=[...w.actor.p] as Vec
  accept(w)
  reload(w)
  wait(w,()=>gap()>start+.1,40)
  assert(!w.actor.held&&w.equipment().find(e=>e.id===item)?.owner===host)
  reload(w)
  wait(w,()=>hand(w)?.at!==undefined)
  w.advance(handoffTicks-1)
  assert(!w.actor.held)
  reload(w)
  w.step()
  assert.equal(w.actor.held,item)
  assert.equal(journal(w,'resident.handed').length,1)
  reload(w);w.advance(settleTicks+2)
  assert(!hand(w)&&w.society.objective()?.phase==='follow')
  assert(plane(initial,w.actor.p)<.015,"the donor must not carry the player away")
  assert(!journal(w,'resident.handed').length)
})
