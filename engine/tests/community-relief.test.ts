// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {capacity,roundId} from '../src/content/loads'
import type {Pack} from '../src/content/schema'
import {dist,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd,type Save} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import type {Social} from '../src/systems/community/state'
import {releaseAt} from '../src/systems/handheld'

await ready()
const game='town.round',story='story.spare',host='town.lin'
// Only shorten the match clock. Both sides have to enter, get their
// own gear, actually play and finish, including a complete first game.
function venue(ending='chair'){
  const src=loadSources('campus')
  const pack=(key:string)=>src.find(v=>v.file==='content/packs/campus.'+key+'.json')!.data as Pack
  const topic=pack('story').actions!.find(a=>a.id===story)!.story!.topic!
  if(ending)topic.relief=ending
  else delete topic.relief
  pack('people').actions!.find(a=>a.id===game)!.scrimmage!.seconds=15
  return compile(src,'campus')
}
const campus=venue()
const now=(w:World)=>w.state.social!
const live=(w:World)=>now(w).match!
const current=(w:World)=>w.society.games.get(game)!
const save=(w:World):Save=>JSON.parse(JSON.stringify(w.save()))
function play(w:World,c:Cmd){
  const facts=w.run(c)
  const error=facts.find(f=>f.type==='command.rejected')
  assert(!error,JSON.stringify(error))
  return facts
}
const use=(w:World)=>play(w,{type:'use'})
const choose=(w:World,choice:string)=>play(w,{type:'talk',choice,id:host})
function until(w:World,done:()=>boolean,limit=HZ*23){
  for(let i=0;i<limit&&!done();i++)w.step()
  assert(done(),'stalled at '+w.state.tick+' '+JSON.stringify(w.society.objective()))
}
function signup(w:World,ending:string){
  enterWorld(w,'dorm')
  w.advance(30)
  if(ending){
    choose(w,'chat');choose(w,'who');choose(w,'short');choose(w,ending==='chair'?'kind':'rookie')
    const j=now(w).journal!.chapters[story]
    assert.equal(j.page,ending)
    assert(j.receipt)
  }
  use(w);use(w)
  assert(!now(w).intro?.relief)
}
function assemble(w:World){
  until(w,()=>!now(w).intro?.handoff)
  for(let i=0;i<132;i++){
    const q=w.society.objective()!
    if(q.phase==='signal')break
    play(w,{type:'look',yaw:look(w.actor.p,q.target),pitch:.12})
    play(w,{type:'move',forward:q.phase==='cover'?.48:.73,right:0})
    w.advance(5)
  }
  play(w,{type:'move',forward:0,right:0})
  w.advance(22)
  assert(use(w).some(f=>f.type==='scrimmage.signalled'))
  const g=current(w).scrimmage
  play(w,{type:'look',yaw:look(w.actor.p,g.nodes[g.spawns[3]])+.014,pitch:.215})
  until(w,()=>!!now(w).intro?.assemblyCause)
}
function finishFirst(w:World){
  assemble(w)
  until(w,()=>!!live(w))
  assert.deepEqual(live(w).slots.map(v=>v.id),['player',...current(w).scrimmage.roster])
  until(w,()=>!!now(w).result)
  assert(!now(w).result?.relief)
  assert.equal(w.society.dialogue?.page,'again')
}
function reject(w:World,...mutations:((s:Social,d:Save)=>void)[]){
  const before=w.society.inspect(),epoch=w.events.epoch
  for(const change of mutations){
    const d=save(w)
    change(d.state.social!,d)
    assert.throws(()=>w.load(d),/invalid-community/,change.toString())
  }
  assert.equal(w.events.epoch,epoch)
  assert.deepEqual(w.society.inspect(),before)
}

test('relief / only the declared ending enables a change on a completed round',t=>{
  for(const value of ['bag','missing'])assert.throws(()=>venue(value),
    (e:any)=>e.issues?.some((v:any)=>v.code==='story-relief'))
  for(const [def,ending] of [[campus,'new'],[campus,''],[venue(''),'chair']] as const){
    const w=new World(def)
    t.after(()=>w.dispose())
    signup(w,ending);finishFirst(w)
    assert(!w.society.relief(current(w),true))
    choose(w,'extra')
    assert(now(w).intro?.extra&&!now(w).intro?.relief)
    w.load(save(w))
  }
})

