// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {HZ,type Cmd,type Save} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {objectives} from '../src/systems/objectives'

await ready()
const campus=compile(loadSources('campus'),'campus')
const story='story.downstairs',round='town.round',spare='story.spare'
const meal={type:'action',id:'errand.lunch'} as const,tour={type:'action',id:story} as const
const use={type:'use'} as const,stop={type:'cancel'} as const
const social=(w:World)=>w.state.social!
const menu=(w:World)=>w.society.dialogue!
const save=(w:World):Save=>JSON.parse(JSON.stringify(w.save()))
function start(t:TestContext,entry:string){
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,entry)
  w.advance(32)
  return w
}
function play(w:World,c:Cmd,wait=12){
  const facts=w.run(c)
  assert(!facts.some(f=>f.type==='command.rejected'),JSON.stringify([c,facts]))
  w.advance(wait)
}
const choose=(w:World,choice:string)=>play(w,{type:'talk',id:menu(w).id,choice})
const branch=(w:World)=>social(w).reply?.story?.variant
const revisit=(w:World)=>{
  const a=menu(w)
  w.load(save(w))
  assert.deepEqual(menu(w),a)
}
function delivery(w:World){
  if(menu(w)?.id!=='town.ning')play(w,meal)
  play(w,use,65)
  assert.equal(w.actor.held,'errand.supper')
  play(w,meal,23)
  play(w,use,6)
  for(let i=0;i<HZ*4&&social(w).errands?.exchange;i++)w.step()
  assert.equal(social(w).errands!.jobs[meal.id].stage,'done')
  assert.equal(social(w).errands!.note?.who,'town.he')
}

test('connected stories / a signed delivery creates a lead, not a new mission. The player can resolve it in person',t=>{
  const w=start(t,'supper')
  const mark='district.qilin37.entry'
  play(w,{type:'mark',id:mark})
  assert.deepEqual(w.society.stories.leads(),[])
  delivery(w)
  assert.equal(w.actor.destination,mark)
  assert.equal(w.state.mission,undefined)
  const given=w.society.stories.leads()
  assert.deepEqual(given.map(v=>[v.id,v.at]),[[story,'story.alley']])
  given[0].at='invalid'
  assert.equal(w.society.stories.leads()[0].at,'story.alley')
  revisit(w)
  play(w,tour)
  assert.equal(branch(w),'delivered')
  const wrong=save(w)
  wrong.state.social!.reply!.story!.variant='called'
  assert.throws(()=>w.load(wrong),/invalid-community/)
  revisit(w)
  const answer=menu(w).answer
  play(w,use)
  const j=social(w).journal!.chapters[story]
  assert.equal(j.page,'found')
  assert.equal(j.history[0].variant,'delivered')
  assert.equal(objectives(w).find(v=>v.id===story)!.steps![0].label,answer)
  const fake=save(w)
  delete fake.state.social!.journal!.chapters[story].history[0].variant
  assert.throws(()=>w.load(fake),/invalid-community/)
  revisit(w)
  play(w,use)
  assert.equal(social(w).journal!.chapters[story].page,'foundEnd')
  assert(social(w).journal!.chapters[story].receipt)
  assert.deepEqual(w.society.stories.leads(),[])
  assert.equal(w.state.mission,undefined)
  assert.equal(w.actor.destination,mark)
  revisit(w)
})

test('connected stories / a visitor cannot claim a delivery in advance or explain a trip they never took',t=>{
  const w=start(t,'stairs')
  assert(!branch(w))
  assert(w.run({type:'talk',id:'town.yang',choice:'fed'}).some(f=>f.type==='command.rejected'))
  assert(!w.society.stories.journal)
  choose(w,'check')
  play(w,tour)
  assert.equal(menu(w).id,'town.he')
  play(w,use);play(w,use)
  choose(w,'direct')
  assert.equal(social(w).journal!.chapters[story].page,'pinEnd')
  play(w,use)
  delivery(w)
  const job=w.society.errands.offers.get(meal.id)!.errand
  assert.equal(social(w).errands!.note!.text,job.reactions![0].received)
  assert.deepEqual(w.society.stories.leads(),[])
  revisit(w)
})

test('connected stories / the scorekeeper can introduce the runner without requiring a match',t=>{
  const w=start(t,'dorm')
  choose(w,'chat')
  assert.equal(branch(w),undefined)
  play(w,use);play(w,stop)
  assert(!social(w).match&&!social(w).intro)
  assert.equal(w.society.stories.leads()[0].id,story)
  play(w,tour)
  assert.equal(branch(w),'called')
  choose(w,'bench')
  assert.equal(social(w).journal!.chapters[story].page,'absent')
  revisit(w)
  assert.equal(objectives(w).filter(v=>v.id===story||v.id===spare).length,2)
  assert(!social(w).match)
})

test('connected stories / hearing the runner first opens another path to a real substitution',t=>{
  const w=start(t,'stairs')
  play(w,use);play(w,stop)
  play(w,{type:'action',id:round},26)
  choose(w,'chat')
  assert.equal(branch(w),'runner')
  choose(w,'friend')
  assert.equal(social(w).journal!.chapters[spare].page,'friend')
  revisit(w)
  choose(w,'now')
  assert.equal(social(w).journal!.chapters[spare].page,'chair')
  assert(social(w).journal!.chapters[spare].receipt)
  assert(!social(w).intro)
  play(w,use)
  assert.equal(menu(w).page,'brief')
  assert(!menu(w).text.includes('{'))
  revisit(w)
  choose(w,'extra')
  assert(social(w).intro?.extra)
  assert(!social(w).intro?.relief,'a promise is not a free substitution before the opening round')
})

test('connected stories / variant-only edges still undergo graph and memory validation',()=>{
  const src=loadSources('campus')
  const pack=src.find(v=>v.file.endsWith('/campus.story.json'))!.data as Pack
  const p=pack.actions!.find(a=>a.id===story)!.story!.pages[0]
  p.variants![0].when={heard:{who:'town.ning',topic:'gate',choice:'not-an-answer'}}
  p.variants![0].answers![0].next=p.id
  assert.throws(()=>compile(src,'campus'),(e:any)=>{
    assert(e.issues.some((v:any)=>v.code==='story-variant'))
    assert(e.issues.some((v:any)=>v.code==='story-loop'))
    return true
  })
})
