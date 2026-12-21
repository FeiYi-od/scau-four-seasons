// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Pack} from '../src/content/schema'
import {eventCatalog} from '../src/kernel/catalog'
import {forward,look,plane,vadd} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {checkCommand,HZ,type Cmd} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {objectives} from '../src/systems/objectives'
import {basketPoint} from '../src/systems/basket'

await ready()
const campus=compile(loadSources('campus'),'campus')
const lunch='errand.lunch',photo='errand.reflection',story='story.downstairs'
const use={type:'use'} as const,untrack={type:'untrack'} as const
const mark={type:'mark',id:'campus.red'} as const
const track=(id:string)=>({type:'track',id} as const)
function start(t:TestContext,entry?:string,def=campus){
  const w=new World(def)
  t.after(()=>w.dispose())
  if(entry)enterWorld(w,entry)
  w.advance(32)
  return w
}
function send(w:World,cmd:Cmd,n=0){
  const batch=w.run(cmd,'agent')
  const rejected=batch.find(f=>f.type==='command.rejected')
  assert(!rejected,JSON.stringify({cmd,rejected}))
  if(n)w.advance(n)
  return batch
}
function related(w:World,id?:string,destination:string|null=null){
  assert.equal(w.state.mission,id)
  assert.equal(w.actor.destination,destination)
  if(id)assert(objectives(w).some(row=>row.id===id))
}
function restore(w:World){
  const before=w.save()
  w.load(JSON.parse(JSON.stringify(before)))
  assert.deepEqual(w.state.mission,before.state.mission)
  assert.equal(w.actor.destination,before.state.actor.destination)
}

test('tracking / command validation, agent permissions, receipt ancestry and state-only restoration',t=>{
  const w=start(t,'supper')
  assert.equal(checkCommand(track(lunch)),null)
  assert.equal(checkCommand({type:'track'}),'invalid-id')
  assert.equal(checkCommand({type:'track',id:'x//y'}),'invalid-id')
  assert.equal(checkCommand({type:'untrack',id:lunch}),'extra-field')
  assert.equal(checkCommand({type:'mark',id:'badminton:arena.point.court'}),'invalid-id')
  assert.equal(w.describeActor().permissions.track.requires,'target')
  assert(w.describeActor().permissions.untrack.ok)
  assert(eventCatalog(campus)['navigation.tracked']&&eventCatalog(campus)['navigation.untracked'])
  assert(w.run(track(lunch)).some(f=>f.data?.reason==='inactive-mission'))
  send(w,use,62)
  related(w,lunch,'town.he')
  const subscribed=w.events.since(0,{type:'navigation.tracked'}).events
  assert.equal(subscribed.length,1)
  assert.equal(subscribed[0].cause,w.society.errands.book!.jobs[lunch].cause)
  assert.equal(w.describeActor().mission,lunch)
  const fresh=start(t)
  fresh.load(w.save())
  related(fresh,lunch,'town.he')
  for(const id of ['town.he',photo,story,'badminton:arena.point.court','__proto__',null,{}]){
    const broken=w.save()
    Object.assign(broken.state,{mission:id})
    assert.throws(()=>fresh.load(broken),/invalid-mission/)
    related(fresh,lunch,'town.he')
  }
  const old=w.save()
  delete old.state.mission
  fresh.load(old)
  send(fresh,untrack)
  related(fresh)
  const batch=send(w,untrack)
  const end=batch.find(e=>e.type==='navigation.untracked')!
  assert.equal(end.target,lunch)
  assert.equal(end.cause,batch[0].id)
  assert(!send(w,untrack).some(f=>f.type==='navigation.untracked'))
  related(w)
  const selected=send(w,track(lunch))
  assert.equal(selected.find(f=>f.type==='navigation.tracked')!.cause,selected[0].id)
  assert(!send(w,track(lunch)).some(f=>f.type==='navigation.tracked'))
  related(w,lunch)
  assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
})

