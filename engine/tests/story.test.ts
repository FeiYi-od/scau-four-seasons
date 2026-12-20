// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Pack} from '../src/content/schema'
import {dist,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd,Save} from '../src/kernel/protocol'
import {validateSave} from '../src/kernel/restore'
import {World} from '../src/kernel/world'
import {beforeStories,compileTen} from './fixtures/portrait'

await ready()
const campus=compile(loadSources('campus'),'campus')
const story='story.downstairs',lead='town.yang',roommate='town.he'
const action={type:'action',id:story} as const,use={type:'use'} as const
const chapter=(w:World)=>w.society.stories.journal?.chapters[story]
const speaker=(w:World)=>w.state.social?.reply?.story?.page
const save=(w:World):Save=>JSON.parse(JSON.stringify(w.save()))
function play(w:World,c:Cmd,n=18){
  const denied=w.run(c).find(f=>f.type==='command.rejected')
  assert(!denied,JSON.stringify({c,reason:denied?.data,t:w.state.tick}))
  w.advance(n)
}
function choose(w:World,choice:string){
  play(w,{type:'talk',id:w.state.social!.reply!.id,choice})
}
function start(t:TestContext){
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'stairs')
  w.advance(25)
  assert.equal(speaker(w),'waiting')
  assert(!w.society.stories.journal)
  assert.equal(w.society.dialogue?.voice,null)
  return w
}
function finish(w:World,ending:string){
  assert.equal(chapter(w)?.page,ending)
  assert.equal(chapter(w)?.finished,undefined)
  // play() advances 18 more ticks after the command starts the bend.
  const half=()=>w.physics.object(lead).collider(0).halfHeight()
  const standing=half()
  play(w,action)
  assert.equal(speaker(w),ending)
  const receipt=chapter(w)!.receipt
  assert(receipt)
  assert.equal(w.events.since(0,{type:'story.completed'}).events.length,1)
  if(ending==='quietEnd'){
    const bending=half()
    assert(w.state.social!.people[lead].lace,'gesture did not start')
    assert(bending<standing)
    w.advance(93)
    const atShoe=half()
    assert(atShoe<bending-.32)
    const frame=save(w)
    w.advance(160)
    assert(Math.abs(half()-standing)<.002)
    w.load(frame)
    assert(Math.abs(atShoe-half())<.001)
    const bad=structuredClone(frame)
    bad.state.social!.people[lead].lace!.cause--
    assert.throws(()=>w.load(bad),/invalid-community/)
  }
  const memory=w.society.stories.scenes.get(story)!.story.pages.find(p=>p.id===ending)!.memory!
  w.load(save(w))
  assert.equal(w.society.stories.describe(story)?.stage,'done')
  play(w,use)
  assert(!w.state.social?.reply)
  play(w,use)
  assert.equal(w.society.stories.note()?.label,memory[0])
  assert.equal(chapter(w)?.receipt,receipt)
  w.load(save(w))
  play(w,{type:'travel',id:w.society.stories.scenes.get(story)!.story.cast[1].at})
  play(w,{type:'talk',id:roommate})
  assert.equal(w.society.stories.note()?.label,memory[1])
  assert.equal(w.events.since(receipt,{type:'story.completed'}).events.length,0)
  w.load(save(w))
}
function follow(w:World,pause:boolean){
  let sequence=w.events.seq
  const cues:unknown[]=[]
  const collect=()=>{
    cues.push(...w.events.since(sequence,{type:'story.spoken'}).events.map(e=>e.data?.text))
    sequence=w.events.seq
  }
  let distance=0,last=[...w.position(lead)] as ReturnType<World['position']>
  const journey=()=>chapter(w)!.journey!
  for(let i=0;i<660&&journey().arrived===undefined;i++){
    if(i===125&&pause){
      assert(journey().wait)
      assert(w.state.social!.people[lead].lace,'the companion should pause by the lane')
      collect()
      w.load(save(w))
      play(w,{type:'travel',id:'arena.point.plaza'})
      w.advance(105)
      collect()
      w.load(save(w))
      assert(plane(w.actor.p,w.position(lead))>300)
      play(w,action)
      assert(plane(w.actor.p,w.position(lead))<2.5)
    }
    const d=plane(w.actor.p,w.position(lead))
    const step=pause&&i>77&&i<168?0:d>1.61?Math.min(1,(d-1.38)*1.19):0
    w.request({type:'look',yaw:look(w.actor.p,w.position(lead)),pitch:-.08})
    w.request({type:'move',forward:step,right:0})
    w.advance(6)
    const p=w.position(lead)
    distance+=plane(p,last)
    assert(plane(p,last)<.3,'guide teleported')
    last=p
    if(i%43===0)validateSave(w,save(w))
    if(i%21===0||i===207)collect()
    if(i===207)w.load(save(w))
  }
  play(w,{type:'move',forward:0,right:0},45)
  assert(journey().arrived,'never reached Tai 9')
  assert(distance>61&&distance<70,String(distance))
  const walk=w.society.stories.scenes.get(story)!.story.walk!
  collect()
  for(const {text} of walk.lines)assert.equal(cues.filter(x=>x===text).length,1)
  if(pause){assert(cues.includes(walk.wait));assert(cues.includes(walk.back))}
  assert.equal(journey().line,walk.lines.length)
  assert(dist(w.position(lead),walk.path.at(-1)!)<.33)
  w.load(save(w))
  if(!speaker(w))play(w,use)
  assert.equal(speaker(w),'corner')
}

