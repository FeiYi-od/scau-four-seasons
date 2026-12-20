// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import type {Cmd,Save} from '../src/kernel/protocol'
import {validateSave} from '../src/kernel/restore'
import {World} from '../src/kernel/world'

await ready()
const campus=compile(loadSources('campus'),'campus')
const use={type:'use'} as const,stop={type:'cancel'} as const
const qiao='town.qiao',wen='town.wen',ning='town.ning',he='town.he'
const sketch={type:'action',id:'errand.reflection'} as const
const lunch={type:'action',id:'errand.lunch'} as const
const read=(w:World)=>w.society.dialogue!
const save=(w:World):Save=>JSON.parse(JSON.stringify(w.save()))
function input(w:World,cmd:Cmd,wait=5){
  const events=w.run(cmd)
  assert(!events.some(f=>f.type==='command.rejected'),JSON.stringify([cmd,events]))
  w.advance(wait)
  return events
}
function start(t:TestContext,spawn='portrait'){
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,spawn);w.advance(28)
  return w
}
function choose(w:World,choice?:string){
  const id=read(w).id
  return input(w,{type:'talk',id,choice})
}
const more=(w:World)=>choose(w,read(w).other!.choice)
const reload=(w:World)=>{
  const before=w.society.inspect()
  w.load(save(w))
  assert.deepEqual(w.society.inspect(),before)
}
function corrupt(w:World,mutate:(s:NonNullable<Save['state']['social']>)=>void){
  const data=save(w)
  mutate(data.state.social!)
  assert.throws(()=>validateSave(w,data),/invalid-community/)
}

test('conversation / a spoken question carries a choice between two people, without booking the photo errand',t=>{
  for(const [pick,later] of [['keep','six'],['shy','left']]){
    const w=start(t)
    input(w,use)
    assert.equal(read(w).id,qiao)
    assert.equal(read(w).other?.choice,'ask.model')
    assert(!read(w).offer)
    reload(w)
    const before=w.state.social!.reply!.cause
    const events=more(w),asked=events.find(f=>f.type==='resident.asked')!
    assert.equal(asked.cause,before)
    assert.equal(asked.data?.topic,'model')
    assert.equal(events.find(f=>f.type==='resident.replied')!.cause,asked.id)
    assert.equal(read(w).voice,null)
    assert.equal(read(w).aside?.step,'reply')
    w.advance(540)
    reload(w)
    assert(!w.state.social!.contacts)
    input(w,use)
    assert.equal(read(w).aside?.choice,'ask')
    reload(w)
    input(w,sketch,23)
    assert.equal(read(w).id,wen)
    assert.equal(read(w).other?.choice,'ask.sketch')
    assert.match(read(w).text,/东岸/)
    assert(!read(w).text.includes('乔一'))
    more(w)
    assert.equal(read(w).accept?.choice,'keep')
    assert.equal(read(w).other?.choice,'shy')
    assert(!read(w).offer)
    reload(w)
    choose(w,pick)
    assert.equal(read(w).offer,sketch.id)
    assert.equal(read(w).aside?.choice,pick)
    assert(!w.society.errands.book)
    const mem=w.state.social!.contacts!
    assert.deepEqual(mem.map(v=>[v.who,v.choice]),[[qiao,'ask'],[wen,pick]])
    corrupt(w,s=>{s.contacts![1].choice='fake'})
    corrupt(w,s=>{s.contacts!.reverse()})
    corrupt(w,s=>{s.contacts!.shift()})
    corrupt(w,s=>{s.contacts!.push(s.contacts![0])})
    corrupt(w,s=>{s.contacts![0].cause--})
    corrupt(w,s=>{s.reply!.aside!.step='reply'})
    reload(w)
    input(w,stop)
    input(w,{type:'travel',id:'district.poyang.south'},19)
    input(w,use)
    assert.equal(read(w).aside?.topic,later)
    assert(!w.actor.destination&&!w.actor.held&&!w.state.challenge)
    more(w)
    assert.match(read(w).text,pick==='keep'?/单词书/:/胶带/)
    choose(w)
    reload(w)
    assert.equal(w.state.social!.contacts!.length,3)
  }
})

