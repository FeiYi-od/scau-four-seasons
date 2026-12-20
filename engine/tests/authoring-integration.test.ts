// A content author starts from a blank map and the public discovery output.
// Nothing here has to import the renderer, avatar or app input handlers.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile,type Input} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Pack} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {ci,repositoryManifest} from '../src/authoring/ci'
import {context,discover} from '../src/authoring/discovery'
import {integrate,IntegrationFailure} from '../src/authoring/integrate'
import {manifest} from '../src/authoring/inventory'
import {ContentWorkspace} from '../src/authoring/project'

await ready()
const json=(file:string)=>JSON.parse(readFileSync(file,'utf8'))
const example=(name:string)=>json('docs/examples/authoring/'+name+'.json')
const workshop=loadSources('workshop')
const batch=(q:object)=>integrate('workshop',workshop,{schema:1,...q})
function reject(run:()=>unknown,code:string){
  try{run()}catch(error){
    assert.ok(error instanceof IntegrationFailure,String(error))
    const issue=error.issues.find(i=>i.code===code)
    assert.ok(issue,JSON.stringify(error.issues))
    return issue
  }
  assert.fail('Expected '+code)
}
function island(map='island'):Input[]{
  const base:Pack={schema:1,id:'shore',map,title:'防波堤',spawn:'shore.pier',entities:[
    {id:'shore.pier',name:'渡口',p:[0,0,-1.1],anchor:{target:[0,.7,0],travel:true}},
    {id:'shore.floor',name:'栈桥',p:[0,-.2,0],body:{mode:'fixed',shape:'box',size:[16,.4,16]}},
    {id:'shore.chair',name:'候船席',p:[0,.24,0],body:{mode:'fixed',shape:'box',size:[.58,.48,.41]},
      view:{kind:'box'},seat:{slots:[{id:'single',at:[0,.24,0],height:.48,depth:.41}]}}
  ]}
  return [{file:'content/packs/shore.json',data:base}]
}

test('discovery / bind a shipped add-on using capabilities on a map with no known IDs',()=>{
  const inputs=island(),root=discover(inputs)
  const map=root.maps[0].id,def=compile(inputs,map),w=new World(def)
  try{
    w.step()
    const addon=json('content/addons/roam.json')
    const bindings:Record<string,string>={},deps=new Set<string>()
    for(const [port,capability] of Object.entries(addon.ports)){
      const query={schema:1,capability,around:{center:'player',radius:4}}
      const node=context(w,inputs,query).items[0]
      bindings[port]=node.id
      deps.add(node.source.pack)
    }
    const review=integrate(map,inputs,{schema:1,base:def.version,changes:[{
      schema:1,id:'boarding.install',author:'ying',addon,
      mount:{schema:1,map,addon:addon.id,bindings,requires:[...deps]},
      verify:{steps:[
        {cmd:{type:'invoke',id:'roam.guide.rest'},ticks:4},
        {cmd:{type:'sit',id:bindings.seat},ticks:190},
        {cmd:{type:'stand'},ticks:90}
      ],expect:[{type:'activity.completed',subject:'roam.rest'},{type:'state.changed',where:{key:'roam.breaks'}}]}
    }]})
    assert.equal(review.impact.costs.apps,1)
    assert.equal(review.order.at(-1)?.mount?.bindings.seat,bindings.seat)
    assert.equal(review.checks[0].evidence[1].fact.data?.value,1)
    assert.equal(inputs.length,1)
    assert.equal(w.state.tick,1)
    assert.equal(w.state.actor.seated,null)
  }finally{w.dispose()}
})

test('discovery / stable filtered pages include app entries, their targets, mounted sources and dependants',()=>{
  const w=new World(compile(workshop,'workshop'))
  try{
    const get=(q:object)=>context(w,workshop,{schema:1,...q})
    const a=get({kind:'entry',limit:2}),b=get({kind:'entry',limit:2,cursor:a.next})
    assert.equal(new Set([...a.items,...b.items].map(i=>i.id)).size,4)
    assert.throws(()=>get({kind:'activity',cursor:a.next}),/stale-cursor/)
    assert.throws(()=>get({kind:'entry',cursor:{...a.next,version:'changed'}}),/stale-cursor/)
    const home=get({id:'roam.guide.home'}).items[0]
    assert.equal(home.parent,'roam.guide')
    assert.equal(home.writable,false)
    assert.match(home.source.file,/addons\/roam\.json/)
    const target=get({id:home.uses[0]}).items[0]
    assert.ok(target.usedBy.includes(home.id))
    assert.ok(target.capabilities.includes('travel'))
    assert.ok(get({kind:'slot',around:{center:'workshop.bench',radius:2}}).items.length>=3)
    assert.equal(get({query:'周转木箱',writable:true}).items[0].id,'workshop.crate')
    assert.throws(()=>get({around:{center:'roam.guide',radius:2}}),/not-spatial/)
  }finally{w.dispose()}
})