test('stories / the player can pause the conversation, insist on another destination, and deliver a different memory',t=>{
  const w=start(t)
  assert(w.society.stories.continues())
  assert(!w.society.stories.continues('check'))
  play(w,use)
  assert.equal(speaker(w),'where')
  play(w,{type:'cancel'})
  assert(!speaker(w))
  w.load(save(w))
  play(w,use)
  assert.equal(speaker(w),'where')
  choose(w,'what')
  assert.equal(speaker(w),'two')
  play(w,use)
  assert.equal(w.actor.destination,roommate)
  assert(!chapter(w)?.journey)
  play(w,action)
  assert.equal(speaker(w),'early')
  play(w,use)
  w.load(save(w))
  play(w,use)
  assert.equal(speaker(w),'tell')
  play(w,use)
  finish(w,'earlyEnd')
})
for(const pause of [false,true])test('stories / '+(pause?'leave and rejoin':'side by side')+' on the real lane, exchange clues and return',t=>{
  const w=start(t)
  play(w,use)
  play(w,use)
  follow(w,pause)
  choose(w,pause?'keep':'tease')
  play(w,action)
  assert.equal(speaker(w),pause?'secret':'laces')
  play(w,use)
  assert.equal(speaker(w),'truth')
  play(w,use)
  assert.equal(speaker(w),'answer')
  choose(w,pause?'quiet':'say')
  finish(w,pause?'quietEnd':'knotEnd')
})
test('stories / forged answers, shortcuts and fabricated route positions cannot overwrite a live story',t=>{
  const w=start(t)
  const refused=w.run({type:'talk',id:lead,choice:'quiet'})
  assert(refused.some(e=>e.type==='command.rejected'))
  assert(!chapter(w))
  play(w,use);play(w,use);w.advance(120)
  const before=save(w)
  for(const edit of [
    (s:Save)=>{s.state.social!.journal!.chapters[story].history[0].choice='check'},
    (s:Save)=>{s.state.social!.journal!.chapters[story].journey!.arrived=s.state.tick},
    (s:Save)=>{s.state.social!.people[lead].p=[10,10,10]},
    (s:Save)=>{s.state.social!.journal!.chapters[story].journey!.next=6}
  ]){
    const candidate=structuredClone(before)
    edit(candidate)
    assert.throws(()=>w.load(candidate),/invalid-community/)
    assert.deepEqual(save(w),before)
  }
})
test('stories / a real pre-story scrimmage handoff and an outstanding delivery resume with no invented participants',t=>{
  const prior=compileTen(beforeStories().sources)
  assert.notEqual(prior.compatibility,campus.compatibility)
  const w=new World(campus)
  t.after(()=>w.dispose())
  for(const key of ['dorm','supper']){
    const old=new World(prior)
    t.after(()=>old.dispose())
    enterWorld(old,key)
    old.advance(32)
    play(old,use,14)
    if(key==='dorm')play(old,use,8)
    else old.advance(48)
    const original=save(old)
    assert(!original.state.social!.people['town.bo'])
    assert.equal(w.resume(original),'upgrade')
    assert.deepEqual(save(old),original)
    assert.equal(w.state.tick,old.state.tick)
    if(key==='dorm'){
      assert(w.state.social?.intro?.handoff)
      assert.deepEqual(w.state.social?.intro,old.state.social?.intro)
      assert.equal(w.state.social?.transit?.members['town.shi'].active,false)
    }else{
      assert.equal(w.actor.held,'errand.supper')
      assert.deepEqual(w.society.errands.book,old.society.errands.book)
    }
    for(const id of ['town.bo','town.shi']){
      assert(!w.society.active(id))
      assert(w.state.social!.people[id])
      assert(save(w).objects[id+'.soft.8'])
    }
    const bad=structuredClone(original)
    bad.state.social!.people[lead].p=[3,0,4]
    assert.throws(()=>w.resume(bad),/invalid-community/)
    w.load(save(w))
  }
})
test('stories / authors get a compile error for a dialogue cycle or mismatched on-foot rendezvous',()=>{
  const sources=loadSources('campus')
  const pack=sources.find(p=>p.file==='content/packs/campus.story.json')!.data as Pack
  const s=pack.actions![0].story!
  s.pages[0].answers![0].next=s.pages[0].id
  s.walk!.path[0]=[0,0,0]
  assert.throws(()=>compile(sources,'campus'),(e:any)=>['story-loop','story-walk'].every(code=>e.issues?.some((v:any)=>v.code===code)))
})