test('tracking / a pre-existing mark or pin survives accepting, selecting and cancelling a trip, including an implicit visit',t=>{
  for(const pin of [false,true]){
    const w=start(t)
    const destination=pin?'navigation.pin':mark.id
    send(w,pin?{type:'pin',p:w.position(mark.id)}:mark)
    send(w,{type:'action',id:lunch},34)
    related(w,undefined,destination)
    send(w,use,64)
    assert.equal(w.actor.held,'errand.supper')
    related(w,undefined,destination)
    const at=structuredClone(w.actor.p)
    send(w,track(lunch))
    assert(plane(w.actor.p,at)<.001)
    related(w,lunch,destination)
    restore(w)
    send(w,untrack)
    related(w,undefined,destination)
    send(w,track(lunch))
    send(w,{type:'cancel'})
    related(w,undefined,destination)
    assert.deepEqual(objectives(w),[])
    if(pin)assert.deepEqual(w.state.pin,w.position(mark.id))
  }
})

test('tracking / marking the same individual takes ownership, failures do not, later travel cannot restart a dismissed job',t=>{
  const w=start(t,'supper')
  send(w,use,60)
  for(const cmd of [{type:'mark',id:'missing'},track(photo),{type:'summon',id:'town.ning'}] as const){
    assert(w.run(cmd).some(f=>f.type==='command.rejected'))
    related(w,lunch,'town.he')
  }
  send(w,{type:'mark',id:'town.he'})
  related(w,undefined,'town.he')
  assert(!w.society.errands.book?.route)
  send(w,track(lunch));send(w,untrack)
  related(w,undefined,'town.he')
  send(w,{type:'unmark'})
  send(w,{type:'drop'},88)
  related(w);restore(w)
  send(w,{type:'travel',id:'district.qilin37.entry'},25)
  related(w)
  assert.equal(objectives(w)[0].target,'errand.supper')
  send(w,track(lunch))
  send(w,{type:'summon',id:'fleet.cart'})
  assert.equal(w.state.mission,undefined)
  assert(w.actor.destination===null||w.actor.destination==='fleet.cart')
  restore(w)
})

test('tracking / a nearby ride serves the active route, including a saved personal pin',t=>{
  for(const personal of [false,true]){
    const w=start(t),id='fleet.blue'
    send(w,{type:'action',id:'outing.loop'})
    if(personal)send(w,{type:'mark',id:'campus.red'})
    const target=personal?'campus.red':'campus.east-bank'
    const mission=personal?undefined:'outing.loop'
    related(w,mission,target)
    const log=send(w,{type:'summon',id,keepRoute:true},18)
    assert.equal(log.find(e=>e.type==='vehicle.summoned')?.data?.close,true)
    assert(!log.some(e=>e.type==='navigation.untracked'))
    related(w,mission,target)
    assert.equal(w.actor.preferred,id)
    assert.equal(w.personalDestination,personal?target:null)
    restore(w)
    send(w,{type:'ride',id},360)
    assert.equal(w.actor.riding,id)
    related(w,mission,target)
    assert.equal(w.personalDestination,personal?target:null)
    restore(w)
    send(w,{type:'mark',id:'fleet.yellow'})
    related(w,undefined,'fleet.yellow')
  }
})

test('tracking / the receipt ends the task even while the resident is still holding the bag',t=>{
  const w=start(t,'supper')
  send(w,use,62)
  send(w,{type:'action',id:lunch},23)
  assert.equal(w.state.mission,lunch)
  send(w,use)
  for(let i=0;i<150&&!w.society.errands.exchange?.taken;i++)w.step()
  assert(w.society.errands.exchange?.taken)
  related(w)
  const untracked=w.events.since(0,{type:'navigation.untracked',target:lunch}).events
  assert.equal(untracked.length,1)
  assert.equal(untracked[0].cause,w.society.errands.book!.jobs[lunch].receipt)
  restore(w)
  assert(w.run(track(lunch)).some(e=>e.type==='command.rejected'))
})

