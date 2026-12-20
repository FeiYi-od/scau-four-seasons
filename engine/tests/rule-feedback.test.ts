// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile,type Input} from '../src/content/compiler'
import type {Effect,Rule} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {ruleLimits} from '../src/kernel/rules'
import type {Save} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {integrate,IntegrationFailure} from '../src/authoring/integrate'
import {ContentWorkspace} from '../src/authoring/project'

await ready()
const map='relay'
const source=(rules:Rule[]):Input[]=>[{file:'content/packs/relay.json',data:{
  schema:1,id:map,map,title:'回声室',spawn:'stand',rules,entities:[
    {id:'stand',name:'起点',p:[0,0,0],anchor:{target:[0,1.6,-2]}},
    {id:'pad',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[4,.2,4]}}
  ]}}]
const signal=(name:string):Effect=>({op:'signal',type:'custom.'+name})
const seed:Rule={id:'seed',on:{type:'time.changed'},do:[signal('a')]}
const forward:Rule={id:'forward',on:{type:'custom.a'},do:[signal('b')]}
const back:Rule={id:'back',on:{type:'custom.b'},do:[signal('a')]}
const loop=(cooldown=.1):Rule[]=>[seed,{...forward,delay:.06,cooldown},{...back,delay:.06}]
const fire={type:'time' as const,hour:11}
const verify={steps:[{cmd:fire,ticks:125}]}

test('feedback / the exact triggering fact survives a checkpoint immediately before the limit is reported',()=>{
  const def=compile(source(loop()),map),w=new World(def),copy=new World(def)
  try{
    w.run(fire,'agent');w.advance(76)
    const pending=w.save(),detail=pending.transient?.causes?.rule
    assert.equal(detail?.reason,'depth')
    assert.equal(detail?.event,w.events.seq)
    assert.equal(w.events.since(0,{type:'rule.limit'}).events.length,0)
    copy.load(JSON.parse(JSON.stringify(pending)))
    for(const world of [w,copy]){
      const fault=world.step().find(e=>e.type==='rule.limit')!
      assert.equal(fault.cause,detail!.event)
      assert.deepEqual(fault.data,{reason:'depth'})
      assert.equal(fault.origin,'system')
      const line=world.events.trace(fault.id)
      assert.equal(line.missing,null)
      assert.equal(line.path.length,ruleLimits.depth+3)
      assert.deepEqual(line.path.slice(0,3).map(e=>e.type),['command.requested','time.changed','custom.a'])
      assert.equal(line.path.at(-2)?.data?.depth,ruleLimits.depth)
      assert.ok(!world.save().transient?.causes?.rule)
      assert.deepEqual(replay(def,world.recording).snapshot,world.save())
    }
    function reject(change:(snapshot:Save)=>void){
      const row=structuredClone(pending),before=copy.save()
      change(row)
      assert.throws(()=>copy.load(row),/invalid-rule-cause/)
      assert.deepEqual(copy.save(),before)
    }
    reject(row=>{row.transient!.causes!.rule!.reason='timers'})
    reject(row=>{row.transient!.causes!.rule!.event=1})
    reject(row=>{row.transient!.ruleFault='forward'})
    reject(row=>{row.transient!.parents=[]})
    reject(row=>{row.transient!.parents!.at(-1)!.data!.depth=16.2})
    const legacy=structuredClone(pending)
    delete legacy.transient!.causes!.rule
    legacy.transient!.parents=[]
    copy.load(legacy)
    const previous=copy.step().find(e=>e.type==='rule.limit')!
    assert.equal(previous.subject,pending.transient!.ruleFault)
    assert.equal(previous.cause,undefined)
    assert.equal(previous.data,undefined)
  }finally{w.dispose();copy.dispose()}
})

test('feedback / timer saturation names the triggering request and reports a different limit',()=>{
  const rules:Rule[]=Array.from({length:33},(_,i)=>({
    id:'alarm.'+i,on:{type:'time.changed'},delay:2,
    do:Array.from({length:16},()=>({op:'notice',text:'铃'}))
  }))
  const def=compile(source(rules),map),w=new World(def)
  try{
    w.run(fire)
    const pending=w.save()
    assert.equal(pending.state.timers.length,ruleLimits.timers)
    assert.equal(pending.transient?.causes?.rule?.reason,'timers')
    w.load(JSON.parse(JSON.stringify(pending)))
    const fault=w.step().find(e=>e.type==='rule.limit')!
    assert.equal(fault.subject,'alarm.32')
    assert.deepEqual(fault.data,{reason:'timers'})
    assert.deepEqual(w.events.trace(fault.id).path.map(e=>e.type),['command.requested','time.changed','rule.limit'])
  }finally{w.dispose()}
})

test('feedback / a failing rehearsal names the triggering rules, sources and actual cause path',()=>{
  assert.throws(()=>integrate(map,source(loop()),{schema:1,checks:[{id:'clock',...verify}]}),(error:unknown)=>{
    assert.ok(error instanceof IntegrationFailure)
    const issue=error.issues.find(i=>i.code==='rule.limit') as {
      sources:unknown[],detail:{failed:{cause:number},trace:{path:{id:number}[]}}}
    assert.ok(issue)
    assert.equal(issue.sources.length,3)
    assert.equal(issue.detail.failed.cause,issue.detail.trace.path.at(-2)?.id)
    return true
  })
})