test('integrate / dependency order, causal phone actions, real replay and a pinned candidate are deterministic',()=>{
  const input=example('cooperate')
  const a=batch(input)
  const b=batch({...input,expected:a.version,changes:input.changes.reverse()})
  assert.equal(a.version,b.version)
  assert.equal(a.checks[0].proof,b.checks[0].proof)
  const order=a.order.map(p=>p.id)
  assert.ok(order.indexOf('field.weather')<order.indexOf('field.phone'))
  assert.equal(a.impact.costs.deltaPages,0)
  assert.equal(a.impact.costs.deltaBytes,a.impact.costs.logicBytes)
  assert.deepEqual(a.checks[0].evidence.at(-1)?.path.map(e=>e.type),[
    'command.requested','app.invoked','weather.changing','weather.changed','activity.waypoint','activity.completed','state.changed'
  ])
  reject(()=>batch({...input,expected:'a'.repeat(64)}),'version-conflict')
  reject(()=>batch({...input,changes:[input.changes[1]]}),'missing-pack')
  reject(()=>batch({...input,requireCompatible:true}),'incompatible-save')
  reject(()=>batch({...input,budget:{deltaBytes:1}}),'cost-budget')
  input.checks[0].expect[0].where.hour=12
  reject(()=>batch(input),'missing-event')
})

test('integrate / single-package reviewed plans work without publishing, including their authored checks',()=>{
  const workspace=new ContentWorkspace('workshop')
  const reviewed=workspace.preview(example('reading'))
  const r=batch({changes:[reviewed.plan]})
  assert.equal(r.version,reviewed.plan.next.version)
  assert.equal(r.checks[0].proof,reviewed.plan.proof)
  const changed=structuredClone(reviewed.plan)
  changed.proposal.author='unreviewed'
  reject(()=>batch({changes:[changed]}),'plan-mismatch')
  assert.equal(compile(workshop,'workshop').version,reviewed.plan.base.version)
})

test('integrate / different files, different authors, same physical volume',()=>{
  const crate=(author:string)=>({
    schema:1,id:author+'.change',author,map:'workshop',pack:'add.'+author,create:{title:'货物',requires:[]},
    edits:[{op:'add',section:'entities',value:{id:author+'.cargo',name:'货物',p:[4.6,.34,-12.4],
      body:{mode:'fixed',shape:'box',size:[.48,.48,.48]},view:{kind:'crate'}}}]
  })
  const one=crate('one'),two=crate('two')
  assert.equal(batch({changes:[one]}).issues.length,0)
  assert.equal(batch({changes:[two]}).issues.length,0)
  const issue=reject(()=>batch({changes:[one,two]}),'space-conflict')
  assert.deepEqual(new Set(issue.packs as string[]),new Set(['add.one','add.two']))
  assert.equal((issue.authors as unknown[]).length,2)
  const change=(author:string)=>({schema:1,author,id:author+'.tune',pack:'workshop',map:'workshop',
    edits:[{op:'physics',id:'workshop.crate',friction:.53}]})
  reject(()=>batch({changes:[change('one'),change('two')]}),'target-conflict')
})

test('integrate / distinguish disjoint numeric filters from inclusive ranges and incompatible flag types',()=>{
  const rule=(id:string,range:object,mode:string)=>({
    schema:1,id,author:id,map:'workshop',pack:'rules.'+id,create:{title:'降雨条件',requires:[]},
    edits:[{op:'add',section:'rules',value:{id:'rule.'+id,
      on:{type:'body.impact',origin:'physics',where:{speed:range}},do:[{op:'weather',mode}]}}]
  })
  const a=rule('first',{lte:3},'clear'),b=rule('second',{gte:3.01},'rain')
  assert.equal(batch({changes:[a,b]}).issues.length,0)
  reject(()=>batch({changes:[a,rule('third',{gte:3},'rain')]}),'rule-conflict')
  const bad=example('cooperate')
  bad.changes[1].edits.push({op:'add',section:'rules',value:{
    id:'field.conflict',on:{type:'time.changed'},do:[{op:'flag',key:'field.entries',value:true}]
  }})
  reject(()=>batch(bad),'state-kind-conflict')
})

