// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {compile,type Input} from '../src/content/compiler'
import {AddonSchema,mountAddon,portRoles} from '../src/content/addons'
import {World} from '../src/kernel/world'
import {eventCatalog} from '../src/kernel/catalog'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {integrate,IntegrationFailure,prove} from '../src/authoring/integrate'
import {context,discover} from '../src/authoring/discovery'
import {createAuthoring} from '../src/authoring/session'
import {readTrial,rehearse} from '../src/authoring/rehearse'
import {sampling,splitSampling,tank,type Ports} from '../scripts/qa/event-fixture'

await ready()
function host(map='brackish',offset=0){
  const project=tank(map,offset)
  const base:Input[]=[{file:'content/packs/'+project.id+'.json',data:project}]
  const def=compile(base,map),w=new World(def)
  const read=(name:string)=>AddonSchema.parse(JSON.parse(readFileSync('docs/examples/authoring/'+name+'.json','utf8')))
  const tide=read('tidelog'),recorder=read('recorder')
  const ports:Record<string,string>={},requires=new Set<string>()
  try{
    w.step()
    const deck=w.physics.support(w.actor.p,.38,8)!.id
    for(const [name,capability] of Object.entries(tide.ports)){
      const found=context(w,base,{schema:1,capability,around:{center:'player',radius:18}}).items
      const item=capability==='body'?found.find(e=>e.id===deck):found[0]
      assert.ok(item,capability)
      ports[name]=item.id
      requires.add(item.source.pack)
    }
    assert.deepEqual(discover(base).project.ports,portRoles)
    for(const role of portRoles){
      const all=context(w,base,{schema:1,capability:role})
      assert.ok(all.items.every(i=>i.capabilities.includes(role)))
    }
  }finally{w.dispose()}
  const verify=sampling(ports as Ports)
  const changes=[{schema:1,id:'second',author:'marin',addon:recorder,
    mount:{schema:1,map,addon:recorder.id,requires:[tide.id],bindings:{} as Record<string,string>}},
    {schema:1,id:'first',author:'lin',addon:tide,
      mount:{schema:1,map,addon:tide.id,requires:[...requires],bindings:ports}}]
  const source=()=>[...base,...changes.map(({addon,mount})=>mountAddon(mount,addon,
    'content/installs/'+map+'.'+addon.id+'.json','content/addons/'+addon.id+'.json'))]
  const review=()=>integrate(map,base,{schema:1,base:def.version,changes,checks:[{id:'both',...verify}]})
  return {base,map,review,source,changes,verify,ports}
}

