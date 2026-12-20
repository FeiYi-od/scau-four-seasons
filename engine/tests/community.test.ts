// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {capacity,roundId} from '../src/content/loads'
import type {Vec} from '../src/content/schema'
import {dist,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {HZ,type Cmd,type Save} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {assemblyTicks,coverNodes} from '../src/systems/community/arrival'
import type {Social} from '../src/systems/community/state'
import {withPortrait} from './fixtures/portrait'

await ready()
const campus=compile(loadSources('campus'),'campus')
const previous=withPortrait()
const matchId='town.round',portrait='town.portrait',ball='sport.ball'
const game=campus.actions.find(e=>e.id===matchId)!,court=game.scrimmage!,host=court.host
const social=(w:World)=>w.state.social!
const live=(w:World)=>social(w).match!
const json=<T>(v:T):T=>JSON.parse(JSON.stringify(v))
function play(w:World,c:Cmd){
  const facts=w.run(c)
  const error=facts.find(f=>f.type==='command.rejected')
  assert(!error,JSON.stringify(error))
  return facts
}
const use=(w:World)=>play(w,{type:'use'})
function until(w:World,done:()=>boolean,ticks:number){
  for(let i=0;i<ticks&&!done();i++)w.step()
  assert(done(),'condition not reached after '+ticks+' ticks at '+w.state.tick)
}
function dorm(w:World){
  enterWorld(w,'dorm')
  w.advance(30)
  assert.equal(w.society.dialogue?.id,host)
  assert.equal(w.society.dialogue?.offer,matchId)
  assert.equal(w.society.dialogue?.voice,null)
  assert.equal(w.society.dialogue?.page,'invite')
}
function accept(w:World){
  assert.equal(w.society.dialogue?.page,'invite')
  use(w)
  assert.equal(w.society.dialogue?.page,'brief')
  assert(!social(w).intro&&(!w.actor.held||w.actor.held===game.item))
  use(w)
  assert(social(w).intro)
}
// The same public commands and guidance used by a human or an Agent.
// No actor position writes, warps or privileged court-entry shortcut.
function walk(w:World,flank?:number){
  until(w,()=>!social(w).intro?.handoff,HZ*6)
  for(let i=0;i<128;i++){
    const goal=w.society.objective()!
    if(goal.phase==='signal')break
    assert(['follow','cover'].includes(goal.phase))
    const p=goal.phase==='cover'&&flank!==undefined?court.nodes[flank]:goal.target
    play(w,{type:'look',yaw:look(w.actor.p,p),pitch:.12})
    play(w,{type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
    w.advance(5)
  }
  play(w,{type:'move',forward:0,right:0})
  w.advance(22)
  const goal=w.society.objective()!
  assert.equal(goal.action,'use')
  if(flank!==undefined)assert.equal(goal.node,flank)
}
function signal(w:World){
  const facts=use(w),event=facts.find(f=>f.type==='scrimmage.signalled')!
  assert.equal(event.data!.word,'到位')
  assert.equal(w.society.objective()?.phase,'assemble')
  // Turn while the teams walk in. Neither cueing nor starting the game
  // supplies a favourable aim on the player's behalf.
  play(w,{type:'look',yaw:look(w.actor.p,court.nodes[court.spawns[3]])+.014,pitch:.215})
}
function start(w:World){
  walk(w)
  signal(w)
  until(w,()=>!!social(w).match,HZ*17)
}
// Test player input, never a hit or a transform. Lead the moving short-kit
// runner on the straight between stair landings. The raised toy still needs
// to clear the pillar and hit its capsule via regular integration.
function watchLanding(w:World){
  w.advance(318)
  const a=w.actor.p,runner=w.position(court.roster[2]),p=[...runner] as Vec
  p[0]-=2.37*(.185+plane(a,p)/16)
  p[2]=court.nodes[52][2]
  const d=plane(a,p),reach=d-.893
  let pitch=0
  for(let i=0;i<5;i++)
    pitch=Math.atan2(p[1]+1.08-a[1]-1.378+4.905*(reach/(15.4*Math.cos(pitch)))**2,reach+.552)
  play(w,{type:'look',yaw:look(a,p)+Math.atan2(.079,d)-.009,pitch})
}
function launch(w:World){
  play(w,{type:'aim',raised:true})
  w.advance(18)
  play(w,{type:'activate'})
  w.advance(8)
  assert(live(w).slots[0].throws>0)
}
function restored(w:World){
  // Exercise the wire format too. Loading can update collider projections
  // but cannot emit a second invitation, issue another toy or score twice.
  const data=json(w.save())
  w.load(data)
  assert.deepEqual(json(w.state),data.state)
  assert.deepEqual(w.events.since(0).events,[])
  for(const row of w.society.inspect().people){
    assert.equal(w.physics.object(row.id).isEnabled(),row.active)
    if(row.active)assert(dist(w.physics.p(row.id),row.p)<.002)
  }
  for(const [id,kit] of w.society.kits){
    const spent=social(w).people[id].spent??0
    for(let i=0;i<capacity(kit);i++)assert.equal(w.physics.stored.get(roundId(id,i))?.carrier,i<spent?undefined:id)
  }
}
function invalid(w:World,mutations:((s:Social,d:Save)=>void)[]){
  const base=w.save(),epoch=w.events.epoch,snapshot=w.society.inspect()
  const bodies=w.society.rows.map(e=>[e.id,w.physics.object(e.id).isEnabled(),w.physics.p(e.id)])
  for(const change of mutations){
    const copy=structuredClone(base)
    change(copy.state.social!,copy)
    assert.throws(()=>w.load(copy),/invalid-community/,change.toString())
  }
  assert.equal(w.events.epoch,epoch)
  assert.deepEqual(w.society.inspect(),snapshot)
  assert.deepEqual(w.society.rows.map(e=>[e.id,w.physics.object(e.id).isEnabled(),w.physics.p(e.id)]),bodies)
  assert.deepEqual(w.save(),base)
}

test('community / upgrading a real pre-resident campus layout adds only the missing people and practice rounds',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const list=w.society.inspect().people
  assert.deepEqual(list.map(e=>e.id).sort(),['bo','he','jun','lin','ning','peng','qiao','rain','shi','wen','yang','yu'].map(id=>'town.'+id))
  assert(list.every(e=>e.definition.voice===null))
  assert.deepEqual(list.filter(e=>!e.active).map(e=>e.id).sort(),[...court.roster,...court.extra!.roster].sort())
  enterWorld(w,'arena.point.court')
  w.advance(30)
  play(w,{type:'action',id:'sport.practice'})
  w.advance(22)
  const old=w.save()
  delete old.state.social
  const legacy='7387e6189ed8b88cbd2d93f61a77c705f26407b864650e144a4803ef65fb02fe'
  const migration=campus.upgrades!.find(d=>d.from.includes(legacy))!
  assert.equal(migration.introduced?.length,38)
  assert(migration.introduced!.includes('liuyi.ball'))
  assert(migration.introduced!.includes('errand.supper'))
  for(const id of migration.introduced!)delete old.objects[id]
  for(const id of migration.parked??[]){delete old.objects[id];delete old.state.vehicles[id]}
  old.version='previous-campus'
  old.compatibility=legacy
  assert.equal(w.resume(old),'upgrade')
  assert.equal(w.actor.held,ball)
  assert.deepEqual(w.state.challenge,old.state.challenge)
  assert.equal(Object.keys(social(w).people).length,list.length)
  assert(!old.state.social)
  for(const id of migration.introduced!){
    if(id==='errand.supper'||id==='liuyi.ball')assert(dist(w.position(id),w.defs.get(id)!.p)<.01)
    else assert(w.physics.stored.has(id))
  }
  const current=w.save()
  delete current.state.social
  w.load(current)
  assert.equal(social(w).people[host].intent,'rest')
  assert(!current.state.social)
  restored(w)
})

test('community / a continuous walk, assembly, in-flight save and 2v2 score survive actual Rapier reloads',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w)
  restored(w)
  const events:string[]=[],shooters=new Set<string>()
  w.events.subscribe(batch=>{
    for(const f of batch){
      events.push(f.type)
      if(f.type==='scrimmage.launched')shooters.add(f.subject)
    }
  })
  const from=[...w.actor.p] as Vec,guide=[...w.position(host)] as Vec,yaw=w.actor.yaw
  accept(w)
  w.advance(HZ)
  assert(plane(w.actor.p,from)<.01&&plane(w.position(host),guide)>.7)
  assert.equal(w.actor.yaw,yaw)
  assert.equal(w.society.objective()?.phase,'receive')
  assert(!w.actor.held&&!w.state.challenge)
  restored(w)
  walk(w,6)
  restored(w)
  assert.deepEqual(court.roster.filter(id=>w.society.active(id)),[court.roster[0]])
  signal(w)
  const cover=[...w.actor.p] as Vec
  assert.equal(social(w).transit?.mode,'in')
  assert(court.roster.some(id=>!w.society.active(id)))
  restored(w)
  until(w,()=>!!social(w).intro?.partner,HZ*9)
  const contact=social(w).intro!.partner!
  assert.equal(social(w).people[court.roster[0]].wave,contact.tick)
  assert.deepEqual(court.roster.filter(id=>w.society.active(id)),[court.roster[0]])
  if(w.state.tick-contact.tick<1.25*HZ)w.advance(Math.round(1.25*HZ)-w.state.tick+contact.tick)
  assert(!social(w).match&&!w.state.challenge&&w.actor.held===game.item)
  assert(court.roster.slice(1).every(id=>!w.society.active(id)))
  restored(w)
  until(w,()=>social(w).intro?.spawned!==undefined,14*HZ)
  assert(plane(w.actor.p,cover)<.01)
  assert(plane(w.position(host),court.guide.at(-1)!)<.2)
  assert(w.actor.held===game.item&&!w.state.challenge)
  assert.deepEqual(w.society.inspect().people.filter(r=>r.active&&r.definition.kit).map(r=>r.id),court.roster)
  restored(w)
  w.advance(assemblyTicks-1)
  assert(!social(w).match)
  w.step()
  assert.equal(w.actor.held,game.item)
  assert.deepEqual(live(w).slots.map(v=>v.id),['player',...court.roster])
  assert.deepEqual(live(w).slots.map(v=>v.team),['jade','jade','amber','amber'])
  assert.deepEqual(events.filter(type=>['actor.travelled','scrimmage.accepted','scrimmage.signalled','scrimmage.assembled',
    'item.served','activity.started','scrimmage.started'].includes(type)),
    ['scrimmage.accepted','item.served','scrimmage.signalled','scrimmage.assembled','activity.started','scrimmage.started'])
  restored(w)
  watchLanding(w)
  launch(w)
  const shot=live(w).shots[roundId(game.item!,0)]
  assert.equal(shot.by,'player')
  restored(w)
  assert.equal(w.events.trace(shot.cause).path.at(-1)?.type,'toy.launched')
  until(w,()=>live(w).score[0]>0,95)
  const tag=w.events.since(0,{type:'scrimmage.tagged'}).events[0]
  assert.equal(tag.subject,'player')
  assert.equal(tag.cause,shot.cause)
  assert.equal(w.state.challenge!.count,1)
  assert.deepEqual(live(w).score,[1,0])
  assert.equal(live(w).slots[0].tags,1)
  assert(!Object.hasOwn(live(w).shots,roundId(game.item!,0)))
  restored(w)
  until(w,()=>shooters.size===3&&Object.keys(live(w).shots).length>0,HZ*12)
  assert.deepEqual([...shooters].sort(),[...court.roster].sort())
  restored(w)
  until(w,()=>!!social(w).result,court.seconds*HZ)
  const tally=social(w).result!
  assert.equal(tally.reason,'completed')
  assert.equal(tally.tags,1)
  assert(Math.max(...tally.score)===court.points||tally.seconds===court.seconds)
  assert.equal(events.filter(k=>k==='scrimmage.tagged').length,tally.score[0]+tally.score[1])
  assert.equal(events.filter(k=>k==='scrimmage.finished').length,1)
  assert.equal(social(w).thanks[matchId],tally.at)
  assert(!social(w).match&&!w.state.challenge)
  assert.equal(w.society.dialogue?.page,'again')
  assert(w.society.dialogue!.text.includes(tally.score.join(' 比 ')))
  assert.equal(w.society.dialogue!.voice,null)
  assert.equal(social(w).transit?.mode,'out')
  restored(w)
  const before=[...w.actor.p] as Vec
  play(w,w.society.dialogue!.accept!)
  assert(social(w).intro&&!social(w).result)
  assert(plane(before,w.actor.p)<.04)
  restored(w)
  play(w,{type:'cancel'})
  until(w,()=>!social(w).transit,18*HZ)
  assert(court.roster.every(id=>!w.society.active(id)))
  restored(w)
})

