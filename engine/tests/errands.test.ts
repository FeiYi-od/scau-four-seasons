// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {validateSave} from '../src/kernel/restore'
import {World} from '../src/kernel/world'

await ready()
const campus=compile(loadSources('campus'),'campus')
const lunch='errand.lunch',photo='errand.reflection',parcel='errand.supper'
const book=(w:World)=>w.society.errands.book!
const events=(w:World,type:string)=>w.events.since(0,{type}).events
const save=(w:World):ReturnType<World['save']>=>JSON.parse(JSON.stringify(w.save()))
function input(w:World,cmd:Cmd,n=0){
  const denied=w.run(cmd).find(f=>f.type==='command.rejected')
  assert(!denied,JSON.stringify(denied))
  if(n)w.advance(n)
}
function begin(t:TestContext,key:'supper'|'sketch'){
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,key)
  w.advance(32)
  assert.equal(w.society.dialogue?.offer,key==='sketch'?photo:lunch)
  assert(!w.society.errands.book)
  return w
}
function until(w:World,test:()=>boolean,max=150){
  for(let i=0;i<max&&!test();i++)w.advance(1)
  assert(test(),'timed out at '+w.state.tick)
}
const action=(w:World,id:string,n=23)=>input(w,{type:'action',id},n)

test('errands / the meal changes hands once, after both people arrive, and is placed back in the world',t=>{
  const w=begin(t,'supper')
  input(w,{type:'use'},62)
  assert.equal(w.actor.held,parcel)
  assert.equal(w.actor.destination,'town.he')
  const atCounter=save(w)
  action(w,lunch)
  assert.equal(w.society.errands.target()?.id,'town.he')
  input(w,{type:'use'})
  until(w,()=>book(w).exchange?.reach!==undefined)
  const reaching=save(w)
  assert.equal(reaching.state.actor.held,parcel)
  assert(!book(w).exchange?.taken)
  const first=book(w).exchange!.reach!
  w.advance(13)
  w.load(reaching)
  until(w,()=>book(w).exchange?.taken!==undefined)
  assert(w.state.tick-first>=39)
  assert.equal(w.actor.held,null)
  assert.equal(w.society.errands.holds(parcel),'town.he')
  assert.equal(events(w,'resident.received').length,1)
  assert.equal(events(w,'errand.completed').length,1)
  assert.equal(book(w).jobs[lunch].stage,'done')
  assert(plane(w.position(parcel),w.position('town.he'))<.76)
  const received=save(w),bad=save(w)
  bad.state.social!.errands!.exchange!.source![1]+=3
  assert.throws(()=>validateSave(w,bad))
  w.load(received)
  until(w,()=>!book(w).exchange,285)
  assert(!w.society.errands.holds(parcel))
  assert(!w.physics.looseBounds(parcel).held)
  assert.equal(book(w).jobs[lunch].receipt,received.state.social!.errands!.jobs[lunch].receipt)
  validateSave(w,save(w))
  w.load(atCounter)
  assert.equal(w.actor.held,parcel)
  assert.equal(book(w).jobs[lunch].stage,'carry')
})

test('errands / turning away interrupts an offer, the bag and the request remain real',t=>{
  const w=begin(t,'supper')
  input(w,{type:'use'},65)
  action(w,lunch)
  input(w,{type:'use'},8)
  assert(book(w).exchange)
  const yaw=w.actor.yaw
  input(w,{type:'look',yaw:yaw+2,pitch:0},20)
  assert(!book(w).exchange)
  assert.equal(w.actor.held,parcel)
  assert.equal(events(w,'errand.interrupted').length,1)
  assert(!events(w,'errand.completed').length)
  input(w,{type:'look',yaw,pitch:-.17},48)
  input(w,{type:'use'},123)
  assert.equal(book(w).jobs[lunch].stage,'done')
  assert.equal(events(w,'resident.received').length,1)
})

test('errands / dropping, changing destinations and cancelling do not copy, destroy or teleport the item',t=>{
  const w=begin(t,'supper')
  input(w,{type:'use'},62)
  input(w,{type:'mark',id:'district.qilin37.entry'})
  input(w,{type:'drop'},98)
  assert.equal(book(w).jobs[lunch].stage,'recover')
  assert.equal(w.actor.destination,'district.qilin37.entry')
  const dropped=save(w)
  assert.throws(()=>{const b=save(w);b.state.social!.errands!.jobs[lunch].stage='carry';validateSave(w,b)})
  w.load(dropped)
  input(w,{type:'cancel'})
  assert(!book(w).jobs[lunch])
  assert(!w.actor.held)
  assert(plane(w.position(parcel),dropped.objects[parcel].p)<.08)
  assert.equal(w.actor.destination,'district.qilin37.entry')
  validateSave(w,save(w))
})

test('errands / an unrelated photo has no effect, the real frame survives a reload and a detour',t=>{
  const w=begin(t,'sketch')
  input(w,{type:'use'},65)
  assert.equal(w.actor.held,'kit.camera')
  action(w,photo,70)
  input(w,{type:'aim',raised:true},38)
  input(w,{type:'look',yaw:-1.6,pitch:.02},55)
  input(w,{type:'activate'},80)
  assert.equal(book(w).jobs[photo].stage,'frame')
  assert.equal(events(w,'errand.frame').at(-1)?.data?.ok,false)
  input(w,{type:'look',yaw:1.333,pitch:.02},145)
  input(w,{type:'activate'},59)
  assert.equal(book(w).jobs[photo].stage,'show')
  const proof=book(w).jobs[photo].photo!
  assert.equal(proof.index,2)
  assert.equal(events(w,'errand.frame').at(-1)?.cause,proof.shutter)
  input(w,{type:'aim',raised:false},15)
  input(w,{type:'travel',id:'arena.point.plaza'},22)
  const shot=save(w),bad=save(w)
  bad.state.social!.errands!.jobs[photo].photo!.coverage=.2
  assert.throws(()=>validateSave(w,bad))
  w.load(shot)
  action(w,photo)
  assert.equal(w.society.errands.target()?.id,'town.wen')
  input(w,{type:'use'})
  assert.equal(book(w).jobs[photo].stage,'done')
  assert.equal(events(w,'errand.completed').at(-1)?.cause,proof.id)
  assert.equal(w.actor.held,'kit.camera')
  validateSave(w,save(w))
})
