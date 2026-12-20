// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {simulationKey} from '../src/content/compatibility'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {WorldDef} from '../src/content/schema'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {look} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd,Save} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'

await ready()
const base=compile(loadSources('campus'),'campus')
const stairs='story.downstairs',club='story.spare',yang='town.yang',qiao='town.qiao'
// Use actual archived phrases, but a deliberately new target edition and
// independently computed compatibility keys. No release keys in this fixture.
function edition(old:boolean):WorldDef{
  const def={...base,actions:structuredClone(base.actions),entities:base.entities.map(e=>e.id===qiao||e.id==='town.he'?structuredClone(e):e)}
  const scene=(id:string)=>def.actions.find(v=>v.id===id)!.story!
  const page=(id:string,key:string)=>scene(id).pages.find(p=>p.id===key)!
  if(old)for(const a of def.actions)for(const p of a.story?.pages??[])Reflect.deleteProperty(p,'variants')
  const start=page(stairs,'waiting'),where=page(stairs,'where'),chair=page(club,'chair')
  start.text=old?'同学，过来的路上见着个戴白发带的没？他说马上下楼。我热身都热了两遍了。':'刚刚见到阿禾了吗？'
  start.known!.text=old?'你给阿禾送过饭吧？他说马上下楼。你看我，左右脚各热了两轮了。':'你来送饭时，见过阿禾吧？'
  start.answers!.find(a=>a.id==='ask')!.label=old?'你俩约在哪儿？':'约在哪儿了？'
  where.text=old?'老地方啊。四年了，哪回不是从泰七这儿起跑。过两天就搬走了，想再跑一趟。':'泰七。就这儿啊。'
  scene(stairs).walk!.wait=old?'我系个鞋带。你慢慢来。':'等一下，我系鞋带。'
  chair.text=old?'嗯。要不然咱俩现在还一个叫“同学”，一个叫“喂”。我叫林澈。':'说好了，我也要打。'
  chair.ending=old?'门对门':'下局换你上'
  const night=def.entities.find(e=>e.id===qiao)!.resident!.asides!.find(a=>a.id==='night')!
  night.lead=old?'先别出声。你听得见蛙叫吗？':'嘘。你仔细听。'
  night.reply=old?'刚刚跟我妈打电话，她听见蛙叫，非说我这儿听着跟家里一模一样。':'我妈还以为我回家了。'
  const home=night.answers.find(v=>v.id==='home')!
  home.label=old?'想家啦？':'家里也有？'
  home.reply=old?'有一点。主要想跟她说，刚才我戴着耳机，叫的是她那边的蛙。':'我摘下耳机，原来是家里的蛙。'
  const he=def.entities.find(e=>e.id==='town.he')!.resident!
  const habit=he.asides!.find(v=>v.id==='habit')!
  if(old){
    delete habit.lead
    he.lines=['出了馆门就开始找车。后来才想起，我今天是跑过来的。','我俩约着跑步，光商量从哪儿出发，就够跑一圈了。','体育馆广场这地方，站久了，总有人问你是不是在等球场。']
  }else habit.lead='跑两步就想停下来买瓶酸奶。'
  def.version=def.compatibility=simulationKey(def)
  registerSurface(def,surfaceFor(base)!)
  return def
}
const old=edition(true),now=edition(false)
now.upgrades=[{from:[old.compatibility!]}]
function start(t:TestContext,at:string){
  const from=new World(old),to=new World(now)
  t.after(()=>{from.dispose();to.dispose()})
  enterWorld(from,at)
  from.advance(33)
  return {from,to}
}
function input(w:World,cmd:Cmd,ticks=12){
  const denied=w.run(cmd).find(e=>e.type==='command.rejected')
  assert(!denied,JSON.stringify(denied))
  w.advance(ticks)
}
const use={type:'use'} as const
const choose=(w:World,choice:string)=>input(w,{type:'talk',id:w.society.dialogue!.id,choice})
const snapshot=(w:World):Save=>JSON.parse(JSON.stringify(w.save()))
const facts=(s:Save)=>s.transient!.parents!
const fact=(s:Save,id:number)=>facts(s).find(v=>v.id===id)!.data!
function resume(from:World,to:World){
  const s=snapshot(from),before=structuredClone(s)
  assert.equal(to.resume(s),'upgrade')
  assert.deepEqual(s,before)
  const next=snapshot(to)
  assert.equal(next.seq,s.seq)
  assert.equal(next.state.tick,s.state.tick)
  assert.equal(to.events.since(0).events.length,0)
  const links=(v:Save)=>facts(v).map(({data,...e})=>({...e,data:data&&Object.fromEntries(
    Object.entries(data).filter(([k])=>!['text','label','ending'].includes(k)))}))
  assert.deepEqual(links(next),links(s))
  assert.equal(to.resume(next),'exact')
  return next
}

