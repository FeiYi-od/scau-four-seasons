// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {delta,dist,look,norm,plane,vadd} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {releaseAt} from '../src/systems/returnBallPath'
import {passEndTicks,passTicks} from '../src/systems/community/habits'

await ready()
const campus=compile(loadSources('campus'),'campus')
const host=campus.entities.find(e=>e.resident?.courtMentor)!
const {practice,ring}=host.resident!.courtMentor!,ball=host.resident!.returnItem!
const helper=(w:World)=>w.state.social!.people[host.id]
const hand=(w:World)=>w.carryPoint(w.defs.get(ball)!)
const checkpoint=(w:World)=>w.load(JSON.parse(JSON.stringify(w.save())))
function setup(t:TestContext,delay=7){
  const w=new World(campus)
  t.after(()=>w.dispose())
  w.run({type:'travel',id:'arena.point.court'});w.advance(delay)
  w.run({type:'action',id:practice});w.advance(51)
  w.run({type:'look',yaw:look(w.actor.p,w.position(ring)),pitch:.19});w.advance(31)
  assert.equal(w.actor.held,ball)
  assert.equal(w.state.social!.coaching?.why,'practice')
  return w
}
function shoot(w:World,charge=w.shot(.6,true)!.sweet){
  const release=w.run({type:'throw',charge,assist:true}).find(f=>f.type==='grip.thrown')
  assert.equal(release?.subject,ball)
  assert.equal(helper(w).approach?.cause,release!.id)
  return release!
}
function until(w:World,done:()=>boolean,n=8*HZ){
  while(!done()&&n-->0)w.step()
  assert(done(),JSON.stringify({tick:w.state.tick,at:w.position(ball),helper:helper(w)}))
}

test('return / a made shot keeps its reaction and the original ball across bend, hold and live pass saves',t=>{
  const w=setup(t),release=shoot(w)
  until(w,()=>!!w.state.social!.coaching?.assessment.last)
  const result=w.state.social!.coaching!.assessment.last!
  assert(result.made)
  // A six-second request from a previous save has the same release time.
  const saved=w.save()
  saved.state.social!.people[host.id].approach!.until=release.tick+6*HZ
  w.load(JSON.parse(JSON.stringify(saved)))
  until(w,()=>helper(w).reason==='loose-ball')
  assert(w.state.tick-result.tick>=1.6*HZ)
  until(w,()=>!!helper(w).handling)
  assert(!w.physics.looseBounds(ball).held)
  checkpoint(w)
  let p=w.position(ball)
  for(let n=0;n<HZ&&!helper(w).handling?.held;n++){
    p=w.position(ball);w.step()
  }
  const held=helper(w).handling!
  assert(held.held)
  assert(w.physics.looseBounds(ball).held)
  assert(dist(w.position(ball),p)<.066)
  assert.equal(w.events.trace(held.cause).path.at(-1)?.cause,release.id)
  assert(!w.actor.held)
  checkpoint(w)
  until(w,()=>!!helper(w).handling?.sent)
  const outgoing=w.events.since(0,{type:'resident.returned'}).events
  assert.equal(outgoing.length,1)
  assert.equal(outgoing[0].cause,held.cause)
  assert.equal(outgoing[0].target,ball)
  assert(!w.physics.looseBounds(ball).held)
  assert(norm(w.physics.velocity(ball))>3)
  assert(plane(w.position(ball),w.actor.p)>2)
  w.advance(passTicks+1-(w.state.tick-held.at))
  assert(helper(w).handling?.sent)
  checkpoint(w)
  for(let n=0;n<passEndTicks-passTicks&&!w.actor.held;n++){
    p=w.position(ball);w.step()
  }
  assert.equal(w.actor.held,ball)
  assert(dist(p,hand(w))<.04)
  assert(!helper(w).handling)
  assert(w.state.tick-release.tick<8*HZ)
  assert.equal(w.events.since(0,{type:'grip.taken'}).events.length,1)
  assert(!w.events.since(0,{type:'item.served'}).events.length)
  checkpoint(w)
  assert.equal(w.actor.held,ball)
})

test('return / short attempts in a row come back to the waiting player after moving on the line',t=>{
  const w=setup(t)
  for(const [charge,side] of [[.18,1],[.32,-1]]){
    w.run({type:'move',forward:0,right:side*.4});w.advance(31)
    w.run({type:'move',forward:0,right:0});w.advance(29)
    w.run({type:'look',yaw:look(w.actor.p,w.position(ring)),pitch:.19});w.advance(25)
    w.run({type:'charge',value:charge});w.advance(19)
    const release=shoot(w,charge)
    until(w,()=>w.actor.held===ball)
    const facts=w.events.since(release.id).events
    assert.equal(facts.filter(f=>f.type==='resident.received').length,1)
    assert.equal(facts.filter(f=>f.type==='resident.returned').length,1)
    assert(!facts.some(f=>f.type==='item.served'))
    assert.equal(w.state.social!.coaching?.assessment.last?.verdict,'short')
  }
})

