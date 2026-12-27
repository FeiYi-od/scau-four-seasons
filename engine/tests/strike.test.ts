// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {eventCatalog} from '../src/kernel/catalog'
import {Presentation} from '../src/view/presentation'
import {dist,norm} from '../src/kernel/math'
import {meleeDuration,peakTick,strikePose,strikeRadius,toWorld} from '../src/systems/strike'
import type {Vec} from '../src/content/schema'

await ready()
function lane(ds:number[],wall=false,ball=false){
  const entities=[
    {id:'place',p:[0,.014,0],name:'start',anchor:{target:[0,1,-8]}},
    {id:'ground',name:'ground',p:[0,-.25,0],body:{mode:'fixed',shape:'box',size:[25,.5,25]}},
    ...ds.map((d,i)=>({id:'box'+i,p:[0,ball?.051:.251,-d],name:'box'+i,body:ball?
      {mode:'dynamic',shape:'ball',radius:.05,mass:.25}:{mode:'dynamic',shape:'box',size:[.22,.50,.22],mass:2}}))
  ]
  if(wall)entities.push({id:'wall',name:'wall',p:[0,1.2,-.70],body:{mode:'fixed',shape:'box',size:[4,2.4,.12]}})
  const def=compile([{file:'lane.json',data:{id:'lane',schema:1,map:'lane',title:'strike',spawn:'place',entities}}],'lane')
  const w=new World(def,true)
  w.run({type:'look',yaw:0,pitch:0});w.advance(20)
  return w
}
function run(w:World,ticks:number){
  const events:ReturnType<World['step']>=[]
  for(let i=0;i<ticks;i++)events.push(...w.step())
  return events.filter(e=>e.type.startsWith('melee.'))
}

test('contact / interpolate the approach, pin the frame of impact, then resume substeps',t=>{
  for(const op of ['punch','kick'] as const){
    const w=lane([],true)
    t.after(()=>w.dispose())
    const view=new Presentation(w)
    w.run({type:'melee',op})
    let samples=0,touches=0
    for(let i=0;i<peakTick(op)+5;i++){
      const prev=w.state.melee?.stop
      view.remember(w.physics.mutable)
      w.step()
      const m=w.state.melee!
      const shown=view.at(.375)
      if(m.start===w.state.tick)continue
      if(prev===undefined&&m.stop!==undefined){
        assert.strictEqual(shown,w.state)
        touches++
      }else{
        assert.equal(shown.tick,w.state.tick-.625)
        if(prev===undefined)samples++
      }
    }
    assert(samples>=3)
    assert.equal(touches,1)
  }
})

test('contact / only the first object receives a strike, while a wall shields the entire row',t=>{
  for(const wall of [false,true]){
    const w=lane([1,1.48,2.1],wall)
    t.after(()=>w.dispose())
    const known=eventCatalog(w.def)
    w.run({type:'melee',op:'kick'})
    const ev=run(w,45)
    assert.deepEqual(ev.map(e=>[e.type,e.target]),[wall?['melee.blocked','wall']:['melee.hit','box0']])
    assert(Object.hasOwn(known,ev[0].type))
    if(wall)assert(norm(w.physics.velocity('box0'))<.05)
    assert(w.state.melee!.stop!<=peakTick('kick'))
    assert(w.actor.p[2]>-.25)
  }
})

test('contact / a high punch misses a low box and its automatic alternative can kick it',t=>{
  const w=lane([1])
  t.after(()=>w.dispose())
  const checkpoint=w.save()
  w.run({type:'melee',op:'punch'})
  const ev=run(w,24)
  assert.deepEqual(ev.map(e=>e.type),['melee.missed'])
  assert(Object.hasOwn(eventCatalog(w.def),ev[0].type))
  w.load(checkpoint)
  w.run({type:'melee',op:'attack'})
  assert.equal(w.state.melee?.kind,'kick')
  assert.deepEqual(run(w,23).map(e=>e.target),['box0'])
})

test('contact / the wind-up does not lock on when a prop moves aside, behind or out of range',t=>{
  const w=lane([1])
  t.after(()=>w.dispose())
  const before=w.save()
  for(const p of [[1,.252,-.93],[0,.252,1],[0,.252,-1.78]] as Vec[]){
    w.load(before)
    w.run({type:'melee',op:'attack'})
    const aim=structuredClone(w.state.melee!.aim)
    w.advance(3)
    w.run({type:'debug.place',id:'box0',p,yaw:0,velocity:[0,0,0]},'debug')
    assert.deepEqual(run(w,24).map(e=>e.type),['melee.missed'])
    assert.deepEqual(w.state.melee!.aim,aim)
    assert(norm(w.physics.velocity('box0'))<.1)
  }
})

test('contact / fast crossing hits between the two non-overlapping endpoint samples',t=>{
  const w=lane([4],false,true)
  t.after(()=>w.dispose())
  w.run({type:'melee',op:'punch'})
  w.advance(8)
  const m=w.state.melee!
  const at=(age:number)=>toWorld(w.actor.p,m.aim!.yaw,strikePose({kind:m.kind,side:m.side,
    aim:m.aim,phase:age/meleeDuration(m.kind)}).point)
  const p:Vec=[.09-39/180,1.325,-.78],sum=strikeRadius(m.kind)+.05
  assert(dist(at(8),p)>sum)
  const ev=w.run({type:'debug.place',id:'box0',p,yaw:0,velocity:[39,0,0]},'debug')
  assert(dist(at(9),w.physics.p('box0'))>sum)
  assert.deepEqual(ev.filter(e=>e.type==='melee.hit').map(e=>e.target),['box0'])
  assert(m.stop!>8&&m.stop!<9)
  assert(w.physics.velocity('box0')[2]<-2)
  assert.equal(run(w,24).length,0)
})

test('contact / accept old un-aimed swings, reject malformed aim and never replay a resolved blow',t=>{
  const w=lane([1])
  t.after(()=>w.dispose())
  w.run({type:'melee',op:'kick'})
  w.advance(2)
  const start=w.save()
  const old=structuredClone(start)
  delete old.state.melee!.aim;delete old.state.melee!.running
  w.load(old)
  assert.equal(w.state.melee?.aim,undefined)
  assert(run(w,20).length===1)
  w.load(start)
  assert.equal(run(w,20)[0].type,'melee.hit')
  const resolved=w.save()
  w.load(resolved)
  assert.equal(run(w,25).length,0)
  for(const key of ['yaw','x','step','y'] as const){
    const bad=structuredClone(start)
    bad.state.melee!.aim![key]=Number.NaN
    assert.throws(()=>w.load(bad))
  }
})