test('community / decline either page, leave a briefing, quit and play again with the same reusable toy',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w)
  play(w,{type:'cancel'})
  restored(w)
  w.advance(HZ)
  assert(!social(w).reply&&!social(w).intro)
  assert.equal(social(w).people[host].declined,true)
  play(w,{type:'action',id:matchId})
  use(w)
  assert.equal(w.society.dialogue?.page,'brief')
  restored(w)
  play(w,w.society.dialogue!.decline!)
  assert(!social(w).intro&&!social(w).reply)
  play(w,{type:'action',id:matchId})
  accept(w)
  w.advance(120)
  play(w,{type:'cancel'})
  assert(!social(w).intro&&!social(w).match&&!w.actor.held)
  assert.equal(social(w).transit?.mode,'out')
  assert.deepEqual(court.roster.filter(id=>w.society.active(id)),[court.roster[0]])

  play(w,{type:'action',id:matchId})
  until(w,()=>w.society.dialogue?.page==='invite',HZ*5)
  accept(w)
  start(w)
  launch(w)
  const used=w.state.devices![game.item!]!.uses
  assert.equal(used,1)
  play(w,{type:'cancel'})
  assert.equal(social(w).result!.reason,'cancelled')
  assert(!w.state.challenge&&!social(w).match)
  restored(w)
  play(w,{type:'action',id:matchId})
  until(w,()=>w.society.dialogue?.page==='invite',HZ*6)
  accept(w)
  start(w)
  assert.deepEqual(live(w).score,[0,0])
  assert(!social(w).result)
  assert.equal(w.actor.held,game.item)
  assert.equal(w.state.devices![game.item!]!.uses,used)
  assert(live(w).slots.every(slot=>!slot.throws&&!slot.tags))
  assert.deepEqual(live(w).shots,{})
  restored(w)
})