test('dialogue upgrades / the old label, active page and retained ancestors keep their own ids',t=>{
  const {from,to}=start(t,'stairs')
  resume(from,to)
  assert.equal(to.society.dialogue?.text,'刚刚见到阿禾了吗？')
  choose(from,'ask')
  const migrated=resume(from,to)
  const j=from.state.social!.journal!.chapters[stairs]
  assert.deepEqual(migrated.state.social!.journal,from.state.social!.journal)
  assert.equal(fact(migrated,j.history[0].cause).label,'约在哪儿了？')
  assert.equal(to.society.dialogue?.text,'泰七。就这儿啊。')
  assert.equal(facts(migrated).find(v=>v.data?.page==='waiting')!.data?.text,'刚刚见到阿禾了吗？')
  const unchanged=snapshot(to)
  // Exact save and presentation-only paths must not accept an earlier script.
  assert.throws(()=>to.load({...snapshot(from),version:now.version}),/invalid-community/)
  assert.throws(()=>to.resume({...snapshot(from),compatibility:now.compatibility}),/invalid-community/)
  for(const patch of [{label:'陪你跑到泰九'},{label:'你俩约在哪儿？ '},{speaker:'town.he'},{next:'two'},{choice:'check'}]){
    const bad=snapshot(from)
    Object.assign(fact(bad,j.history[0].cause),patch)
    assert.throws(()=>to.resume(bad),/invalid-community/)
    assert.deepEqual(snapshot(to),unchanged)
  }
  const swapped=snapshot(from)
  fact(swapped,swapped.state.social!.reply!.cause).text=facts(swapped).find(f=>f.data?.page==='waiting')!.data!.text
  assert.throws(()=>to.resume(swapped),/invalid-community/)
  assert.throws(()=>to.resume({...snapshot(from),compatibility:'0'.repeat(64)}),/incompatible-save/)
  choose(to,'run')
  assert(to.state.social!.journal!.chapters[stairs].journey)
})

test('dialogue upgrades / a delivered meal keeps its receipt and the old known page, with no new choice',t=>{
  const {from,to}=start(t,'supper')
  input(from,use,62)
  input(from,{type:'action',id:'errand.lunch'},24)
  input(from,use,140)
  const receipt=from.state.social!.errands!.jobs['errand.lunch'].receipt
  assert(receipt)
  input(from,{type:'action',id:stairs},28)
  assert.equal(from.state.social!.reply?.story?.page,'waiting')
  const m=resume(from,to)
  assert.equal(m.state.social!.errands!.jobs['errand.lunch'].receipt,receipt)
  assert.equal(fact(m,m.state.social!.reply!.cause).text,'你来送饭时，见过阿禾吧？')
  assert(!m.state.social!.journal)
})

test('dialogue upgrades / the original club ending retains its receipt, story result and route into play',t=>{
  const {from,to}=start(t,'dorm')
  for(const choice of ['chat','who','short','kind'])choose(from,choice)
  const j=from.state.social!.journal!.chapters[club]
  assert(j.receipt)
  const m=resume(from,to)
  assert.deepEqual(m.state.social!.journal!.chapters[club],j)
  assert.equal(fact(m,j.receipt).ending,'下局换你上')
  const bad=snapshot(from)
  fact(bad,j.receipt).ending='第一局'
  assert.throws(()=>to.resume(bad),/invalid-community/)
  input(to,use)
  assert.equal(to.society.dialogue?.page,'brief')
})

test('dialogue upgrades / a wait in the middle of tying shoes requires the same cue and parent',t=>{
  const {from,to}=start(t,'stairs')
  choose(from,'ask');choose(from,'run')
  const person=from.state.social!.people[yang]
  for(let i=0;i<600&&!person.lace;i++)from.step()
  assert(person.lace)
  const m=resume(from,to)
  assert.deepEqual(m.state.social!.people[yang].lace,person.lace)
  assert.equal(m.state.social!.journal!.cue!.text,'等一下，我系鞋带。')
  assert.equal(fact(m,person.lace.cause).text,'等一下，我系鞋带。')
  const bad=snapshot(from)
  bad.state.social!.journal!.cue!.text='等一下，我系鞋带。'
  assert.throws(()=>to.resume(bad),/invalid-community/)
})

test('dialogue upgrades / aside greeting, question, remembered answer and dismissal preserve one contact',t=>{
  const {from,to}=start(t,'portrait')
  input(from,{type:'time',hour:22});input(from,use)
  resume(from,to)
  assert.equal(to.society.dialogue?.text,'嘘。你仔细听。')
  choose(from,'ask.night')
  resume(from,to)
  assert.equal(to.society.dialogue?.text,'我妈还以为我回家了。')
  choose(from,'home')
  const m=resume(from,to),contact=from.state.social!.contacts![0]
  assert.deepEqual(m.state.social!.contacts,[contact])
  assert.equal(fact(m,contact.cause).text,'我摘下耳机，原来是家里的蛙。')
  assert.equal(facts(m).find(f=>f.type==='resident.asked'&&f.data?.choice==='home')!.data?.label,'家里也有？')
  input(from,{type:'cancel'})
  resume(from,to)
  assert.deepEqual(to.state.social!.contacts,[contact])
  const bad=snapshot(from)
  fact(bad,contact.cause).text='对啊。我把耳机一摘，这边就剩我自己在说话了。'
  assert.throws(()=>to.resume(bad),/invalid-community/)
})

test('dialogue upgrades / only the matching greeting slot may become the new opening line',t=>{
  const {from,to}=start(t,'arena'),id='town.he'
  input(from,{type:'look',yaw:look(from.actor.p,from.position(id)),pitch:-.04},1)
  input(from,{type:'move',forward:.6,right:0},129)
  input(from,{type:'move',forward:0,right:0},24)
  for(let i=0;i<3;i++){
    input(from,{type:'talk',id})
    const reply=from.state.social!.reply!
    assert.equal(reply.aside?.topic,'habit')
    assert.equal(reply.line,i)
    const m=resume(from,to)
    assert.equal(fact(m,reply.cause).text,'跑两步就想停下来买瓶酸奶。')
    const bad=snapshot(from)
    fact(bad,reply.cause).text=from.defs.get(id)!.resident!.lines[(i+1)%3]
    assert.throws(()=>to.resume(bad),/invalid-community/)
    input(from,{type:'cancel'})
  }
})

test('dialogue upgrades / an older save without story, contacts or pending speech stays empty',t=>{
  const {from,to}=start(t,'portrait')
  const m=resume(from,to)
  assert(!m.state.social!.contacts&&!m.state.social!.reply&&!m.state.social!.journal)
})