test('tracking / story choices follow a new speaker without leaking through dismissal or replacing a personal mark',t=>{
  const w=start(t,'stairs')
  send(w,use,18)
  related(w,story)
  const fork=w.save()
  for(const mode of ['normal','mark','dismiss']){
    w.load(fork)
    if(mode==='mark')send(w,mark)
    if(mode==='dismiss')send(w,untrack)
    send(w,{type:'talk',id:'town.yang',choice:'what'},18)
    send(w,use,18)
    related(w,mode==='normal'?story:undefined,mode==='normal'?'town.he':mode==='mark'?mark.id:null)
    restore(w)
    if(mode==='normal'){
      send(w,untrack)
      related(w)
    }
  }
})

test('tracking / an author guide can advance and finish after a personal mark, leaving the personal pin alone',t=>{
  const w=start(t,undefined,compile(loadSources('workshop'),'workshop'))
  send(w,{type:'action',id:'roam.rest'})
  const first=objectives(w)[0],id=first.target!
  assert.equal(first.kind,'guide')
  assert.deepEqual(first.steps?.map(v=>v.status),['current','pending'])
  related(w,first.id,id)
  const slots=w.defs.get(id)!.seat!.slots
  const seat=w.seats.resolve(id+'.'+slots[Math.floor(slots.length/2)].id)!
  const p=vadd(seat.p,forward(seat.yaw),1.22)
  for(let i=0;i<330&&plane(w.actor.p,p)>.2;i++){
    w.request({type:'look',yaw:look(w.actor.p,p),pitch:0})
    send(w,{type:'move',forward:Math.min(1,plane(w.actor.p,p)),right:0},4)
  }
  send(w,{type:'move',forward:0,right:0},30)
  send(w,{type:'pin',p:w.position(w.def.spawn)})
  related(w,undefined,'navigation.pin')
  send(w,track(first.id))
  send(w,{type:'sit',id},300)
  const second=objectives(w)[0]
  assert.equal(second.target,undefined)
  assert.deepEqual(second.steps?.map(v=>v.status),['done','current'])
  related(w,first.id,'navigation.pin')
  send(w,{type:'stand'},240)
  related(w,undefined,'navigation.pin')
  assert.deepEqual(objectives(w),[])
})

test('tracking / a real timed court challenge counts made shots, does not use wall time and cannot remain tracked after completion',t=>{
  const w=start(t)
  send(w,{type:'travel',id:'arena.point.court'},8)
  send(w,{type:'action',id:'sport.sprint'})
  send(w,track('sport.sprint'))
  for(let i=0;i<5;i++){
    w.advance(45)
    const row=objectives(w)[0]
    assert.equal(row.kind,'basketball')
    assert.equal(row.target,undefined)
    assert.deepEqual(row.progress,{current:i,total:5})
    const left=Math.ceil(60-(w.state.tick-w.state.challenge!.start)/HZ)
    assert.equal(row.detail,'还剩 '+left+' 秒')
    send(w,{type:'throw',charge:w.shot(.6,true)!.sweet},220)
  }
  related(w)
  assert.deepEqual(objectives(w),[])
  assert(w.events.since(0,{type:'activity.completed',subject:'sport.sprint'}).events.length)
})

test('tracking / a real rally accepts a namespaced venue and not another match',t=>{
  const w=start(t)
  send(w,{type:'badminton',op:'start'})
  const first=objectives(w)[0]
  assert.equal(first.id,'badminton:'+w.state.badminton!.venue)
  assert.equal(first.goal,'轮到你发球')
  assert.equal(first.target,undefined)
  send(w,track(first.id))
  related(w,first.id)
  assert(w.run(track('badminton:other')).some(e=>e.type==='command.rejected'))
  send(w,{type:'swing',shot:'clear'},19)
  assert.equal(objectives(w)[0].stage,'flight')
  restore(w)
  send(w,{type:'badminton',op:'end'})
  related(w)
  assert.deepEqual(objectives(w),[])
})