test('community / a missed shot ceases to score on the same tick the toy physically takes it back',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w)
  accept(w)
  start(w)
  play(w,{type:'look',pitch:.8,yaw:2.8})
  launch(w)
  const key=roundId(game.item!,0),shot=live(w).shots[key]
  assert(shot)
  play(w,{type:'reload'})
  w.advance(47)
  restored(w)
  assert(live(w).shots[key])
  until(w,()=>w.physics.stored.has(key),HZ*2)
  assert(w.state.tick-shot.at<HZ*1.54)
  assert.equal(w.events.since(0,{type:'toy.reloaded'}).events.at(-1)?.tick,w.state.tick)
  assert(!Object.hasOwn(live(w).shots,key))
  assert.equal(w.state.devices![game.item!].spent,0)
  restored(w)
  invalid(w,[s=>{s.match!.shots[key]=shot}])
})

test('community / Agent choices, either flank, leaving cover and interrupting the call replay from player input',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w)
  assert.deepEqual(coverNodes(court),[6,7])
  const origin=[...w.actor.p] as Vec
  for(const page of ['invite','brief']){
    const info=w.society.inspect()
    assert('reply' in info&&info.reply)
    const dialog=info.reply
    assert.equal(dialog.page,page)
    assert.equal(dialog.voice,null)
    assert(dialog.answer&&dialog.accept&&dialog.decline)
    w.run(dialog.accept,'agent')
  }
  const attempt=w.run({type:'use'},'agent')
  assert.equal(attempt.find(f=>f.type==='command.rejected')?.data?.reason,'not-in-cover')
  assert.equal(w.describeActor().permissions.use.reason,'not-in-cover')
  w.advance(HZ*10)
  assert(plane(w.actor.p,origin)<.015)
  assert.equal(social(w).transit?.mode,'in')
  assert.deepEqual(court.roster.filter(id=>w.society.active(id)),[court.roster[0]])
  const state=w.save(),row=w.society.inspect()
  assert('objective' in row&&row.objective)
  const route=row.objective
  route.target[0]=0
  assert.notEqual(w.describeActor().objective!.target[0],0)
  assert.deepEqual(w.save(),state)
  walk(w,7)
  const prior=w.society.objective()!
  assert.equal(w.describeActor().permissions.use.effect,'apply')
  play(w,{type:'look',yaw:look(w.actor.p,court.walk[2]),pitch:0})
  play(w,{type:'move',forward:.71,right:0})
  w.advance(HZ+24)
  play(w,{type:'move',forward:0,right:0})
  w.advance(15)
  assert.equal(w.society.objective()!.phase,'follow')
  assert(!w.society.objective()!.action&&social(w).transit?.mode==='in')
  assert.deepEqual(court.roster.filter(id=>w.society.active(id)),[court.roster[0]])
  assert(plane(prior.target,w.actor.p)>2.1)
  walk(w,6)
  play(w,{type:'crouch',low:true});w.advance(32)
  assert.equal(w.describeActor().stance.low,true)
  const facts=w.run({type:w.society.objective()!.action!},'agent')
  assert.equal(facts.find(f=>f.type==='scrimmage.signalled')?.data?.node,6)
  assert.equal(w.describeActor().permissions.use.effect,'ignore')
  assert(!use(w).some(f=>f.type==='scrimmage.signalled'))
  until(w,()=>court.roster.every(id=>w.society.active(id)),10*HZ)
  const people=court.roster.map(id=>[...w.position(id)] as Vec)
  play(w,{type:'cancel'})
  assert.equal(social(w).transit?.mode,'out')
  assert(!social(w).intro&&!w.state.challenge&&w.actor.held===game.item)
  assert(court.roster.every((id,i)=>w.society.active(id)&&dist(w.position(id),people[i])<.05))
  assert.deepEqual(replay(campus,w.recording).snapshot,w.save())
  restored(w)
  until(w,()=>!social(w).transit,HZ*15)
  assert(w.actor.held===game.item&&!social(w).match)
})

