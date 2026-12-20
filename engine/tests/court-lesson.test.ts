// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {dist,look,plane,vadd} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd,type Save} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {cue} from '../src/systems/courtMentor/cue'
import type {Lesson} from '../src/systems/courtMentor/lesson'

await ready()
const campus=compile(loadSources('campus'),'campus')
const host=campus.entities.find(e=>e.resident?.courtMentor)!
const {practice,ring,range}=host.resident!.courtMentor!,ball=host.resident!.returnItem!
const lesson=(w:World)=>w.state.social!.coaching!
const coach=(w:World)=>w.state.social!.people[host.id]
const kind=(w:World)=>cue(w,host.id).kind
const events=(w:World,type:string)=>w.events.since(0,{type}).events
const json=<T>(v:T):T=>JSON.parse(JSON.stringify(v))

function act(w:World,cmd:Cmd){
  const batch=w.run(cmd)
  const rejected=batch.find(f=>f.type==='command.rejected')
  assert(!rejected,JSON.stringify(rejected))
  return batch
}
function court(t:TestContext,start=true){
  const w=new World(campus)
  t.after(()=>w.dispose())
  act(w,{type:'travel',id:'arena.point.court'});w.advance(7)
  if(start){
    act(w,{type:'action',id:practice});w.advance(22)
    assert.equal(lesson(w).host,host.id)
    assert.equal(lesson(w).why,'practice')
    assert.equal(w.actor.held,ball)
  }
  return w
}
function until(w:World,done:()=>boolean,limit=4*HZ){
  for(let i=0;!done()&&i<limit;i++)w.step()
  assert(done(),JSON.stringify({tick:w.state.tick,coach:coach(w),lesson:lesson(w)}))
}
function shoot(w:World,charge=w.shot(.5,true)!.sweet){
  const batch=act(w,{type:'throw',charge,assist:true})
  const shot=batch.find(f=>f.type==='grip.thrown')!
  assert.equal(shot.subject,ball)
  assert.equal(shot.target,ring)
  assert.equal(lesson(w).assessment.flight?.throwId,shot.id)
  assert.equal(batch.find(f=>f.type==='mentor.watching')?.cause,shot.id)
  assert.equal(kind(w),'watch')
  return shot.id
}
function rejectEdits(w:World,...edits:((l:Lesson,d:Save)=>void)[]){
  const original=w.save()
  for(const edit of edits){
    const copy=json(original)
    edit(copy.state.social!.coaching!,copy)
    assert.throws(()=>w.load(copy),/invalid-community/,String(edit))
    assert.deepEqual(w.save(),original)
  }
}

test('lesson / approaching the resident and using the normal interaction gives one silent, optional demonstration',t=>{
  const w=court(t,false),p=vadd(host.p,[1.85,0,0])
  act(w,{type:'visit',p,yaw:look(p,host.p),pitch:.06});w.advance(18)
  assert(!lesson(w))
  act(w,{type:'use'})
  assert.equal(lesson(w).why,'asked')
  assert.equal(kind(w),'greet')
  assert.equal(host.resident!.voice,null)
  assert.equal(w.society.coaching?.speaker,host.name)
  assert(!w.society.dialogue&&!w.state.challenge&&!w.actor.held)
  until(w,()=>kind(w)==='demo')
  const report=w.society.inspect()
  assert('coaching' in report&&report.coaching)
  assert.equal(report.coaching.cue.kind,'demo')
  report.coaching.hits=90
  assert.equal(lesson(w).hits,0)
  until(w,()=>kind(w)==='watch')
  assert.equal(events(w,'mentor.demonstrated').length,1)
  assert.equal(w.actor.held,null)
  act(w,{type:'cancel'})
  assert(!lesson(w)&&!w.society.coaching)
  assert.equal(events(w,'mentor.ended').at(-1)?.data?.reason,'cancelled')
})