test('events / two independent publishers, different hosts, one source and no built-in assets',()=>{
  for(const [map,x] of [['inlet',0],['lock',20]] as const){
    const {review,source,ports,verify}=host(map,x)
    const candidate=review(),d=compile(source(),map)
    assert.equal(candidate.version,d.version)
    assert.deepEqual(candidate.order.map(row=>row.id),[map,'tidelog','recorder'])
    assert.equal(candidate.checks[0].assertions.length,verify.assertions.length)
    assert.ok(d.refs[ports.pool].includes('tidelog.wade'))
    assert.ok(d.refs['tidelog.dip'].includes('recorder.save'))
    const ref=d.index['tidelog.dip']
    assert.equal(ref.file,'content/addons/tidelog.json')
    assert.match(ref.pointer,/^\/content\/rules\//)
    assert.equal(ref.origin,'content/installs/'+map+'.tidelog.json#/bindings')
    const w=new World(d)
    try{
      const run=rehearse(w,readTrial(verify)),events=run.history.events,kinds=eventCatalog(d)
      for(const fact of events){
        assert.ok(kinds[fact.type],fact.type)
        const origins=kinds[fact.type].origins
        if(origins)assert.ok(origins.includes(fact.origin),fact.type)
      }
      const dry=events.filter(e=>e.type==='actor.footstep'&&e.target===ports.deck)
      const wet=events.filter(e=>e.type==='actor.footstep'&&e.data?.water===ports.pool)
      assert.ok(dry.length&&dry.every(e=>!Object.hasOwn(e.data!,'water')))
      assert.ok(wet.length&&wet.every(e=>e.data?.depth&&!Number.isInteger(e.data.depth)))
      assert.equal(w.state.flags['tidelog.wetSteps'],wet.length)
      assert.ok(events.every(e=>e.origin!=='debug'))
      assert.deepEqual(replay(d,run.recording).snapshot,w.save())
    }finally{w.dispose()}
  }
})

test('events / wading or submerged while a rule waits, restore keeps causes without redelivering facts',()=>{
  const {source,map,verify}=host(),d=compile(source(),map),w=new World(d),copy=new World(d)
  try{
    const steps=readTrial(verify).steps,checked:string[]=[]
    for(const [i,row] of steps.entries()){
      if(row.cmd)w.request(row.cmd,'agent')
      for(let n=0;n<row.ticks;n++){
        const incoming=w.step(),trigger=incoming.find(e=>e.type==='dive.started'||
          e.type==='actor.footstep'&&e.data?.water&&!w.state.flags['tidelog.wetSteps'])
        if(!trigger)continue
        checked.push(trigger.type)
        const pending=w.state.timers.find(t=>t.cause===trigger.id)!
        assert.equal(pending.depth,1)
        const checkpoint=w.save()
        copy.load(JSON.parse(JSON.stringify(checkpoint)))
        copy.advance(pending.at-w.state.tick+5)
        const diving=trigger.type==='dive.started'
        const key=diving?'recorder.samples':'tidelog.wetSteps'
        const changes=copy.events.since(checkpoint.seq,{type:'state.changed',where:{key}}).events
        assert.equal(changes.length,1)
        assert.equal(copy.events.since(checkpoint.seq,{type:trigger.type}).events.length,0)
        const line=copy.events.trace(changes[0].id).path
        assert.ok(line.some(e=>e.id===trigger.id&&e.type===trigger.type))
        assert.deepEqual(line.map(e=>e.type),diving?
          ['command.requested','dive.started','custom.tidelog.reading','state.changed']:['actor.footstep','state.changed'])
        assert.equal(changes[0].data?.depth,diving?2:1)
        assert.deepEqual(replay(d,copy.recording).snapshot,copy.save())
        if(diving){
          // The delayed reading arrives during the following idle step.
          assert.ok(!steps[i+1]?.cmd&&i+2<steps.length)
          copy.advance(row.ticks-1-n+steps[i+1].ticks-(copy.state.tick-w.state.tick))
          for(const step of steps.slice(i+2)){if(step.cmd)copy.request(step.cmd,'agent');copy.advance(step.ticks)}
          assert.equal(copy.state.flags['tidelog.rounds'],1)
          assert.equal(copy.state.flags['recorder.samples'],1)
        }
      }
    }
    assert.deepEqual(checked,['actor.footstep','dive.started'])
    assert.equal(w.state.flags['tidelog.rounds'],1)
  }finally{copy.dispose();w.dispose()}
})

test('events / common origin and link mistakes fail before publication and identify the owner',()=>{
  function rejected(change:(data:ReturnType<typeof host>)=>void,code:string){
    const sample=host()
    change(sample)
    assert.throws(sample.review,(error:unknown)=>{
      assert.ok(error instanceof IntegrationFailure)
      const issue=error.issues.find(i=>i.code===code)
      assert.ok(issue,JSON.stringify(error.issues))
      assert.ok(Array.isArray(issue.authors)&&issue.authors.length)
      return true
    })
  }
  rejected(({ports})=>{ports.pool=ports.deck},'incompatible-binding')
  rejected(({ports})=>{ports.deck=ports.tray},'incompatible-binding')
  rejected(({changes})=>{changes[0].mount.requires=[]},'undeclared-dependency')
  const mutate=(patch:object)=>({changes}:ReturnType<typeof host>)=>{
    const row=changes[0].addon.content.rules![0] as {on:object}
    Object.assign(row.on,patch)
  }
  rejected(mutate({where:{rule:'tidelog.stable'}}),'invalid-event-source')
  rejected(mutate({where:{payload:'unpublished'}}),'unknown-event-field')
  rejected(mutate({origin:'physics'}),'unknown-event-origin')
})

test('events / paused author previews are reversible and cannot fake a passing zero count with a wrong origin',()=>{
  const {source,map,verify}=host(),w=new World(compile(source(),map))
  try{
    w.advance(10)
    const api=createAuthoring(w,()=>true),before=w.save()
    const proposal={schema:1,id:'fieldcheck',author:'marin',base:api.status().base,...verify}
    assert.throws(()=>api.preview({...proposal,assertions:[{kind:'count',equals:0,
      on:{type:'actor.footstep',origin:'agent'}}]}),/unknown-assertion-origin/)
    const plan=api.preview(proposal)
    assert.deepEqual(w.save(),before)
    const receipt=api.commit(plan)
    assert.equal(w.state.flags['recorder.samples'],1)
    assert.equal(w.state.flags['tidelog.rounds'],1)
    api.rollback(receipt)
    assert.deepEqual(w.state,before.state)
  }finally{w.dispose()}
})

test('events / a saved prefix can explain a new effect but never fulfill the whole assertion',()=>{
  const {source,map,ports}=host(),d=compile(source(),map),w=new World(d)
  try{
    const {first,rest}=splitSampling(ports as Ports)
    const checkpoint=rehearse(w,readTrial(first)).snapshot
    const result=prove(d,'second',readTrial(rest),checkpoint)
    assert.deepEqual(result.checkpoint,{seq:checkpoint.seq,tick:checkpoint.state.tick})
    const path=result.assertions[0].facts
    assert.deepEqual(path.map(f=>f.type),['command.requested','dive.started','custom.tidelog.reading','state.changed'])
    assert.deepEqual(path.map(f=>'from' in f?f.from:null),['checkpoint','checkpoint',null,null])
    const rerun=replay(d,result.recording)
    assert.ok(rerun.history.events.every(e=>e.id>checkpoint.seq))
    assert.equal(rerun.snapshot.state.flags['recorder.samples'],1)
    const cause={kind:'cause',from:'checkpoint',events:[{type:'dive.started'},{type:'custom.tidelog.reading'}]}
    const denied=(value:object,reason:RegExp)=>assert.throws(()=>prove(d,'second',
      readTrial({steps:rest.steps,assertions:[value]}),checkpoint),reason)
    denied({...cause,events:[{type:'command.requested'},{type:'dive.started'}]},/assertion-cause/)
    denied({...cause,from:undefined},/assertion-cause/)
    denied({...cause,within:71},/assertion-cause/)
    denied({...cause,ticks:[1,3]},/assertion-cause/)
    denied({...cause,from:'unknown'},/invalid-cause-origin/)
    denied({...cause,kind:'order'},/extra-field/)
    assert.throws(()=>prove(d,'second',readTrial(rest),{...checkpoint,version:'older'}),/incompatible-save/)
    const noAncestors=structuredClone(checkpoint)
    noAncestors.transient!.parents=[]
    assert.throws(()=>prove(d,'second',readTrial(rest),noAncestors),/assertion-cause/)
  }finally{w.dispose()}
})