test('community / saving and turning away from a column lets the waiting team start once',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w);accept(w);walk(w,6)
  assert.equal(w.actor.held,game.item)
  play(w,{type:'drop'})
  use(w)
  play(w,{type:'look',yaw:Math.PI/3,pitch:.12})
  until(w,()=>social(w).intro?.spawned!==undefined,HZ*17)
  w.advance(assemblyTicks+HZ)
  assert.match(w.society.objective()!.label,/转个身/)
  assert(!w.actor.held&&!w.state.challenge&&!social(w).match)
  assert(court.roster.every(id=>w.society.active(id)))
  invalid(w,[
    s=>{delete s.intro!.assemblyCause},s=>{s.intro!.spawned=s.intro!.spawned!-1},
    (s,d)=>{d.transient!.parents!.find(f=>f.id===s.intro!.assemblyCause)!.data!.members=[host]}
  ])
  restored(w)
  play(w,{type:'look',yaw:-Math.PI/2,pitch:.12})
  until(w,()=>!!social(w).match,HZ*2)
  assert.equal(w.actor.held,game.item)
  const log=w.events.since(0).events
  assert.equal(log.filter(f=>f.type==='item.served').length,1)
  assert(!log.some(f=>f.type==='scrimmage.assembled'||f.type==='scrimmage.interrupted'))
  restored(w)
})

