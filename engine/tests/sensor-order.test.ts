// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import type {Fact} from '../src/kernel/events'

await ready()
const cargo=['yard.zeta','yard.alpha']
const subjects=['player',...cargo]
const pack:Pack={schema:1,id:'yard',title:'交叠站台',map:'yard',spawn:'yard.start',entities:[
  {id:'yard.start',name:'起点',p:[-.4,.02,0],anchor:{target:[2,1,0]}},
  {id:'yard.floor',name:'地坪',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[12,.2,12]}},
  {id:'yard.west',name:'西站台',p:[-1,1,0],zone:{size:[2,3,8]}},
  {id:'yard.east',name:'东站台',p:[1,1,0],zone:{size:[2,3,8]}},
  {id:'yard.middle',name:'交接区',p:[0,1,0],zone:{size:[2,3,8]}},
  ...cargo.map((id,i):Pack['entities'][number]=>({id,name:'木箱',p:[-.4,.15,i?2:-2],
    body:{mode:'dynamic',shape:'box',size:[.24,.24,.24],mass:2},grip:{reach:.68}}))
]}
const def=compile([{data:pack,file:'yard.json'}],'yard')
const transitions=(events:readonly Fact[])=>events.filter(e=>e.type.startsWith('zone.'))
  .map(e=>[e.subject,e.type,e.target])

test('sensors / delivery order survives multiple crossings, hysteresis and a checkpoint with stale occupancy',()=>{
  const w=new World(def,true)
  try{
    const shift=(x:number)=>{
      // Issue the moves in reverse order. Events still follow the world's
      // stable subject order and the authored order of the overlapping zones.
      for(let i=cargo.length-1;i>=0;i--)w.request({type:'debug.place',id:cargo[i],p:[x,.15,i?2:-2]},'debug')
      w.request({type:'debug.pose',p:[x,.02,0],yaw:0},'debug')
      return transitions(w.step())
    }
    const entered=(zone:string)=>subjects.map(id=>[id,'zone.entered',zone])
    const exited=(zone:string)=>subjects.map(id=>[id,'zone.exited',zone])
    const initial=subjects.flatMap(id=>[[id,'zone.entered','yard.west'],[id,'zone.entered','yard.middle']])
    assert.deepEqual(transitions(w.step()),initial)
    assert.deepEqual(shift(.012),entered('yard.east'))
    const save=w.save()
    assert.deepEqual(shift(.035),exited('yard.west'))
    assert.deepEqual(shift(.012),[])
    assert.deepEqual(shift(-.04),subjects.flatMap(id=>[
      [id,'zone.entered','yard.west'],[id,'zone.exited','yard.east']]))
    assert.deepEqual(shift(.4),subjects.flatMap(id=>[
      [id,'zone.exited','yard.west'],[id,'zone.entered','yard.east']]))
    w.load(save)
    assert.deepEqual(shift(.035),exited('yard.west'))
    assert.deepEqual(shift(-.012),entered('yard.west'))
    assert.deepEqual(shift(-.04),exited('yard.east'))
    assert.deepEqual(w.state.inside,initial.map(([id,,zone])=>id+'/'+zone))
  }finally{w.dispose()}
})

test('sensors / mid-settle restore and replay preserve all overlapping deliveries exactly once',()=>{
  const w=new World(def),fresh=new World(def)
  try{
    for(let i=0;i<100&&!w.state.settling;i++)w.step()
    const saved=w.save()
    assert.equal(Object.keys(saved.state.settling??{}).length,4)
    const deliveries=cargo.flatMap(id=>[[id,'zone.settled','yard.west'],[id,'zone.settled','yard.middle']])
    const finish=(world:World)=>{
      world.advance(50)
      const events=world.events.since(saved.seq).events
      assert.deepEqual(transitions(events),deliveries)
      return events.filter(e=>e.type==='zone.settled')
    }
    const first=finish(w)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    w.load(saved)
    assert.deepEqual(finish(w),first)
    fresh.load(saved)
    assert.deepEqual(finish(fresh),first)
    assert.deepEqual(w.state,fresh.state)
    const replayed=replay(def,fresh.recording)
    assert.deepEqual(replayed.snapshot,fresh.save())
    assert.deepEqual(transitions(replayed.history.events),deliveries)
  }finally{w.dispose();fresh.dispose()}
})
