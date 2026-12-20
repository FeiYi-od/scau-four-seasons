// SPDX-License-Identifier: MIT
// No model, installed world, network or map-specific IDs required.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile,type Input} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {createAuthoring} from '../src/authoring/session'
import {integrate,IntegrationFailure} from '../src/authoring/integrate'
import {readTrial,rehearse,limits} from '../src/authoring/rehearse'

await ready()
const map='sandbox'
const pack:Pack={schema:1,id:'platform',title:'试验台',map,spawn:'platform.start',entities:[
  {id:'platform.start',name:'起点',p:[0,0,0],anchor:{target:[0,1,-2],travel:true}},
  {id:'platform.slab',name:'台面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[8,.2,8]}}
]}
const source:Input[]=[{file:'content/packs/platform.json',data:pack}]
const clock={type:'time.changed',where:{hour:16}}
const pulse={type:'custom.pulse'}
const award={type:'state.changed',where:{key:'meter.visits'}}
const chain={id:'route',kind:'cause',events:[{type:'command.requested',origin:'agent'},clock,pulse,award],within:8}
const author=(name:string,id:string,on:object,op:object,delay:number,requires:string[]=[])=>({
  schema:1,author:name,id:id+'.change',map,pack:id,create:{title:name,requires},edits:[{
    op:'add',section:'rules',value:{id:id+'.rule',on,delay,do:[op]}
  }]
})
const send=author('A','button',clock,{op:'signal',type:pulse.type},.02)
const count=(on:object=pulse)=>author('B','meter',on,{op:'increment',key:'meter.visits',amount:1},.05,['button'])
const steps=[{cmd:{type:'time',hour:16},ticks:14}]
function run(assertions:object[],changes:object[]=[send,count()]){
  return integrate(map,source,{schema:1,changes,checks:[{id:'review',steps,assertions}]})
}
function reject(callback:()=>unknown,code:string){
  try{callback()}catch(error){
    assert(error instanceof IntegrationFailure,String(error))
    const issue=error.issues.find(q=>q.code===code)
    assert(issue,JSON.stringify(error.issues))
    return issue
  }
  assert.fail('Expected '+code)
}

test('assertions / two authors prove one delayed reward from the intended cause',()=>{
  const proof=run([chain,
    {kind:'order',events:[clock,pulse,award]},
    {kind:'flag',key:'meter.visits',equals:1},
    {kind:'count',on:award,equals:1,ticks:[8,8]},
    {kind:'count',on:award,equals:0,ticks:[1,7]},
    {kind:'count',on:{type:'command.rejected'},equals:0},
    {kind:'held',equals:null}
  ]).checks[0]
  assert.deepEqual(proof.assertions[0].facts.map(e=>e.tick),[1,1,3,8])
  assert.deepEqual(proof.assertions[0].sources.map(s=>s.pack),['button','meter'])
  assert.equal(proof.assertions[3].facts[0].id,proof.assertions[0].facts.at(-1)?.id)
  assert.equal(proof.assertions.length,7)
})

test('assertions / a different author emits the right reward in the right order but on a sibling branch',()=>{
  const impostor=[send,count(clock)]
  run([{kind:'order',events:[clock,pulse,award]}],impostor)
  const issue=reject(()=>run([chain],impostor),'assertion-cause')
  assert.deepEqual(new Set(issue.packs as string[]),new Set(['button','meter']))
  assert.deepEqual((issue.authors as {author:string}[]).map(a=>a.author),['A','B'])
  const details=issue.detail as {missingIndex:number;prefix:{id:number}[];observed:{id:number}[];
    traces:{path:{id:number;type:string}[]}[]}
  assert.equal(details.missingIndex,3)
  assert.equal(details.prefix.length,3)
  assert.deepEqual(details.traces[0].path.map(f=>f.type),['command.requested','time.changed','state.changed'])
  assert.equal(details.traces[0].path.at(-1)?.id,details.observed[0].id)
  assert(!details.traces[0].path.some(f=>f.id===details.prefix[2].id))
})

test('assertions / one fact cannot satisfy two ordered targets, a duplicate award fails both authors',()=>{
  reject(()=>run([{kind:'order',events:[pulse,pulse]}]),'assertion-order')
  reject(()=>run([{kind:'cause',events:[pulse,pulse]}]),'assertion-cause')
  reject(()=>run([{...chain,within:6}]),'assertion-cause')
  const second=author('C','duplicate',pulse,{op:'increment',key:'meter.visits',amount:1},.05,['button'])
  const issue=reject(()=>run([{kind:'count',on:award,equals:1}],[second,send,count()]),'assertion-count')
  assert.equal((issue.detail as {actual:number}).actual,2)
  assert.deepEqual(new Set(issue.packs as string[]),new Set(['duplicate','meter']))
  reject(()=>run([{kind:'flag',key:'meter.visits',equals:1}],[second,send,count()]),'assertion-state')
})

test('assertions / a zero count never passes a typo, invalid interval or oversized evidence request',()=>{
  const zero={kind:'count',on:clock,equals:0}
  reject(()=>run([{...zero,on:{type:'time.typo'}}]),'unknown-assertion-event')
  reject(()=>run([{...zero,on:{type:'time.changed',where:{hours:16}}}]),'unknown-assertion-field')
  for(const hand of ['lef',1,true,{gte:1}])
    reject(()=>run([{...zero,on:{type:'tether.attached',where:{hand}}}]),'invalid-assertion-value')
  reject(()=>run([{...zero,on:{type:'flight.landed',where:{paired:'true'}}}]),'invalid-assertion-value')
  run([{...zero,on:{type:'flight.landed',where:{paired:true}}}])
  const parse=(assertions:unknown[])=>readTrial({steps,assertions})
  assert.throws(()=>parse([{...zero,ticks:[3,2]}]),/invalid-assertion-window/)
  assert.throws(()=>parse([{...zero,ticks:[2,15]}]),/invalid-assertion-window/)
  assert.throws(()=>parse([{...zero,equals:-1}]),/invalid-count/)
  assert.throws(()=>parse([{...chain,events:Array(limits.path+1).fill(clock)}]),/path-budget/)
  assert.throws(()=>parse(Array(limits.assertions+1).fill(zero)),/assertion-budget/)
  assert.throws(()=>parse([chain,chain]),/invalid-assertion-id/)
  assert.throws(()=>parse([{...zero,on:{type:'time.changed',where:{hour:{gte:20,lte:4}}}}]),/invalid-expectation/)
})

test('assertions / a rejected command needs its own precise negative test, never a global escape hatch',()=>{
  const def=compile(source,map)
  function play(rows:object[]){
    const w=new World(def)
    try{return rehearse(w,readTrial({steps:rows}))}finally{w.dispose()}
  }
  const step={cmd:{type:'grab',id:'platform.slab'},ticks:4}
  assert.throws(()=>play([step]),/command.rejected/)
  assert.throws(()=>play([{...step,reject:'not-the-reason'}]),/command.rejected/)
  assert.throws(()=>play([{...steps[0],reject:'not-in-reach'}]),/expected-rejection/)
  assert.throws(()=>play([{reject:'not-in-reach'}]),/invalid-rejection/)
  const accepted={...step,reject:'not-portable'}
  const proof=play([accepted])
  assert.equal(proof.history.events.filter(f=>f.type==='command.rejected').length,1)
  assert.throws(()=>play([accepted,step]),/command.rejected/)
})

test('assertions / relative windows on a live authoring session and overlapping candidate prefixes',()=>{
  const w=new World(compile(source,map))
  try{
    w.advance(87)
    const a=createAuthoring(w,()=>true)
    const plan={schema:1,id:'demo',author:'A',base:a.status().base,steps:[
      {cmd:{type:'time',hour:16},ticks:10},{cmd:{type:'time',hour:16},ticks:1},{cmd:{type:'time',hour:17},ticks:1}
    ],assertions:[{kind:'count',on:clock,ticks:[1,1],equals:1},
      {kind:'order',events:[clock,{type:'time.changed',where:{hour:17}}],within:1}]}
    const before=w.save(),review=a.preview(plan)
    assert.deepEqual(review.assertions[1].facts.map(e=>e.tick),[98,99])
    assert.deepEqual(before,w.save())
    const receipt=a.commit(review)
    assert.equal(w.state.hour,17)
    a.rollback(receipt)
    assert.equal(w.state.tick,87)
  }finally{w.dispose()}
})