test('feedback / publisher filters can relay a signal directly or through a different package without feeding back',()=>{
  const echo:Rule={...forward,on:{type:'custom.a',where:{rule:seed.id}}}
  for(const [relay,expected] of [[[{...echo,do:[signal('a')]}],1],[[echo,back],2]] as const){
    const other={file:'content/packs/studio.json',data:{schema:1,id:'studio',title:'信号中继',map,
      requires:[map],entities:[],rules:relay}}
    const review=integrate(map,[...source([seed]),other],{schema:1,checks:[{id:'routed',...verify}]})
    assert.deepEqual(review.issues,[])
    const log=replay(compile([...source([seed]),other],map),review.checks[0].recording)
    const reports=log.history.events.filter(e=>e.origin==='rule')
    assert.equal(reports.length,expected+1)
    assert.equal(reports.at(-1)?.type,'custom.a')
  }
})

test('feedback / delay and cooldown are quantized per edge, warnings never prevent preview',()=>{
  const rows=source(loop(10/90)),review=integrate(map,rows,{schema:1})
  const signal=review.issues.find(i=>i.code==='rule-feedback') as
    {severity:string;detail:{period:number;steps:{id:string;delay:number;cooldown:number}[]}}
  assert.equal(signal.severity,'warning')
  assert.equal(signal.detail.period,10)
  assert.deepEqual(signal.detail.steps.map(({delay,cooldown})=>[delay,cooldown]),[[5,10],[5,0]])
  const cooled=integrate(map,source(loop(11/90)),{schema:1,checks:[{id:'short',...verify}]})
  assert.deepEqual(cooled.issues,[])
  assert.ok(cooled.checks[0].proof)
})

test('feedback / single-author review reports the same risk and remains read-only',()=>{
  mkdirSync('local',{recursive:true})
  const root=mkdtempSync(resolve('local','feedback-'))
  try{
    const base=source([])
    mkdirSync(resolve(root,'content/packs'),{recursive:true})
    writeFileSync(resolve(root,base[0].file),JSON.stringify(base[0].data))
    const workspace=new ContentWorkspace(map,{root,load:()=>base})
    const change={schema:1,id:'clock',map,pack:map,author:'marin',
      edits:loop().map(value=>({op:'add',section:'rules',value}))}
    const review=workspace.preview(change)
    assert.equal(review.warnings[0].code,'rule-feedback')
    assert.throws(()=>workspace.preview({...change,verify}),/rule.limit/)
    assert.deepEqual(workspace.history(),[])
  }finally{rmSync(root,{recursive:true,force:true})}
})

test('feedback / a stable state rewrite is advisory, a one-shot condition is not a cycle',()=>{
  const same:Effect={op:'flag',key:'lit',value:true}
  const first:Rule={...seed,do:[same]}
  const again:Rule={id:'repeat',on:{type:'state.changed',where:{key:'lit'}},do:[same]}
  const projected=integrate(map,source([first,again]),{schema:1})
  assert.deepEqual(projected.issues.map(i=>[i.code,i.severity]),[['rule-feedback','warning']])
  const off:Effect={...same,value:false}
  const guarded:Rule={...again,when:{key:'lit',equals:true},do:[off]}
  const bounded:Rule={...again,on:{type:'state.changed',where:{key:'lit',value:true}},do:[off]}
  for(const r of [guarded,bounded]){
    const check=integrate(map,source([first,r]),{schema:1,checks:[{id:'lamp',...verify}]})
    assert.deepEqual(check.issues,[])
  }
})

test('feedback / explicit bounded propagation and intentional delayed echoes remain installable',()=>{
  const echo:Rule={...forward,do:[signal('a')]}
  const bounded:Rule={...echo,on:{type:'custom.a',where:{depth:{lte:4}}}}
  const review=integrate(map,source([seed,bounded]),{schema:1,checks:[{id:'limited',...verify}]})
  assert.deepEqual(review.issues,[])
  const timed:Rule={...echo,delay:1}
  const rhythm=integrate(map,source([seed,timed]),{schema:1,checks:[{id:'rhythm',...verify}]})
  assert.deepEqual(rhythm.issues.map(i=>[i.code,i.severity]),[['rule-feedback','warning']])
  assert.ok(rhythm.checks[0].proof)
  assert.throws(()=>compile(source([seed,echo]),map),/event-cycle/)
  assert.throws(()=>integrate(map,source([seed,forward,back]),{schema:1}),(e:unknown)=>
    e instanceof IntegrationFailure&&e.issues.some(i=>i.code==='signal-cycle'))
})

test('feedback / a dense set of advisory loops stays within the review budget',()=>{
  const listeners:Rule[]=Array.from({length:72},(_,i)=>({id:'watch.'+i,
    on:{type:'state.changed'},do:[{op:'increment',key:'counter.'+i,amount:1}]}))
  const result=integrate(map,source(listeners),{schema:1})
  assert.equal(result.issues.length,8)
  assert.ok(result.issues.every(f=>f.code==='rule-feedback'&&f.severity==='warning'))
})
