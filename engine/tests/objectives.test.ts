// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {basketPoint} from '../src/systems/basket'
import {objectives} from '../src/systems/objectives'

await ready()
const campus=compile(loadSources('campus'),'campus')
const lunch='errand.lunch',photo='errand.reflection',bag='errand.supper',cart='fleet.cart'
const story='story.downstairs',lead='town.yang',other='town.he',round='town.round'
const use={type:'use'} as const,cancel={type:'cancel'} as const
function start(t:TestContext,entry?:string,def=campus){
  const w=new World(def)
  t.after(()=>w.dispose())
  if(entry)enterWorld(w,entry)
  w.advance(32)
  assert.deepEqual(objectives(w),[],'invitations and completed memories are not assignments')
  return w
}
function run(w:World,cmd:Cmd,n=0){
  const rejected=w.run(cmd).find(f=>f.type==='command.rejected')
  assert(!rejected,JSON.stringify({cmd,t:w.state.tick,rejected}))
  if(n)w.advance(n)
}
const action=(w:World,id:string,n=18)=>run(w,{type:'action',id},n)
const choose=(w:World,choice:string)=>run(w,{type:'talk',id:w.state.social!.reply!.id,choice},18)
function state(w:World){
  const stream=w.physics.stream
  return structuredClone({save:w.save(),events:w.events.since(),stats:stream?.stats,
    active:stream&&[...stream.active.keys()],pending:stream?.pending.size,recording:w.recording})
}
function unchanged(w:World){
  const before=state(w),rows=objectives(w)
  assert.equal(new Set(rows.map(m=>m.id)).size,rows.length)
  for(const m of rows){
    assert(m.goal&&m.title&&m.stage)
    if(m.target){
      assert(w.defs.has(m.target)&&w.society.active(m.target))
      assert(w.position(m.target).every(Number.isFinite))
    }
    m.goal='edit';if(m.steps?.length)m.steps[0].label='edit'
    if(m.progress)m.progress.current=-10
  }
  assert(!JSON.stringify(objectives(w)).includes('edit'))
  assert.deepEqual(state(w),before)
}
function restore(w:World){
  const before=objectives(w)
  w.load(JSON.parse(JSON.stringify(w.save())))
  assert.deepEqual(objectives(w),before)
}
function current(w:World,id:string,stage:string,target?:string){
  const all=objectives(w)
  assert.equal(all.filter(m=>m.id===id).length,1,JSON.stringify(all))
  const m=all.find(v=>v.id===id)!
  assert.deepEqual([m.stage,m.target],[stage,target],JSON.stringify(m))
  return m
}

test('missions / real basket custody, a detour and a dropped meal override stale directions without changing a map mark',t=>{
  const w=start(t,'supper')
  run(w,use,62)
  const carry=current(w,lunch,'carry',other)
  assert.equal(carry.kind,'deliver')
  assert.deepEqual(carry.progress,{current:1,total:2})
  run(w,{type:'mark',id:'district.qilin37.entry'})
  const held=w.save()
  run(w,{type:'drop'},94)
  assert.match(current(w,lunch,'recover',bag).area!,/西园/)
  assert.equal(w.actor.destination,'district.qilin37.entry')
  unchanged(w);restore(w)
  run(w,cancel)
  assert.deepEqual(objectives(w),[])
  w.load(held)
  run(w,{type:'summon',id:cart},32)
  const rim=basketPoint(w.defs.get(cart)!.ride!,w.state.vehicles[cart],w.position(cart),.18)
  run(w,{type:'look',yaw:look(w.actor.p,rim),pitch:-.52},135)
  assert.equal(w.storageFocus()?.id,cart)
  run(w,use,95)
  assert.deepEqual(w.basketContents(cart),[bag])
  current(w,lunch,'basket',other)
  run(w,{type:'travel',id:'district.qilin37.entry'},8)
  current(w,lunch,'basket',cart)
  unchanged(w);restore(w)
  run(w,{type:'travel',id:'errand.steps'},8)
  run(w,{type:'summon',id:cart},22)
  assert.match(current(w,lunch,'basket',cart).goal,/取回/)
  assert.equal(w.society.errands.target(),undefined)
})