test('relief / two or three a side, same bodies, real borrowing, recorded substitution, next replay and return',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  signup(w,'chair');finishFirst(w)
  const first=save(w),g=current(w).scrimmage
  for(const extra of [false,true]){
    w.load(first)
    const out=(extra?g.extra!:g).roster[0]
    const receipt=now(w).journal!.chapters[story].receipt!
    const swap={in:host,out,receipt}
    assert.deepEqual(w.society.relief(current(w),extra),swap)
    const accepted=(extra?choose(w,'extra'):use(w)).find(f=>f.type==='scrimmage.accepted')!
    assert.deepEqual(now(w).intro!.relief,swap)
    assert.equal(accepted.data!.substitute,host)
    assert(!w.society.kit(host)&&w.society.kit(out))
    reject(w,s=>{delete s.intro!.relief},s=>{s.intro!.relief!.receipt++},
      (_,d)=>{d.transient!.parents!.find(f=>f.type==='scrimmage.finished')!.data!.reason='cancelled'})
    w.load(save(w))
    assemble(w)
    const kit=w.society.kit(out)!,before=w.physics.p(host),other=w.physics.p(out)
    assert(dist(before,other)<1.75)
    assert(now(w).intro?.partner?.cause)
    const line=['player',...g.roster,...extra?g.extra!.roster:[]].map(v=>v===out?host:v)
    const members=w.events.trace(now(w).intro!.assemblyCause!).path.at(-1)!.data!.members
    assert.deepEqual(members,line.slice(1))
    const previous=now(w).people[out].spent??0,assembled=save(w)
    if(!extra){
      // Exercise the edge case where the last round left the barrel just
      // before the buzzer. No fresh magazine on entering or restoring.
      now(w).people[out].spent=capacity(kit)
      w.physics.loadRounds(kit,capacity(kit))
      until(w,()=>!!live(w))
      const partner=()=>live(w).slots[1]
      assert.equal(partner().spent,capacity(kit))
      until(w,()=>partner().reload!==undefined)
      w.load(save(w))
      until(w,()=>partner().spent===0)
      assert.equal(partner().throws,0)
      assert(w.physics.stored.has(roundId(out,0)))
      play(w,{type:'cancel'})
      assert.equal(now(w).result?.reason,'cancelled')
      assert(!w.society.dialogue&&!w.society.relief(current(w)))
      w.load(save(w))
    }
    w.load(assembled)
    until(w,()=>!!live(w))
    const slot=()=>live(w).slots.find(v=>v.id===host)!
    assert.deepEqual(live(w).relief,swap)
    assert.equal(slot().spent,previous)
    assert.equal(slot().team,'jade')
    assert.deepEqual(live(w).slots.map(v=>v.id),line)
    assert.equal(w.society.kit(host),kit);assert(!w.society.kit(out))
    assert(w.society.active(out)&&w.physics.object(out).isEnabled())
    assert(dist(w.physics.p(host),before)<.06&&dist(w.physics.p(out),other)<.06)
    const [x,y,z]=w.physics.p(out)
    // The borrowed toy's registered owner must not be erased from its
    // muzzle sweep: this unarmed referee still has a solid torso.
    assert.equal(releaseAt(w.physics,kit,0,[x,y+1,z+.34],[0,0,0,1],host).blocked,out)
    assert.equal(w.events.trace(live(w).cause).path.at(-1)!.data?.replaced,out)
    reject(w,s=>{s.match!.relief!.out=g.roster[1]},s=>{s.match!.slots[line.indexOf(host)].id=out},
      s=>{s.people[out].spent=1},s=>{delete s.journal},
      (_,d)=>{d.transient!.parents!.find(f=>f.type==='scrimmage.started'&&f.data?.substitute)!.data!.substitute=out})
    w.load(save(w))
    until(w,()=>live(w).slots.some(v=>v.order),HZ*3)
    const i=live(w).slots.findIndex(v=>v.order)
    const order=structuredClone(live(w).slots[i].order)
    reject(w,s=>{s.match!.slots[i].order!.start=w.state.tick+1},
      s=>{s.match!.slots[i].order!.until=w.state.tick+6*HZ},
      s=>{s.match!.slots[i].order!.mark=[1e6,0,0]})
    w.load(save(w))
    assert.deepEqual(live(w).slots[i].order,order)
    until(w,()=>slot().throws>0)
    const id=roundId(out,slot().spent-1),shot=live(w).shots[id]
    assert.equal(shot.by,host)
    assert.equal(w.events.trace(shot.cause).path.at(-1)!.subject,host)
    assert.equal(now(w).people[out].intent,'watch')
    assert(w.physics.object(id).isEnabled())
    reject(w,s=>{s.match!.shots[id].by=out},s=>{s.people[host].spent=0})
    w.load(save(w))
    for(let i=0;i<capacity(kit);i++)assert.equal(w.physics.stored.has(roundId(out,i)),i>=slot().spent)
    assert(w.physics.object(out).isEnabled()&&w.physics.object(host).isEnabled())
    until(w,()=>!!now(w).result)
    assert.deepEqual(now(w).result!.relief,swap)
    assert.equal(w.events.trace(now(w).result!.cause!).path.at(-1)!.data?.substitute,host)
    assert(!w.society.kit(host)&&w.society.kit(out)===kit)
    assert(!now(w).people[host].spent&&!w.society.relief(current(w)))
    reject(w,s=>{delete s.result!.relief},s=>{s.result!.relief!.receipt++})
    w.load(save(w))
    if(extra){
      use(w)
      assert(now(w).intro&&!now(w).intro!.relief)
      w.load(save(w))
    }
    play(w,{type:'cancel'})
    until(w,()=>!now(w).transit&&plane(w.position(host),w.defs.get(host)!.p)<.24)
    assert(!w.society.active(out)&&!now(w).people[host].homeward)
    w.load(save(w))
  }
})