test('community / choosing another activity closes the current question or assembly, without a delayed start',t=>{
  const w=new World(previous)
  t.after(()=>w.dispose())
  dorm(w);use(w)
  play(w,{type:'action',id:portrait})
  assert.equal(w.state.challenge?.id,portrait)
  assert(!social(w).reply&&!social(w).intro)
  restored(w)
  play(w,{type:'cancel'});play(w,{type:'drop'})
  dorm(w);accept(w);walk(w);signal(w)
  w.advance(HZ)
  // Another activity may not silently discard even a loaned object.
  assert.equal(w.actor.held,game.item)
  assert.equal(w.run({type:'badminton',op:'start'}).find(f=>f.type==='command.rejected')?.data?.reason,'actor-busy')
  play(w,{type:'drop'})
  play(w,{type:'badminton',op:'start'})
  assert(w.state.badminton)
  assert(!social(w).intro&&!social(w).match&&!w.actor.held)
  restored(w)
  w.advance(HZ*2)
  assert(w.state.badminton&&!social(w).transit&&!w.actor.held)
  assert(court.roster.every(id=>!w.society.active(id)))
})

test('community / intercepting a real loose round ends its flight and the owner cannot reclaim it on exit',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w)
  accept(w)
  start(w)
  play(w,{type:'drop'})
  // Step clear of the initial cover to intercept a live throw. The
  // visitors now start two full lanes away, not beside the player.
  play(w,{type:'look',yaw:look(w.actor.p,court.nodes[1]),pitch:.01})
  play(w,{type:'move',forward:.72,right:0})
  w.advance(115)
  play(w,{type:'move',forward:0,right:0})
  let caught=''
  for(let i=0;i<HZ*17&&!caught;i++){
    w.step()
    for(const [id,shot] of Object.entries(live(w).shots)){
      const p=w.physics.p(id)
      if(shot.by==='player'||plane(p,w.actor.p)>.8||Math.abs(p[1]-w.actor.p[1]-1)>.92)continue
      const attempt=w.run({type:'grab',id})
      if(!attempt.some(f=>f.type==='grip.taken'&&f.target===id))continue
      caught=id
      assert(!live(w).shots[caught])
      assert.equal(w.actor.held,caught)
      assert(!w.physics.stored.has(caught))
      restored(w)
      play(w,{type:'cancel'})
      restored(w)
      assert.equal(w.actor.held,caught)
      assert(!w.physics.stored.has(caught))
      invalid(w,[s=>{delete s.people[shot.by].spent}])
      break
    }
  }
  assert(caught)
})