test('stories / a host can explain the empty slot, remember the answer and still let the visitor choose either team size',t=>{
  for(const extra of [false,true]){
    const w=new World(campus)
    t.after(()=>w.dispose())
    const scene='story.spare',round='town.round',host='town.lin'
    const chat=()=>choose(w,'chat')
    const topic=()=>w.society.stories.journal?.chapters[scene]
    assert(w.run({type:'action',id:scene}).some(f=>f.type==='command.rejected'))
    enterWorld(w,'dorm')
    w.advance(33)
    const initial=w.actor.p
    assert.equal(w.society.dialogue?.other?.choice,'chat')
    chat()
    assert.equal(speaker(w),'bag')
    assert(!topic())
    w.advance(780)
    assert.equal(speaker(w),'bag')
    if(extra)choose(w,'who')
    else{
      play(w,use)
      assert.equal(speaker(w),'rice')
      play(w,{type:'cancel'})
      w.load(save(w))
      play(w,{type:'talk',id:host})
      assert.equal(w.society.dialogue?.other?.label,'接着说？')
      chat()
      assert.equal(speaker(w),'rice')
      play(w,use)
    }
    assert.equal(speaker(w),'umbrella')
    if(extra)choose(w,'short')
    else{play(w,use);play(w,use)}
    assert.equal(speaker(w),'enough')
    choose(w,extra?'rookie':'kind')
    assert.equal(speaker(w),extra?'new':'chair')
    assert(topic()?.receipt)
    assert(!save(w).state.social!.intro&&!w.state.challenge)
    assert(w.society.stories.topic(round)?.recall)
    assert(plane(w.actor.p,initial)<.02)
    w.load(save(w))
    if(extra){
      play(w,{type:'cancel'})
      play(w,{type:'talk',id:host})
      assert(w.society.dialogue?.text.includes(w.society.stories.topic(round)!.recall!))
    }
    play(w,use)
    assert.equal(w.society.dialogue?.page,'brief')
    if(extra)choose(w,'extra')
    else play(w,use)
    assert.equal(!!w.state.social?.intro?.extra,extra)
    assert(w.state.social?.intro?.handoff)
    w.load(save(w))
  }
})