test('tracking / a timed delivery changes target with the hands and automatically expires on its simulation tick',t=>{
  const sources=loadSources('workshop')
  const pack=sources.find(f=>f.file.endsWith('workshop.move.json'))!.data as Pack
  const challenge=pack.actions![0]
  challenge.timeLimit=2
  const w=start(t,undefined,compile(sources,'workshop'))
  send(w,{type:'visit',p:[0,.13,-5.79],yaw:Math.PI,pitch:-.5},28)
  send(w,{type:'action',id:challenge.id})
  related(w,challenge.id,'workshop.bench')
  const first=objectives(w)[0]
  assert.equal(first.stage,'collect')
  assert.equal(first.target,'workshop.bench')
  send(w,{type:'grab',id:'workshop.bench'})
  const held=objectives(w)[0]
  assert.equal(held.stage,'place')
  assert.equal(held.target,'workshop.drop')
  related(w,challenge.id,held.target)
  restore(w)
  w.advance(2*HZ-2)
  assert.equal(objectives(w)[0].detail,'还剩 1 秒')
  const final=w.step()
  assert.equal(final.find(e=>e.type==='navigation.untracked')?.data?.reason,'expired')
  related(w)
  assert.deepEqual(objectives(w),[])
  assert.equal(w.actor.held,'workshop.bench')
})

test('tracking / passive observation is not an assignment but an invited court lesson is trackable',t=>{
  const w=start(t)
  const host=w.society.mentors[0],coach=host.resident.courtMentor!,ball=host.resident.returnItem!
  send(w,{type:'travel',id:'arena.point.court'},7)
  const p=w.position(ball)
  send(w,{type:'visit',p:[p[0]+1,.1,p[2]],yaw:Math.PI/2,pitch:-.45},20)
  send(w,{type:'grab',id:ball})
  assert.equal(w.state.social?.coaching?.why,'pickup')
  assert.deepEqual(objectives(w),[])
  assert(w.run(track(coach.practice)).some(f=>f.type==='command.rejected'))
  send(w,{type:'look',yaw:look(w.actor.p,host.p),pitch:.06})
  send(w,{type:'move',forward:1,right:0})
  for(let i=0;i<4*HZ&&plane(w.actor.p,host.p)>=2.42;i++)w.step()
  send(w,{type:'move',forward:0,right:0},21)
  send(w,{type:'talk',id:host.id})
  assert.equal(w.state.social?.coaching?.why,'asked')
  assert.equal(objectives(w)[0].kind,'basketball')
  send(w,track(coach.practice))
  related(w,coach.practice)
  restore(w)
  send(w,{type:'cancel'})
  related(w)
  assert.deepEqual(objectives(w),[])
})

test('tracking / a paused optional conversation at a game host can continue without accepting a game or leaking the ending',t=>{
  const w=start(t,'dorm')
  const chat={type:'talk',id:'town.lin',choice:'chat'} as const
  send(w,chat,18)
  assert.deepEqual(objectives(w),[])
  send(w,use,18)
  const scene='story.spare'
  related(w,scene)
  send(w,{type:'cancel'},18)
  restore(w)
  const row=objectives(w)[0]
  assert.match(row.detail!,/组队邀请/)
  assert.equal(row.target,'town.lin')
  assert.doesNotMatch(JSON.stringify(row),/新手|椅子|伞/)
  send(w,{type:'talk',id:'town.lin'},18)
  send(w,chat,18);send(w,use,18)
  send(w,use,18);send(w,use,18)
  send(w,{type:'talk',id:'town.lin',choice:'kind'},18)
  assert(w.state.social!.journal!.chapters[scene].receipt)
  related(w)
  assert.deepEqual(objectives(w),[])
})