test('community / invitation, timeline, roster, score, paths, launches and causes are checked before any mutation',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  dorm(w)
  const [partner,other]=court.roster
  invalid(w,[
    s=>{delete s.people[host]},s=>{s.people.unknown=s.people[host]},
    s=>{s.people[host].p[0]=10000},s=>{s.people[host].p[1]+=.9},s=>{s.people[host].v[1]=.5},
    s=>{s.people[host].yaw=NaN},s=>{s.people[host].step=2},s=>{s.people[host].since+=HZ},
    s=>{s.people[host].spent=1},s=>{s.people[partner].spent=100},
    s=>{s.reply!.id=partner},s=>{s.reply!.line=200},s=>{s.reply!.cause++},s=>{s.reply!.page='brief'},
    s=>{s.thanks[partner]=1},s=>{s.thanks[matchId]=Number.MAX_SAFE_INTEGER},
    s=>{s.people[host].seen={id:'kit.toy',at:[0,0,0],tick:1}},
    s=>{s.people[host].heard={at:[0,0,0],tick:1,cause:s.reply!.cause}},
    (_,d)=>{d.state.actor.held=roundId(partner,0)}
  ])
  use(w)
  invalid(w,[s=>{delete s.reply!.page},s=>{s.reply!.page='again'}])
  use(w)
  invalid(w,[
    s=>{s.intro!.walk=court.walk.length+1},s=>{s.intro!.guide=-1},s=>{s.intro!.from[1]=Infinity},
    s=>{s.intro!.host=partner},s=>{s.intro!.id=portrait},s=>{s.intro!.spawned=0},
    s=>{s.intro!.tick++},s=>{s.intro!.cause=0}
  ])
  walk(w)
  invalid(w,[s=>{s.intro!.cover=7},s=>{s.intro!.cover=0},s=>{delete s.intro!.arrived}])
  signal(w)
  invalid(w,[
    s=>{delete s.intro!.signal},s=>{delete s.intro!.signalCause},s=>{delete s.transit},
    s=>{s.transit!.mode='out'},s=>{s.transit!.tick++},s=>{delete s.transit!.members[partner]},
    s=>{s.transit!.members[partner].path=[0]},s=>{s.transit!.members[other].blocked=-1},
    s=>{s.transit!.members[other].path=[1,1]},s=>{s.transit!.members[other].path=[-1]},
    s=>{s.people[partner].crouch=1.2},s=>{s.people[partner].headYaw=-.9},
    (s,d)=>{d.transient!.parents!.find(f=>f.id===s.intro!.signalCause)!.data!.word='wrong'}
  ])
  until(w,()=>!!live(w),HZ*17)
  watchLanding(w)
  launch(w)
  const key=roundId(game.item!,0)
  invalid(w,[
    (_,d)=>{delete d.state.social},s=>{delete s.match},(_,d)=>{d.state.challenge=null},
    (_,d)=>{d.state.challenge!.count=2},(_,d)=>{d.state.challenge!.start++},
    s=>{s.match!.end++},s=>{s.match!.start--},s=>{s.match!.away=1},
    s=>{s.match!.cause=s.match!.shots[key].cause},s=>{s.match!.slots[3].id=other},
    s=>{s.match!.slots[1].team='amber'},s=>{s.match!.slots[1].target='player'},
    s=>{s.match!.slots[1].node=-1},s=>{s.match!.slots[1].path=[s.match!.slots[1].node]},
    s=>{s.match!.slots[2].path=[court.nodes.length]},s=>{s.match!.slots[2].readyAt+=90},
    s=>{s.match!.slots[2].spent=1},s=>{s.match!.slots[2].tags=1},
    s=>{s.match!.score[1]++},s=>{s.match!.shots[key].by=partner},s=>{s.match!.shots[key].index++},
    (_,d)=>{d.objects[key].p[1]+=85},(_,d)=>{delete d.transient!.parents},
    s=>{s.match!.shots[key].at++},s=>{s.match!.shots[key].cause=s.match!.cause},
    s=>{s.match!.shots[roundId(other,1)]={...s.match!.shots[key]}},
    (s,d)=>{d.transient!.parents!.find(e=>e.id===s.match!.shots[key].cause)!.subject='kit.sun'},
    (_,d)=>{const a=d.state.actor;a.held=roundId(partner,0);delete a.device}
  ])
  until(w,()=>live(w).score[0]>0,95)
  invalid(w,[s=>{s.match!.marker!.target='player'},s=>{s.match!.marker!.at++},s=>{s.match!.slots[0].tags=0}])
  play(w,{type:'cancel'})
  invalid(w,[s=>{s.result!.winner='amber'},s=>{s.result!.tags++},s=>{s.result!.seconds=999},s=>{s.result!.reason='completed'}])
})