test('conversation / no answer on a stale or foreign prompt, no hearsay after cancel, departure or reload',t=>{
  const w=start(t)
  input(w,use)
  for(const [id,choice] of [[qiao,'ask.six'],[wen,'ask.model'],[qiao,'foreign']]){
    assert(w.run({type:'talk',id,choice}).some(f=>f.type==='command.rejected'))
    assert.equal(read(w).aside?.step,'open')
  }
  more(w)
  corrupt(w,s=>{s.reply!.aside!.topic='six'})
  corrupt(w,s=>{s.reply!.aside!.resume=true})
  input(w,stop)
  assert(!w.society.dialogue&&!w.state.social!.contacts)
  input(w,sketch,25)
  assert.equal(read(w).other?.choice,'ask.blank')
  more(w)
  input(w,{type:'travel',id:'district.poyang.south'},20)
  assert(!w.society.dialogue&&!w.state.social!.contacts)
  reload(w)
  input(w,sketch,18)
  input(w,use)
  assert.equal(w.society.errands.book?.jobs[sketch.id].stage,'frame')
  assert(!w.state.social!.contacts)
})

test('conversation / rain, night and daylight select on greeting only, not again on every rendered frame',t=>{
  const w=start(t)
  input(w,{type:'time',hour:22})
  input(w,use)
  assert.equal(read(w).other?.choice,'ask.night')
  const text=read(w).text
  input(w,{type:'weather',mode:'rain',seconds:0})
  input(w,{type:'time',hour:8})
  assert.equal(read(w).text,text)
  reload(w)
  input(w,stop)
  input(w,use)
  assert.equal(read(w).other?.choice,'ask.rain')
  more(w)
  input(w,use)
  assert.equal(read(w).aside?.choice,'stop')
  input(w,use)
  assert.notEqual(read(w).aside?.topic,'rain')
  reload(w)
})

test('conversation / only explicitly accepting the offer releases the meal. Both people move on after delivery',t=>{
  const w=start(t,'supper')
  assert.equal(read(w).other?.choice,'ask.gate')
  more(w)
  assert(!read(w).offer)
  input(w,use)
  assert.equal(read(w).id,ning)
  assert.equal(read(w).offer,lunch.id)
  assert(!w.actor.held&&!w.society.errands.book)
  reload(w)
  input(w,use,59)
  assert.equal(w.actor.held,'errand.supper')
  input(w,lunch,24)
  input(w,use,8)
  for(let i=0;i<360&&w.society.errands.exchange;i++)w.step()
  assert.equal(w.state.social!.errands!.jobs[lunch.id].stage,'done')
  assert(!w.society.errands.exchange)
  assert.equal(w.events.since(0,{type:'errand.completed'}).events.length,1)
  assert.equal(w.events.since(0,{type:'errand.accepted'}).events.length,1)
  const received=w.state.social!.errands!.jobs[lunch.id].receipt
  input(w,{type:'talk',id:he})
  assert.equal(read(w).other?.choice,'ask.sign')
  more(w);more(w)
  assert(!read(w).offer)
  reload(w)
  input(w,lunch,25)
  if(read(w)?.aside?.topic!=='photo')input(w,{type:'talk',id:ning})
  assert.equal(read(w).aside?.topic,'photo')
  assert(!read(w).offer)
  more(w);more(w)
  assert(!w.events.since(0).events.some(f=>f.type==='errand.accepted'||f.type==='errand.completed'))
  assert.equal(w.state.social!.errands!.jobs[lunch.id].receipt,received)
  assert(!w.actor.held)
  reload(w)
})

test('conversation / data-only authors get diagnostics for cycles, dangling answers, wrong jobs and typoed slots',()=>{
  const row={id:'campus.person',name:'嘉嘉',p:[0,.01,0],resident:{outfit:'court',lines:['同学？'],
    asides:[{id:'bus',ask:'等车？',reply:'你也去西园？',answers:[{id:'yes',label:'嗯。',reply:'一块儿。'}]}]}}
  const make=(when:object)=>{
    const at='campus.start',book={schema:1,map:'park',id:'campus',title:'小路',spawn:at,entities:[
      {id:at,name:'起点',p:[0,.01,-2],anchor:{travel:true,target:[0,1.42,0]}},
      {id:'campus.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[10,.2,10]}},
      {...row,resident:{...row.resident,asides:[{...row.resident.asides[0],when}]}}
    ]}
    return compile([{file:'park.json',data:book}],'park')
  }
  assert.doesNotThrow(()=>make({time:'day'}))
  assert.throws(()=>make({line:1}),/aside-question/)
  assert.throws(()=>make({heard:{who:row.id,topic:'bus'}}),/aside-loop/)
  assert.throws(()=>make({heard:{who:row.id,topic:'next'}}),/aside-memory/)
  assert.throws(()=>make({before:'campus.floor'}),/aside-job/)
})
