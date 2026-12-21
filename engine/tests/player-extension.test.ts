// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {checkCommand} from '../src/kernel/protocol'
import {initialPersona,wearing} from '../src/systems/persona'
import {lookKey,fromKey} from '../src/ui/clothing'
await ready()

function arena(){
  const pack:Pack={schema:1,id:'pe',map:'gym',title:'作者的试验场',spawn:'pe.start',entities:[
    {id:'pe.start',name:'入口',p:[4,0,-11],anchor:{target:[0,1,0],travel:true}},
    {id:'pe.pad',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[36,.2,36]}},
    {id:'pe.net',name:'副场',p:[0,0,0],court:{sport:'badminton',center:[.7,0,.2]}}
  ]}
  return new World(compile([{file:'pe.json',data:pack}],'gym'))
}
test('persona revisions keep ability, appearance and simulation links distinct',()=>{
  assert.equal(checkCommand({type:'appearance'}),'empty-appearance')
  assert.equal(checkCommand({type:'appearance',model:'custom'}),'invalid-asset')
  assert.equal(checkCommand({type:'appearance',model:'custom',asset:'../file'}),'invalid-asset')
  assert.equal(checkCommand({type:'appearance',model:'human',asset:'a'.repeat(64)}),'invalid-asset')
  assert.equal(checkCommand({type:'appearance',outfit:'other'}),'invalid-outfit')
  const kite=wearing(initialPersona,{model:'kite'})
  assert(kite.reel)
  assert.equal(wearing(kite,{outfit:'trail'}).reel,true)
  assert.equal(wearing(kite,{model:'human'}).reel,false)
  const w=arena()
  try{
    w.advance(20)
    const {p}=w.view
    w.run({type:'appearance',model:'custom',asset:'c'.repeat(64),outfit:'court',reel:true},'agent')
    const facts=w.run({type:'appearance',outfit:'home'},'agent')
    const change=facts.find(x=>x.type==='appearance.changed')
    assert(change?.cause&&change.origin==='agent'&&change.data?.asset==='c'.repeat(64))
    assert.deepEqual(w.describeActor().appearance,{outfit:'home',model:'custom',reel:true,asset:'c'.repeat(64)})
    assert.deepEqual(w.view.p,p)
    const bad=w.save()
    delete bad.state.appearance!.asset
    assert.throws(()=>w.resume(bad),/invalid-appearance/)
    const save=w.save()
    w.run({type:'appearance',model:'human'})
    assert.equal(w.state.appearance?.asset,undefined)
    w.resume(save)
    assert.deepEqual(w.state.appearance,save.state.appearance)
    assert.equal(JSON.stringify(save.state.appearance).includes('glb'),false)
  }finally{w.dispose()}
})
test('second author adds portable court with one data component, plays and resumes on a blank map',()=>{
  const w=arena(),copy=arena()
  try{
    const home=w.view.p
    assert.equal(checkCommand({type:'swing',shot:'smash',aim:1.1}),'invalid-aim')
    assert.equal(checkCommand({type:'swing',shot:'serve'}),'invalid-shot')
    const start=w.run({type:'badminton',id:'pe.net',op:'start'},'agent')
    assert(start.some(x=>x.type==='badminton.started'&&x.target==='pe.net'))
    assert.equal(w.state.badminton?.venue,'pe.net')
    w.run({type:'swing',shot:'clear'},'agent')
    w.advance(42)
    assert.equal(w.state.badminton?.phase,'flight')
    const save=w.save()
    copy.resume(save)
    w.advance(160);copy.advance(160)
    assert.deepEqual(w.state.badminton,copy.state.badminton)
    save.state.badminton!.center[0]+=1
    assert.throws(()=>copy.resume(save),/invalid-badminton/)
    const events=w.run({type:'back'})
    assert(events.some(x=>x.type==='badminton.ended'))
    assert.equal(w.state.badminton,undefined)
    assert(Math.hypot(w.actor.p[0]-home[0],w.actor.p[2]-home[2])<.05)
  }finally{w.dispose();copy.dispose()}
})

test('fitting / optional cowl follows the student, independent of reel and saved pose',()=>{
  const w=arena()
  try{
    const id=w.actor
    w.run({type:'appearance',outfit:'weave'})
    assert.deepEqual(w.describeActor().appearance,{model:'human',outfit:'weave',mask:true,reel:false})
    w.run({type:'appearance',mask:false})
    w.run({type:'appearance',reel:true})
    assert.equal(w.state.appearance?.mask,false)
    assert.equal(w.actor,id)
    const old=w.save()
    w.run({type:'appearance',outfit:'varsity'})
    assert.equal(w.state.appearance?.mask,undefined)
    w.run({type:'appearance',outfit:'weave'})
    assert.equal(w.state.appearance?.mask,true)
    w.run({type:'appearance',model:'kite'})
    assert.equal(w.state.appearance?.mask,undefined)
    assert(w.run({type:'appearance',mask:true}).some(e=>e.data?.reason==='mask-unavailable'))
    assert.equal(checkCommand({type:'appearance',mask:'yes'}),'invalid-mask')
    w.load(old)
    assert.deepEqual(w.describeActor().appearance,{model:'human',outfit:'weave',mask:false,reel:true})
    const bad=w.save()
    ;(bad.state.appearance as any).mask=1
    assert.throws(()=>w.load(bad),/invalid-appearance/)
  }finally{w.dispose()}
})

test('wardrobe / repeatable favourites retain separates, tint and side through agent changes, saves and old favourites',t=>{
  const w=arena(),copy=arena()
  t.after(()=>{copy.dispose();w.dispose()})
  const layer={bottom:'pearl',shoes:'runner',headwear:'bow',headColor:'wine',pinSide:'left'} as const
  for(const key of ['home','court/track/runner','home/match/match/bow/wine','court/pearl/runner/bow/wine/left']){
    const parts=fromKey(key)!
    assert.equal(lookKey(wearing(initialPersona,parts)),key)
  }
  for(const bad of ['home/pearl','home/pearl/court/none/ink','home/pearl/court/cap/ink/left','home/match/match/clip/wine/no'])
    assert.equal(fromKey(bad),undefined)
  assert.ok(checkCommand({type:'appearance',pinSide:'front'}))
  assert.ok(checkCommand({type:'appearance',model:'kite',headwear:'bucket'}))
  assert.ok(checkCommand({type:'appearance',headColor:'unknown'}))
  // Compare against an idle actor at the same tick, after spawn settling.
  w.advance(20)
  const event=w.run({type:'appearance',...layer},'agent').find(e=>e.type==='appearance.changed')
  assert.equal(event?.data?.pinSide,'left')
  assert.deepEqual(w.state.appearance,{...initialPersona,...layer})
  w.run({type:'appearance',pinSide:'right'},'agent')
  const save=w.save()
  copy.resume(save)
  assert.deepEqual(copy.state.appearance,{...initialPersona,...layer,pinSide:'right'})
  copy.run({type:'appearance',headwear:'bucket'},'agent')
  assert.equal(copy.state.appearance?.headColor,undefined)
  assert.equal(copy.state.appearance?.pinSide,undefined)
  assert.equal(copy.state.appearance?.bottom,'pearl')
  const bad=copy.save()
  bad.state.appearance!.pinSide='left'
  assert.throws(()=>copy.resume(bad),/invalid-appearance/)
  copy.run({type:'appearance',headwear:'auto',outfit:'home'},'agent')
  assert.deepEqual(copy.state.appearance,initialPersona)
  w.advance(copy.state.tick-w.state.tick)
  assert.deepEqual(copy.actor.p,w.actor.p)
})