test('community / a real basketball passes through one pair of hands across pickup and release checkpoints',t=>{
  const w=new World(campus),id='town.jun'
  t.after(()=>w.dispose())
  enterWorld(w,'arena.point.court')
  w.advance(30)
  play(w,{type:'action',id:'sport.practice'})
  w.advance(45)
  const p:Vec=[140.5,.1,550.45]
  play(w,{type:'visit',p,yaw:look(p,w.position(id)),pitch:-.85})
  w.advance(22)
  const drop=play(w,{type:'drop'}).find(f=>f.type==='grip.released')!
  play(w,{type:'move',forward:-.6,right:0})
  w.advance(75)
  play(w,{type:'move',forward:0,right:0})
  const helper=()=>social(w).people[id]
  assert.equal(helper().approach?.cause,drop.id)
  restored(w)
  until(w,()=>!!helper().handling,5*HZ)
  assert(!helper().handling!.held)
  restored(w)
  until(w,()=>!!helper().handling?.held,HZ)
  const received=helper().handling!.cause
  assert.equal(w.events.trace(received).path.at(-1)?.type,'resident.received')
  assert.equal(w.actor.held,null)
  invalid(w,[
    s=>{s.people[id].handling!.item='kit.toy'},s=>{s.people[id].handling!.sent=true},
    s=>{s.people[id].handling!.cause=drop.id},(_,d)=>{d.state.actor.held=ball},(_,d)=>{d.objects[ball].p[1]+=1}
  ])
  restored(w)
  assert.equal(w.events.trace(received).path.at(-1)?.cause,drop.id)
  until(w,()=>!!helper().handling?.sent,HZ*2)
  const returned=w.events.since(0,{type:'resident.returned'}).events
  assert.equal(returned.length,1)
  assert.deepEqual([returned[0].subject,returned[0].target,returned[0].cause],[id,ball,received])
  assert(!helper().handling!.held)
  restored(w)
  w.advance(HZ)
  assert(!helper().handling)
  assert(plane(w.actor.p,w.position(ball))<1.5)
  assert(!w.events.since(0,{type:'resident.returned'}).events.length)
})

test('community / the former photo shortcut leads within greeting range of Qiao at the pier, without offering a task',t=>{
  const w=new World(campus),id='town.qiao'
  t.after(()=>w.dispose())
  assert(!campus.actions.some(a=>a.id===portrait||a.progress?.type==='resident.portrait'))
  const qiao=w.defs.get(id)!.resident!
  assert(!qiao.offer&&!qiao.portrait&&!qiao.invitation&&!qiao.thanks)
  enterWorld(w,'portrait')
  w.advance(36)
  assert(dist(w.actor.p,w.defs.get('district.poyang.south')!.p)<1)
  assert(dist(w.actor.p,w.position(id))<2.5)
  assert.equal(w.society.touch(),id)
  const stale=w.run({type:'action',id:portrait})
  assert.equal(stale.find(e=>e.type==='command.rejected')?.data?.reason,'unknown-action')
  assert(!social(w).reply&&!w.state.challenge)
  enterWorld(w,'district.poyang.south')
  w.advance(36)
  assert.equal(w.society.touch(),id)
  assert(!w.physics.waterAt(w.position(id)))
  assert(!w.physics.traceWalk(w.actor.p,w.position(id),['player',id]))
  for(const text of qiao.lines){
    assert(!/摄影|拍照|留影/.test(text))
    use(w)
    assert.equal(social(w).reply?.kind,'hello')
    assert.equal(w.society.dialogue?.text,text)
    assert(!w.society.dialogue?.offer&&!w.state.challenge&&!w.actor.held)
    restored(w)
    w.advance(90)
  }
})