test('tracking / one stable 3v3 mission from handoff through cover to a real scored finish, no route through a pillar',t=>{
  const sources=loadSources('campus')
  const pack=sources.find(f=>f.file.endsWith('campus.people.json'))!.data as Pack
  const game=pack.actions!.find(a=>a.scrimmage)!,g=game.scrimmage!
  g.points=1
  const w=start(t,'dorm',compile(sources,'campus'))
  const report=()=>{
    const rows=objectives(w)
    assert.equal(rows.length,1)
    assert.equal(rows[0].id,game.id)
    assert.equal(rows[0].kind,'scrimmage')
    assert.match(rows[0].detail!,/3 对 3/)
    return rows[0]
  }
  send(w,use)
  assert.deepEqual(objectives(w),[])
  send(w,{type:'talk',id:g.host,choice:'extra'})
  assert.equal(report().target,g.host)
  send(w,track(game.id))
  related(w,game.id)
  assert.equal(report().stage,'receive')
  for(let i=0;i<5*HZ&&w.state.social!.intro?.handoff;i++)w.step()
  assert.equal(report().stage,'follow')
  assert.equal(report().target,game.at)
  for(let i=0;i<128;i++){
    const goal=w.society.objective()!
    if(goal.phase==='signal')break
    const cover=goal.phase==='cover'
    if(cover)assert.equal(report().target,undefined)
    send(w,{type:'look',yaw:look(w.actor.p,cover?g.nodes[6]:goal.target),pitch:.12})
    send(w,{type:'move',forward:cover?.48:.73,right:0},5)
  }
  send(w,{type:'move',forward:0,right:0},22)
  assert.equal(report().stage,'signal')
  assert.equal(report().target,undefined)
  send(w,{type:'look',yaw:look(w.actor.p,g.nodes[21]),pitch:0})
  send(w,use)
  assert.equal(report().stage,'assemble')
  restore(w)
  for(let i=0;i<18*HZ&&!w.state.social!.match;i++)w.step()
  const startRow=report()
  assert.equal(startRow.stage,'play')
  assert.equal(startRow.target,undefined)
  assert.deepEqual(startRow.progress,{current:0,total:1})
  related(w,game.id)
  restore(w)
  for(let i=0;i<g.seconds*HZ&&!w.state.social!.result;i++)w.step()
  const result=w.state.social!.result!
  assert.equal(result.reason,'completed')
  assert.equal(Math.max(...result.score),1)
  related(w)
  assert.deepEqual(objectives(w),[])
})

test('tracking / a personal mark or pin and a tracked meal survive an activity-page visit, receipt and reload',t=>{
  for(const pin of [false,true]){
    const w=start(t,'supper')
    send(w,use,62)
    assert.equal(w.actor.destination,'town.he')
    assert.equal(w.personalDestination,null)
    const own=pin?'navigation.pin':mark.id
    send(w,pin?{type:'pin',p:w.position(mark.id)}:mark)
    send(w,track(lunch))
    related(w,lunch,own)
    assert.equal(w.personalDestination,own)
    const cause=w.save().transient!.causes!.navigation
    // The same command the activities screen issues for "前往".
    send(w,{type:'action',id:lunch},23)
    assert.equal(w.society.errands.target()?.id,'town.he')
    related(w,lunch,own)
    assert.equal(w.personalDestination,own)
    restore(w)
    send(w,use,8)
    assert.equal(objectives(w)[0].stage,'handoff')
    assert.equal(w.personalDestination,own)
    w.advance(124)
    assert(w.society.errands.book!.jobs[lunch].receipt)
    related(w,undefined,own)
    assert.equal(w.personalDestination,own)
    assert.equal(w.save().transient!.causes!.navigation,cause)
    assert.deepEqual(objectives(w),[])
    restore(w)
    assert.equal(w.personalDestination,own)
    send(w,{type:'unmark'})
    assert.equal(w.personalDestination,null)
  }
})