test('CI / two independent maps, explicit removal, presentation-only edits and budgets',()=>{
  const inputs=[...workshop,...island()]
  const baseline=repositoryManifest(inputs)
  const config={schema:1,baseline}
  const clean=ci(inputs,config)
  assert.deepEqual(Object.keys(clean.maps),['island','workshop'])
  const changed=structuredClone(inputs)
  const target=(changed.at(-1)!.data as Pack).entities[2]
  target.view!.color='#0f8c64'
  const result=integrate('island',changed.slice(-1),{schema:1,baseline:baseline.maps.island,requireCompatible:true})
  assert.equal(result.impact.compatible,true)
  assert.deepEqual(result.impact.objects.changed,['shore.chair'])
  target.p=[2,.24,0]
  reject(()=>ci(changed,{...config,maps:{island:{schema:1,requireCompatible:true}}}),'incompatible-save')
  reject(()=>ci(workshop,config),'map-removed')
  assert.ok(ci(workshop,{...config,allowRemoved:['island']}).maps.workshop)
  const stale=structuredClone(baseline)
  stale.maps.island.counts.dynamic++
  reject(()=>ci(inputs,{schema:1,baseline:stale}),'baseline-mismatch')
  const capped=reject(()=>ci(inputs,{...config,maps:{island:{schema:1,budget:{slots:0}}}}),'cost-budget')
  assert.equal(capped.map,'island')
})

test('CI / real campus resource manifest counts compressed pages once and checks mounted changes',()=>{
  const inputs=loadSources('campus'),d=compile(inputs,'campus')
  const before=manifest(d,inputs)
  assert.ok(before.counts.atlasPages>0)
  assert.ok(before.counts.coreMapBytes<before.counts.assetBytes)
  const changed=integrate('campus',inputs,{schema:1,baseline:before,disabled:['roam']})
  assert.deepEqual(changed.impact.packs.removed,['roam'])
  assert.ok(changed.impact.objects.removed.includes('roam.guide.rest'))
  assert.equal(changed.impact.costs.deltaPages,0)
  assert.equal(changed.impact.costs.deltaBytes,changed.impact.costs.logicBytes)
  reject(()=>integrate('campus',inputs,{schema:1,disabled:[d.index[d.spawn].pack]}),'map-base')
})

test('integrate / flag readers declare providers, and uninstalling the last writer is diagnosed',()=>{
  const source=island(),map='island'
  const actor=(name:string,rule:object,requires:string[]=[])=>({
    schema:1,id:'test.'+name,author:name,
    package:{schema:1,id:name,title:name,map,entities:[],requires,rules:[rule]}
  })
  const sourceRule=actor('provider',{id:'signal.power',on:{type:'time.changed'},do:[{op:'flag',key:'power',value:true}]})
  const listener={id:'signal.check',on:{type:'actor.jumped'},when:{key:'power',equals:true},do:[{op:'notice',text:'已通电'}]}
  const unbound=actor('reader',listener)
  reject(()=>integrate(map,source,{schema:1,changes:[sourceRule,unbound]}),'undeclared-dependency')
  const reader=actor('reader',listener,['provider'])
  const installed=[...source,...[sourceRule,reader].map(p=>({file:'content/packs/'+p.package.id+'.json',data:p.package}))]
  const d=compile(installed,map),before=manifest(d,installed)
  assert.deepEqual(before.channels['flag.power'],{writers:['signal.power'],readers:['signal.check']})
  const remove={schema:1,id:'test.remove',author:'su',map,pack:'provider',
    edits:[{op:'remove',section:'rules',id:'signal.power'}]}
  reject(()=>integrate(map,installed,{schema:1,changes:[remove]}),'missing-provider')
})

test('integrate / checks share a global simulation budget and preserve independent input timelines',()=>{
  const checks=Array.from({length:5},(_,i)=>({id:'probe.'+i,steps:[{ticks:1800}]}))
  reject(()=>batch({checks}),'batch-step-budget')
  const time=(hour:number)=>({id:'read.'+hour,steps:[{cmd:{type:'time',hour}}],
    expect:[{type:'time.changed',where:{hour}}]})
  const result=batch({checks:[time(16),time(19)]})
  assert.deepEqual(result.checks.map(c=>c.evidence[0].fact.tick),[1,1])
  assert.notEqual(result.checks[0].proof,result.checks[1].proof)
})
