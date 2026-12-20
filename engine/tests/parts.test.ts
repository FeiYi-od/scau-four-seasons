// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parts} from '../src/authoring/parts'
import {readParts,partReader,type Part} from '../src/content/parts'
import type {Pack} from '../src/content/schema'
import {compile, type Input} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

await ready()
test('parts / one stable row per rendered GLB instance, including blocked and unsupported seats',()=>{
  const sources=loadSources('campus'),d=compile(sources,'campus'),w=new World(d)
  const query=(filter:object)=>parts(w,sources,{schema:1,asset:'arena',kind:'seat',...filter})
  try{
    const before=JSON.stringify([w.state,w.recording,[...w.physics.stream!.active.keys()]])
    const first=query({limit:2}),second=query({limit:2,cursor:first.next})
    assert.equal(first.total,7582)
    assert.equal(first.states.registered,145)
    assert.equal(first.slotCount,157)
    assert.equal(first.reasons['stand.no-deck'],7376)
    assert.equal(first.reasons['stand.aisle-blocked'],54)
    assert.equal(first.reasons['stand.overlap'],7)
    assert(!second.items.some(row=>first.items.some(a=>a.id===row.id)))
    assert.throws(()=>query({state:'gap',cursor:first.next}),/stale-cursor/)
    const row=query({id:'arena.foyer-seat-2.place2'}).items[0]
    assert.equal(row.host?.id,'arena.foyer-seat-2')
    assert.equal(row.render?.instance,2)
    assert.equal(row.render?.node,'instance-bench.1800')
    assert.equal(row.render?.sha256,d.models.arena.sha256)
    assert.equal(row.slots?.length,2)
    assert.equal(row.host?.body?.shape,'box')
    assert.equal(query({id:row.id}).total,1)
    assert.equal(query({query:row.render!.source}).items[0].id,row.id)
    const nearby=query({around:{center:'arena.foyer-seat-2',radius:1}})
    assert.deepEqual(nearby.items.map(r=>r.id),[row.id])
    const blocked=query({reason:'stand.aisle-blocked'}).items[0]
    assert.equal(blocked.status,'gap')
    assert(blocked.obstacle&&w.defs.has(blocked.obstacle)&&!blocked.slots)
    // A caller can mutate its own response only.
    row.host!.p[0]=1;row.slots![0].p![0]=1
    assert.notEqual(query({id:row.id}).items[0].host?.p[0],1)
    assert.equal(JSON.stringify([w.state,w.recording,[...w.physics.stream!.active.keys()]]),before)
  }finally{w.dispose()}
})

function studio(){
  const pack:Pack={schema:1,id:'studio',map:'studio',title:'无校园依赖',spawn:'studio.at',entities:[
    {id:'studio.floor',name:'地面',p:[0,-.1,0],body:{shape:'box',mode:'fixed',size:[12,.2,12]}},
    {id:'studio.at',name:'入口',p:[0,0,-1.22],anchor:{target:[0,1,0]}},
    {id:'studio.host',name:'海边木椅',p:[0,.23,0],view:{kind:'bench'},body:{shape:'box',mode:'fixed',size:[1.5,.46,.46]},
      seat:{slots:[{id:'centre',height:.46,depth:.46,at:[0,.23,0]}]}},
    {id:'studio.empty',name:'待核椅',p:[4,.23,0],view:{kind:'bench'},body:{shape:'box',mode:'fixed',size:[1.5,.46,.46]}}
  ]}
  const inputs:Input[]=[{file:'content/packs/studio.json',data:pack}]
  return {inputs,w:new World(compile(inputs,'studio'))}
}
test('parts / unbound bench, normal approach, reservation, occupancy and restore on another map',()=>{
  const {inputs,w}=studio()
  const query=(filter:object)=>parts(w,inputs,{schema:1,kind:'seat',...filter})
  try{
    w.advance(16)
    assert.deepEqual(query({state:'gap'}).items.map(e=>e.reason),['missing-slot'])
    const page=query({limit:1})
    const original=query({state:'registered'}).items[0]
    assert.equal(original.id,'studio.host')
    assert.equal(original.slots?.[0].status,'registered')
    w.run({type:'use'},'agent')
    assert.throws(()=>query({limit:1,cursor:page.next}),/stale-cursor/)
    assert.equal(query({state:'reserved'}).items[0].id,'studio.host')
    w.advance(230)
    const save=w.save(),occupied=query({state:'occupied'}).items[0]
    assert.equal(occupied.slots?.[0].status,'occupied')
    assert.equal(occupied.slots?.[0].id,w.actor.seated?.slot)
    w.run({type:'use'},'agent');w.advance(90)
    assert.equal(query({state:'occupied'}).total,0)
    w.load(save)
    assert.deepEqual(query({state:'occupied'}).items[0],occupied)
  }finally{w.dispose()}
})

test('parts / authored layer cannot silently reuse a draw instance, slot or omit existing bindings',()=>{
  const {inputs,w}=studio()
  try{
    const [input]=inputs
    const valid:Part={id:'part.one',host:'studio.host',kind:'seat',name:'甲',
      render:{source:'plan',node:'bench',instance:0},slots:['studio.host.centre']}
    const query=(rows:Part[])=>{
      partReader(input,()=>rows)
      return parts(w,inputs,{schema:1})
    }
    assert.throws(()=>query([valid,{...valid,id:'part.two'}]),/duplicate-instance/)
    const side:Part={id:'part.side',kind:'visual',name:'侧板',p:[0,0,0],render:{...valid.render!,component:'side'}}
    const seat={...valid,render:{...valid.render!,component:'top'}}
    assert.throws(()=>query([valid,side]),/duplicate-instance/)
    assert.throws(()=>query([side,valid]),/duplicate-instance/)
    assert.throws(()=>query([seat,{...side,render:seat.render}]),/duplicate-instance/)
    assert.throws(()=>query([seat,{...side,render:{...side.render!,component:''}}]),/invalid-component/)
    assert(query([seat,side]).items.some(p=>p.render?.component==='side'))
    assert.throws(()=>query([valid,{...valid,id:'part.two',render:undefined}]),/duplicate-slot-binding/)
    assert.throws(()=>query([{...valid,slots:[]}]),/missing-part-binding/)
    assert.throws(()=>query([{...valid,host:'studio.empty'}]),/slot-host-mismatch/)
    assert.equal(query([valid]).items.filter(p=>p.id==='part.one').length,1)
    assert.equal([...readParts(w.def,inputs)].length,w.def.entities.length)
  }finally{w.dispose()}
})