test('return / a player who turns away mid-flight keeps empty hands, and can still take the pass manually',t=>{
  const w=setup(t)
  shoot(w)
  until(w,()=>!!helper(w).handling?.sent)
  const pass=w.save()
  w.run({type:'look',yaw:w.actor.yaw+Math.PI,pitch:.02})
  w.advance(HZ)
  assert(!w.actor.held)
  assert(!helper(w).handling)
  assert(!w.physics.looseBounds(ball).held)
  w.load(pass)
  until(w,()=>plane(w.position(ball),w.actor.p)<1.66,HZ)
  assert(!w.actor.held)
  const events=w.run({type:'use'})
  assert.equal(w.actor.held,ball)
  assert.equal(events.filter(f=>f.type==='grip.taken').length,1)
  assert(!helper(w).handling)
})

test('return / a pursuing player can take a loose rebound before the hands close',t=>{
  const w=setup(t),shot=shoot(w,.18)
  w.advance(194)
  w.run({type:'move',forward:1,right:0})
  until(w,()=>plane(w.actor.p,w.position(ball))<1.9,3*HZ)
  w.run({type:'move',forward:0,right:0})
  w.run({type:'grab',id:ball})
  assert.equal(w.actor.held,ball)
  w.advance(HZ)
  assert(!helper(w).approach&&!helper(w).handling)
  assert(!w.events.since(shot.id,{type:'resident.received'}).events.length)
})

test('return / another ball crossing the chest pass blocks the release',t=>{
  const w=setup(t),shot=shoot(w)
  until(w,()=>!!helper(w).handling?.held)
  const sent=helper(w).handling!.at+Math.ceil(releaseAt*passTicks)
  w.advance(sent-w.state.tick-3)
  const held=w.position(ball),crossing=vadd(held,delta(hand(w),held),.5)
  crossing[1]+=.23
  w.physics.warp('sport.second',crossing)
  w.advance(6)
  const events=w.events.since(shot.id).events
  assert(!events.some(f=>f.type==='resident.returned'))
  assert(events.some(f=>f.type==='resident.released'&&f.data?.reason==='blocked'))
  assert(!w.physics.looseBounds(ball).held)
  assert(!w.actor.held)
  assert(plane(w.position(ball),helper(w).p)<.8)
})

test('return / an escaping rebound stays free during the crouch',t=>{
  const w=setup(t),shot=shoot(w)
  until(w,()=>!!helper(w).handling)
  assert(!helper(w).handling!.held)
  w.physics.object(ball).setLinvel({x:0,y:1,z:-4},true)
  w.advance(HZ)
  assert(!w.actor.held&&!helper(w).handling)
  assert(!w.physics.looseBounds(ball).held)
  assert(!w.events.since(shot.id,{type:'resident.received'}).events.length)
})

test('return / picking a ball up off the court does not consent to automatic catches',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  w.run({type:'travel',id:'arena.point.court'});w.advance(10)
  const at=w.position(ball)
  w.run({type:'visit',p:[at[0]+1,.1,at[2]],yaw:Math.PI/2,pitch:-.45});w.advance(20)
  w.run({type:'grab',id:ball})
  assert.equal(w.actor.held,ball)
  assert.equal(w.state.social!.coaching?.why,'pickup')
  const west=w.defs.get('arena.point.west')!.p
  w.run({type:'visit',p:west,yaw:look(west,w.position(ring)),pitch:.19});w.advance(35)
  const shot=shoot(w)
  until(w,()=>!!helper(w).handling?.sent)
  w.advance(HZ)
  assert.equal(w.actor.held,null)
  assert(!w.events.since(shot.id,{type:'grip.taken'}).events.length)
})

test('return / rejoining from the other end of a patrol avoids running through the bounce',t=>{
  const w=setup(t,1270)
  const shot=shoot(w)
  until(w,()=>w.actor.held===ball,11*HZ)
  const facts=w.events.since(shot.id).events
  assert.equal(facts.filter(f=>f.type==='resident.received').length,1)
  assert.equal(facts.filter(f=>f.type==='resident.returned').length,1)
  assert(!facts.some(f=>f.type==='item.served'))
})
