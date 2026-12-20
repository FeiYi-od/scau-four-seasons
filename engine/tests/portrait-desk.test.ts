// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {checkCommand} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {livePortraits} from '../src/app/portraits'
import {isPortraitPatch,type Portrait} from '../src/content/portrait'

await ready()
const first='room.friend',second='room.peer'
const friend=(id:string,x:number,face:string,height:number)=>({
  id,name:id,p:[x,.014,0],resident:{outfit:'trail',face,camo:face==='lin',lines:['你好。'],appearance:{look:face,height}}
})
const def=compile([{file:'content/packs/room.json',data:{
  schema:1,id:'room',map:'room',title:'衣橱',spawn:'room.entry',entities:[
    {id:'room.entry',name:'入口',p:[4,.012,4],anchor:{target:[0,1,0]}},
    {id:'room.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[14,.2,16]}},
    {id:'room.beam',name:'横梁',p:[-3,1.79,0],body:{mode:'fixed',shape:'box',size:[1,.3,3]}},
    friend(first,0,'qiao',166),friend(second,-3,'lin',145)
  ]
}}],'room')

test('portrait desk / reading and deterministic candidates never step or mutate a resident',t=>{
  const w=new World(def),{api}=livePortraits(w)
  t.after(()=>w.dispose())
  const before=w.save()
  assert.deepEqual(api().map(row=>row.outfit),['sprig','relay'])
  const p=api.preview(first,{jaw:.5})
  p.appearance.jaw=.17
  assert.equal(api(first)[0].appearance.jaw,0)
  for(const mode of ['face','hair','body','cast'] as const){
    const trial=api.variation(first,-9,mode)
    assert.deepEqual(trial,api.variation(first,-9,mode))
    assert(isPortraitPatch(trial.appearance))
    assert.notDeepEqual(trial.appearance,api(first)[0].appearance)
  }
  assert.throws(()=>api.variation(first,1.25))
  assert.throws(()=>api.variation(first,1,'unknown' as 'cast'))
  assert.throws(()=>api.preview(first,{map:'external'} as Partial<Portrait>))
  assert.throws(()=>api.preview('missing',null))
  assert.deepEqual(w.save(),before)
  assert.equal(w.recording.steps.length,0)
})

test('portrait desk / a recorded one-tick edit can restore absent keys and preserve a second author',t=>{
  const w=new World(def),desk=livePortraits(w),p=desk.api
  t.after(()=>w.dispose())
  const old=p.apply(first,{dye:'copper'})
  assert.equal(w.state.tick,1)
  const candidate=p.variation(first,721,'cast')
  assert.deepEqual(p.vary(first,721,'cast').appearance,candidate.appearance)
  const other=p.apply(second,{jaw:-.15})
  assert.deepEqual(p.undo(first),old)
  assert.deepEqual(p(second)[0],other)
  assert.deepEqual(p(first)[0].overlay,{dye:'copper'})
  assert.equal(p.reset(first).overlay,null)
  assert.deepEqual(p.undo(),old)
  assert.deepEqual(desk.onUndo(first),p(first)[0].appearance)
  assert.equal(p(first)[0].overlay,null)
  assert(!p.canUndo(first))
  assert(p.canUndo(second))
  assert.equal(w.events.since(0,{type:'portrait.changed'}).events.at(-1)?.origin,'player')
  assert.deepEqual(replay(def,structuredClone(w.recording)).snapshot,w.save())
  assert.equal(checkCommand({type:'portrait',id:first,replace:'true',appearance:null}),'invalid-replace')
})

test('portrait desk / physical blockers, reloads, queued edits and playback cannot corrupt undo',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  let playing=false
  const p=livePortraits(w,{playing:()=>playing}).api
  assert.throws(()=>p.apply(second,{height:205}),/净高/)
  assert(!p.canUndo(second))
  p.apply(second,{mouth:.7})
  w.request({type:'portrait',id:second,appearance:{style:'crop'}})
  assert.throws(()=>p.undo(second),/待处理/)
  w.step()
  assert(!p.canUndo(second))
  assert.throws(()=>p.undo(second),/别处修改/)
  p.apply(second,{dye:'plum'})
  assert.equal(p.undo(second).overlay?.style,'crop')
  assert(!p.canUndo(second))
  p.apply(first,{mouth:.12})
  w.load(w.save())
  assert(!p.canUndo())
  playing=true
  const old=w.save()
  assert.throws(()=>p.reset(first),/回放/)
  assert.deepEqual(w.save(),old)
})