test('tracking / an expired challenge copied back into a later save cannot resurrect the tracked row',t=>{
  const sources=loadSources('workshop')
  const pack=sources.find(f=>f.file.endsWith('workshop.move.json'))!.data as Pack
  const a=pack.actions![0]
  a.timeLimit=.5
  const w=start(t,undefined,compile(sources,'workshop'))
  send(w,{type:'action',id:a.id})
  const active=w.save(),alreadyCounted=w.save()
  alreadyCounted.state.challenge!.count=1
  assert.throws(()=>w.load(alreadyCounted),/invalid-mission/)
  w.advance(HZ)
  related(w)
  const expired=w.save()
  expired.state.challenge=active.state.challenge
  expired.state.mission=active.state.mission
  assert.throws(()=>w.load(expired),/invalid-mission/)
  related(w)
})

test('tracking / authored holding guards use the actual dropped item before a remote waypoint',t=>{
  const sources=loadSources('workshop')
  const pack=sources.find(f=>f.file.endsWith('workshop.move.json'))!.data as Pack
  const id='test.guard',item='workshop.ball',target='workshop.drop'
  pack.actions!.push({id,title:'带球到场',description:'带球到标线内',icon:'ball',
    steps:[{label:'把球带到寄放区',guide:target,holding:item,on:{type:'zone.entered',subject:'player',target}}]})
  const w=start(t,undefined,compile(sources,'workshop'))
  const pos=w.position(item)
  send(w,{type:'visit',p:[pos[0],.13,pos[2]+1.04],yaw:0,pitch:-.52},20)
  send(w,{type:'action',id})
  assert.equal(objectives(w)[0].target,item)
  send(w,{type:'grab',id:item},56)
  assert.equal(objectives(w)[0].target,target)
  send(w,{type:'drop'},51)
  const lost=objectives(w)[0]
  assert.equal(lost.target,item)
  assert.deepEqual(lost.progress,{current:0,total:1})
  restore(w)
})

test('tracking / a guarded route follows the meal, then its actual carrier, then the objective once correctly loaded',t=>{
  const sources=loadSources('campus')
  const item='errand.supper',cart='fleet.cart',bike='fleet.blue',guide='errand.steps',target='zone.plaza'
  const pack:Pack={
    schema:1,id:'guard',map:'campus',title:'同一份晚饭',entities:[],
    requires:[...new Set([item,cart,bike,guide,target].map(id=>campus.index[id].pack))],
    actions:[cart,bike].map(vehicle=>({id:'guard.'+vehicle,title:'带饭',description:'到广场交接',icon:'box',
      steps:[{label:'带着晚饭到广场',guide,inBasket:{vehicle,item},on:{type:'zone.entered',subject:'player',target}}]}))
  }
  sources.push({file:'guard.json',data:pack})
  const w=start(t,'supper',compile(sources,'campus'))
  send(w,use,62)
  send(w,{type:'action',id:'guard.'+cart})
  const goal=()=>objectives(w)[0]
  assert.equal(goal().stage,'load')
  assert.equal(goal().target,cart)
  send(w,{type:'summon',id:cart},32)
  const rim=basketPoint(w.defs.get(cart)!.ride!,w.state.vehicles[cart],w.position(cart),.18)
  send(w,{type:'look',yaw:look(w.actor.p,rim),pitch:-.52},135)
  send(w,use,95)
  assert.deepEqual(w.basketContents(cart),[item])
  assert.equal(goal().target,guide)
  send(w,{type:'action',id:'guard.'+bike})
  assert.equal(goal().stage,'retrieve')
  assert.equal(goal().target,cart)
  assert.deepEqual(goal().progress,{current:0,total:1})
  restore(w)
  assert.equal(goal().target,cart)
})