test('community / an opt-in portrait, capture and thanks retain their causes and migrate cleanly at each step',t=>{
  const w=new World(previous),current=new World(campus),id='town.qiao'
  t.after(()=>{w.dispose();current.dispose()})
  function migrate(){
    const save=json(w.save()),input=structuredClone(save)
    assert.throws(()=>current.load(save),/incompatible-save/)
    assert.equal(current.resume(save),'upgrade')
    assert.deepEqual(save,input)
    assert(!social(current).reply&&!current.state.challenge&&!Object.hasOwn(social(current).thanks,portrait))
    assert.equal(social(current).people[id].chats,social(w).people[id].chats)
    assert.deepEqual(social(current).people[id].p,current.defs.get(id)!.p)
    assert.equal(current.actor.held,w.actor.held)
    assert.deepEqual(json(current.actor.device??null),json(w.actor.device??null))
    assert(dist(current.actor.p,w.actor.p)<.03)
    restored(current)
  }
  enterWorld(w,'portrait')
  w.advance(24)
  assert(dist(w.actor.p,w.defs.get('district.qilin40.entry')!.p)<1)
  const p:Vec=[813.24,-11.94,-298.31],talk={type:'talk',id} as const
  play(w,{type:'visit',p,yaw:look(p,w.position(id)),pitch:-.09})
  w.advance(20)
  play(w,talk)
  assert.equal(w.society.dialogue?.voice,null)
  assert.equal(w.society.dialogue?.offer,portrait)
  assert.equal(w.actor.held,null)
  migrate()
  restored(w)
  play(w,talk)
  w.advance(22)
  assert.equal(w.actor.held,'kit.camera')
  assert.equal(w.state.challenge?.id,portrait)
  migrate()
  play(current,{type:'aim',raised:true})
  current.advance(24)
  play(current,{type:'activate'})
  current.advance(12)
  assert.equal(current.events.since(0,{type:'camera.captured'}).events.length,1)
  assert(!current.events.since(0,{type:'resident.portrait'}).events.length)
  assert(!current.state.challenge&&!social(current).reply&&!Object.hasOwn(social(current).thanks,portrait))
  restored(w)
  play(w,{type:'aim',raised:true})
  w.advance(24)
  play(w,{type:'activate'})
  w.advance(12)
  const photo=w.events.since(0,{type:'camera.captured'}).events[0]
  const task=w.events.since(0,{type:'resident.portrait'}).events[0]
  const progress=w.events.since(0,{type:'activity.progress'}).events[0]
  const completed=w.events.since(0,{type:'activity.completed'}).events[0]
  assert.deepEqual([photo.target,task.target,task.cause,progress.cause,completed.cause],
    ['kit.camera',id,photo.id,task.id,progress.id])
  assert.equal(social(w).thanks[portrait],task.tick)
  migrate()
  restored(w)
  play(w,talk)
  assert.equal(social(w).reply?.kind,'thanks')
  assert.equal(w.society.dialogue?.voice,null)
  assert.equal(w.society.dialogue?.text,w.defs.get(id)!.resident!.thanks)
  assert(!Object.hasOwn(social(w).thanks,portrait))
  migrate()
  restored(w)
})

test('community / the relocated host yields to a saved player and other activities survive unchanged',t=>{
  const w=new World(previous),current=new World(campus),id='town.qiao'
  t.after(()=>{w.dispose();current.dispose()})
  const home=current.defs.get(id)!.p
  play(w,{type:'visit',p:home,yaw:0})
  w.advance(20)
  assert(dist(w.actor.p,home)<.08)
  assert.equal(current.resume(w.save()),'upgrade')
  assert(dist(w.actor.p,current.actor.p)<.03)
  assert(plane(current.position(id),home)>.85&&!current.physics.waterAt(current.position(id)))
  restored(current)
  const early=w.save()
  delete early.state.social
  early.version='pre-resident'
  early.compatibility='7387e6189ed8b88cbd2d93f61a77c705f26407b864650e144a4803ef65fb02fe'
  const route=campus.upgrades!.find(u=>u.from.includes(early.compatibility!))!
  for(const item of route.introduced!)delete early.objects[item]
  assert.equal(current.resume(early),'upgrade')
  assert(dist(w.actor.p,current.actor.p)<.03&&plane(current.position(id),home)>.85)
  assert(!early.state.social)
  restored(current)
  enterWorld(w,'arena.point.court')
  w.advance(30)
  play(w,{type:'action',id:'sport.practice'})
  w.advance(22)
  const save=w.save()
  assert.equal(current.resume(save),'upgrade')
  assert.deepEqual(current.state.challenge,save.state.challenge)
  assert.equal(current.actor.held,ball)
  const unchanged=current.save()
  save.state.social!.people[id].p=home
  assert.throws(()=>current.resume(save),/invalid-community/)
  assert.deepEqual(current.save(),unchanged)
})