test('lesson / a live shot interrupts the example and a second real score earns exactly one pair',t=>{
  const w=court(t)
  until(w,()=>kind(w)==='demo')
  w.advance(8)
  const first=shoot(w)
  assert.equal(lesson(w).interrupted,w.state.tick)
  until(w,()=>kind(w)==='made')
  assert.equal(lesson(w).assessment.last?.throwId,first)
  assert.equal(events(w,'mentor.feedback')[0].cause,first)
  assert.equal(events(w,'mentor.pair').length,0)
  until(w,()=>w.actor.held===ball,8*HZ)
  assert.equal(events(w,'resident.returned').length,1)
  const second=shoot(w)
  until(w,()=>kind(w)==='made')
  const l=lesson(w)
  assert.deepEqual([l.attempts,l.hits,l.streak],[2,2,2])
  assert.equal(l.assessment.last?.trend,'streak')
  assert.equal(w.state.points[ring],2)
  assert.equal(events(w,'mentor.began').length,1)
  assert.equal(events(w,'mentor.demonstrated').length,1)
  assert.deepEqual(events(w,'ring.scored').map(e=>e.cause),[first,second])
  assert.deepEqual(events(w,'mentor.feedback').map(e=>e.cause),[first,second])
  assert.deepEqual(events(w,'mentor.pair').map(e=>e.cause),[l.feedback])
  w.load(json(w.save()))
  w.advance(10)
  assert.equal(lesson(w).streak,2)
  assert.equal(events(w,'mentor.pair').length,0)
  assert.equal(events(w,'mentor.feedback').length,0)
})

test('lesson / shooting immediately on either side skips the example and gives shooter-relative advice',t=>{
  for(const [angle,verdict,tip] of [[.43,'left',/往右/],[-.42,'right',/往左/]] as const){
    const w=court(t)
    act(w,{type:'look',yaw:look(w.actor.p,w.position(ring))+angle,pitch:.19});w.advance(32)
    const cause=shoot(w)
    until(w,()=>kind(w)==='retry')
    const last=lesson(w).assessment.last!
    assert.equal(last.verdict,verdict)
    assert(last.side*Math.sign(angle)<-.25)
    assert.match(w.society.coaching!.label,tip)
    assert.equal(events(w,'mentor.feedback')[0].cause,cause)
    assert(!events(w,'mentor.demonstrated').length)
    assert(!events(w,'ring.scored').length)
  }
})

test('lesson / live and completed saves reject foreign poses, causes and altered feedback before mutation',t=>{
  const w=court(t),shot=shoot(w)
  w.advance(53)
  rejectEdits(w,
    l=>{l.host='town.qiao'},l=>{l.start++},l=>{l.cause=shot},
    l=>{l.assessment.flight!.previous[0]+=.08},l=>{l.assessment.flight!.incoming[2]+=.08},
    l=>{l.assessment.flight!.velocity[1]+=.1},l=>{l.assessment.flight!.releaseTick++},
    (_,d)=>{d.state.actor.held=ball},(_,d)=>{d.objects[ball].p[0]+=.3},
    (_,d)=>{const f=d.transient!.parents!.find(f=>f.id===shot)!;f.target='arena.hoop.east'},
    (_,d)=>{const f=d.transient!.parents!.find(f=>f.id===shot)!;f.data!.at=host.p})
  w.load(json(w.save()))
  until(w,()=>!!lesson(w).feedback)
  assert.equal(events(w,'ring.scored').length,1)
  assert.equal(events(w,'mentor.feedback').length,1)
  assert.equal(lesson(w).assessment.last!.throwId,shot)
  rejectEdits(w,
    l=>{l.feedback=l.cause},l=>{l.hits++},l=>{l.assessment.last!.tip='改写'},
    l=>{l.assessment.last!.trend='steady'},l=>{l.assessment.last!.contact='rim'},
    l=>{l.assessment.last!.side+=.03},l=>{l.assessment.last!.depth+=.03},
    l=>{delete l.assessment.last})
  w.load(json(w.save()))
  assert.equal(w.events.trace(lesson(w).feedback!).path.at(-1)?.cause,shot)
  w.advance(50)
  assert.equal(w.state.points[ring],1)
  assert(!events(w,'mentor.feedback').length)
})