test('missions / an interrupted handoff remains pending until the real receipt',t=>{
  const w=start(t,'supper')
  run(w,use,62);action(w,lunch,23)
  run(w,use,8)
  current(w,lunch,'handoff')
  restore(w)
  const yaw=w.actor.yaw
  run(w,{type:'look',yaw:yaw+2,pitch:0},20)
  current(w,lunch,'carry',other)
  run(w,{type:'look',yaw,pitch:-.17},48)
  run(w,use,122)
  assert(w.society.errands.book!.jobs[lunch].receipt)
  assert.deepEqual(objectives(w),[])
  restore(w)
})

test('missions / only a verified shutter fact advances the frame, the photo survives detours and showing it closes the request',t=>{
  const w=start(t,'sketch')
  run(w,use,65)
  const east='district.ruting.east'
  assert.equal(current(w,photo,'frame',east).kind,'photo')
  action(w,photo,70)
  run(w,{type:'aim',raised:true},38)
  run(w,{type:'look',yaw:-1.6,pitch:.02},55)
  run(w,{type:'activate'},80)
  current(w,photo,'frame',east)
  run(w,{type:'look',yaw:1.333,pitch:.02},145)
  run(w,{type:'activate'},59)
  assert.match(current(w,photo,'show','town.wen').goal,/第 2 张/)
  run(w,{type:'aim',raised:false},15)
  run(w,{type:'travel',id:'arena.point.plaza'},22)
  restore(w)
  action(w,photo,23);run(w,use)
  assert.deepEqual(objectives(w),[])
})

test('missions / concurrent jobs and an interrupted story remain independent of the active activity and map pin',t=>{
  const w=start(t,'supper')
  run(w,use,62)
  run(w,{type:'drop'},95)
  action(w,photo,38);run(w,use,46)
  action(w,story,25);run(w,use,18)
  run(w,cancel,10)
  action(w,'outing.loop')
  run(w,{type:'mark',id:'campus.red'})
  assert.deepEqual(objectives(w).map(m=>m.id),['outing.loop',photo,lunch,story])
  assert.equal(current(w,'outing.loop','step','campus.east-bank').kind,'guide')
  current(w,photo,'frame','district.ruting.east')
  current(w,lunch,'recover',bag)
  current(w,story,'talk',lead)
  unchanged(w);restore(w)
  assert.equal(w.actor.destination,'campus.red')
  run(w,cancel);run(w,cancel)
  assert.deepEqual(objectives(w).map(m=>m.id),[lunch,story])
  assert.equal(w.actor.destination,'campus.red')
})

test('missions / only chosen replies appear, walking follows a waiting companion, the other branch ends on the last actual meeting',t=>{
  const w=start(t,'stairs')
  run(w,use,18)
  const first=current(w,story,'talk',lead)
  assert.deepEqual(first.steps?.map(s=>s.status),['done','current'])
  assert.doesNotMatch(JSON.stringify(first),/九栋|鞋带|town.he|问问她|纸上/)
  const fork=w.save()
  choose(w,'run')
  current(w,story,'walk',lead)
  run(w,{type:'travel',id:'arena.point.plaza'},43)
  const waiting=current(w,story,'wait',lead)
  assert.match(waiting.goal,/阿扬/)
  assert(plane(w.actor.p,w.position(waiting.target!))>300)
  unchanged(w);restore(w)
  action(w,story)
  current(w,story,'walk',lead)
  w.load(fork)
  choose(w,'what');run(w,use,18)
  const changed=current(w,story,'talk',other)
  assert.doesNotMatch(JSON.stringify(changed),/鞋带|九栋|纸上|泰九/)
  action(w,story);run(w,use,18);run(w,use,18);run(w,use,18)
  current(w,story,'talk',lead)
  action(w,story)
  assert(w.state.social?.journal?.chapters[story].receipt)
  assert.deepEqual(objectives(w),[])
  restore(w)
})