test('lesson / a bank save keeps the pre-impact velocity distinct from the reflected live ball',t=>{
  const w=court(t)
  act(w,{type:'look',yaw:look(w.actor.p,w.position(ring)),pitch:.19});w.advance(32)
  const shot=shoot(w,.74)
  until(w,()=>lesson(w).assessment.flight?.contact==='board')
  const flight=lesson(w).assessment.flight!
  assert(flight.sample)
  assert(dist(flight.incoming,w.physics.velocity(ball))>.5)
  w.load(json(w.save()))
  until(w,()=>!!lesson(w).feedback)
  const result=lesson(w).assessment.last!
  assert.equal(result.throwId,shot)
  assert.equal(result.contact,'board')
  assert.equal(result.made,!!events(w,'ring.scored').length)
})

test('lesson / walking out during the demonstration keeps the held ball, heading and active movement',t=>{
  const w=court(t)
  until(w,()=>kind(w)==='demo')
  const yaw=-Math.PI/2
  act(w,{type:'look',yaw,pitch:.03})
  act(w,{type:'move',forward:1,right:0})
  until(w,()=>!lesson(w))
  assert(plane(w.actor.p,host.p)>range)
  assert.equal(w.actor.held,ball)
  assert.equal(w.actor.yaw,yaw)
  assert.equal(w.actor.motion.forward,1)
  assert.equal(events(w,'mentor.ended').at(-1)?.data?.reason,'left')
  assert(!w.society.coaching)
  const previous=w.actor.p
  w.advance(20)
  assert(plane(w.actor.p,previous)>.35)
})

test('lesson / cancelling a live attempt silences advice while the physical shot still scores',t=>{
  const w=court(t),shot=shoot(w)
  w.advance(38)
  act(w,{type:'cancel'})
  assert(!lesson(w)&&!w.state.challenge&&!w.society.coaching)
  assert.equal(events(w,'mentor.ended').at(-1)?.data?.reason,'cancelled')
  assert(!coach(w).approach&&!coach(w).handling)
  w.advance(7*HZ)
  assert(!events(w,'resident.received').length)
  assert.deepEqual(events(w,'ring.scored').map(f=>f.cause),[shot])
  assert(!events(w,'mentor.feedback').length)
  assert(!w.actor.held)
})

test('lesson / the lesson entry starts on court, and cancelling during a hold still lets the resident release it',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'lesson');w.advance(42)
  assert.equal(w.state.challenge?.id,practice)
  assert.equal(lesson(w).host,host.id)
  assert.equal(w.actor.held,ball)
  shoot(w)
  until(w,()=>!!coach(w).handling?.held,7*HZ)
  const held=coach(w).handling!.cause
  act(w,{type:'cancel'})
  assert(!lesson(w))
  assert(coach(w).handling?.held)
  until(w,()=>!!coach(w).handling?.sent,2*HZ)
  assert.equal(events(w,'resident.returned')[0].cause,held)
  w.advance(HZ)
  assert(!w.actor.held&&!coach(w).handling&&!w.physics.looseBounds(ball).held)
})

test('lesson / explicitly asking a passive observer starts a new invited lesson without dropping the ball',t=>{
  const w=court(t,false),at=w.position(ball)
  act(w,{type:'visit',p:[at[0]+1,.1,at[2]],yaw:Math.PI/2,pitch:-.45});w.advance(20)
  act(w,{type:'grab',id:ball})
  assert.equal(lesson(w).why,'pickup')
  const old=lesson(w).cause
  act(w,{type:'look',yaw:look(w.actor.p,host.p),pitch:.06})
  act(w,{type:'move',forward:1,right:0})
  until(w,()=>plane(w.actor.p,host.p)<2.42)
  act(w,{type:'move',forward:0,right:0});w.advance(21)
  act(w,{type:'talk',id:host.id})
  assert.equal(lesson(w).why,'asked')
  assert.notEqual(lesson(w).cause,old)
  assert.equal(w.actor.held,ball)
  w.load(json(w.save()))
  assert.equal(lesson(w).why,'asked')
  until(w,()=>kind(w)==='demo')
})
