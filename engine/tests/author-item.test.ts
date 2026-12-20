// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {batchSchema} from '../src/authoring/batch'
import {context} from '../src/authoring/discovery'
import {integrate} from '../src/authoring/integrate'
import {ContentWorkspace} from '../src/authoring/project'
import {createAuthoring} from '../src/authoring/session'
import {mountAddon} from '../src/content/addons'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {PackSchema} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'

await ready()
const read=(path:string):unknown=>JSON.parse(readFileSync(path,'utf8'))
const sample=batchSchema.parse(read('.agents/skills/wushan-item/assets/duet.json'))
const [objects,logic]=sample.changes!
assert('package' in objects && 'mount' in logic)
const pack=objects.package,map=pack.map
const file='content/packs/'+pack.id+'.json'
const origin='content/addons/'+logic.addon.id+'.json'
const install='content/installs/'+map+'.'+logic.addon.id+'.json'
// A local installation of this example must not register it a second time.
const base=loadSources(map).filter(s=>s.file!==file&&s.file!==install)
const addon=mountAddon(logic.mount,logic.addon,install,origin)
const sources=(data=pack)=>[...base,{file,data},addon]
const def=compile(sources(),map)
const [trial]=sample.checks!
const [mint,coral]=pack.entities.map(e=>e.id)
const tool=(w:World,id:string)=>w.equipment().find(u=>u.id===id)!

function tempRoom(run:(root:string)=>void){
  const root=mkdtempSync(join(tmpdir(),'wushan-item-'))
  try{
    mkdirSync(join(root,'content/packs'),{recursive:true})
    mkdirSync(join(root,'public/models'),{recursive:true})
    const art='public/models/workshop.glb.gz'
    copyFileSync(art,join(root,art))
    run(root)
  }finally{rmSync(root,{recursive:true,force:true})}
}

test('item author / install candidate links both contacts, proves the last tap and replays without publishing',()=>{
  tempRoom(root=>{
    const review=integrate(map,base,sample,root)
    assert.equal(review.version,def.version)
    assert.deepEqual(review.issues,[])
    assert.deepEqual(review.order.find(row=>row.id===logic.addon.id)?.mount?.bindings,{first:mint,second:coral})
    const check=review.checks[0]
    assert.equal(check.id,trial.id)
    const result=replay(def,check.recording)
    assert.equal(result.snapshot.state.flags['duet.rounds'],1)
    assert.deepEqual(result.history.events.filter(e=>e.type==='device.used').map(e=>[
      e.subject,e.target,e.data?.hand,e.data?.index,e.origin,
    ]),[['player',mint,'left',1,'physics'],['player',coral,'right',1,'physics']])
    assert.deepEqual(check.evidence.at(-1)?.path.map(e=>e.type),[
      'command.requested','device.triggered','device.used','activity.waypoint','activity.completed','custom.duet.finished',
    ])
  })
  const w=new World(def)
  try{
    const node=(id:string)=>context(w,sources(),{schema:1,id}).items[0]
    const body=node(mint),activity=node('duet.round')
    assert.equal(body.source.file,file)
    assert.equal(body.source.pointer,'/entities/0')
    for(const role of ['grip','tool.prop','pair.prop'])assert(body.capabilities.includes(role))
    const pairs=context(w,sources(),{schema:1,capability:'pair.prop',pack:pack.id}).items
    assert.deepEqual(pairs.map(e=>e.id).sort(),[mint,coral].sort())
    assert(body.usedBy.includes(activity.id))
    assert.equal(body.writeTarget,mint)
    assert.equal(activity.source.file,origin)
    assert.equal(activity.source.origin,install+'#/bindings')
    assert.equal(activity.writable,false)
    assert.deepEqual(activity.uses,[mint,coral])
    assert.deepEqual(w.explain(mint)?.references,body.usedBy)
  }finally{w.dispose()}
})

test('item author / preview changes neither hands nor event stream, a paused commit and undo restore the pair',()=>{
  const w=new World(def)
  try{
    let paused=false
    const editor=createAuthoring(w,()=>paused),before=w.save(),live:string[]=[]
    w.events.subscribe(batch=>live.push(...batch.map(e=>e.type)))
    const preview=editor.preview({schema:1,author:'练习者',base:editor.status().base,...trial})
    assert.deepEqual(w.save(),before)
    assert.deepEqual(live,[])
    assert.equal(preview.changes.flags['duet.rounds'],1)
    assert.equal(preview.changes.actor.after.held,mint)
    assert.equal(preview.changes.actor.after.device?.offhand?.id,coral)
    assert.throws(()=>editor.commit(preview),/pause-required/)
    paused=true
    const receipt=editor.commit(preview)
    for(const [id,hand,partner] of [[mint,'left',coral],[coral,'right',mint]]){
      const row=tool(w,id)
      assert.equal(row.kind,'prop')
      assert.equal(row.partner,partner)
      assert.equal(row.side,hand)
      assert.deepEqual(row.hands,[hand])
      assert.equal(row.uses,1)
      assert.equal(w.physics.looseBounds(id).held,true)
    }
    assert.equal(w.state.flags['duet.rounds'],1)
    assert.deepEqual(live,['author.committed'])
    editor.rollback(receipt)
    assert.deepEqual(live,['author.committed','author.rolled-back'])
    assert.deepEqual(w.save().state,before.state)
    assert.deepEqual(w.save().objects,before.objects)
    assert.equal(tool(w,mint).held,false)
    assert.equal(tool(w,coral).uses,0)
    assert.throws(()=>editor.rollback(receipt),/unknown-ticket/)
  }finally{w.dispose()}
})

test('item author / only successful uses count, dropping one body preserves the other hand and its own history',()=>{
  const w=new World(def)
  try{
    w.advance(30)
    w.run({type:'equip',id:mint,hand:'left',partner:coral},'agent')
    w.advance(30)
    assert.equal(tool(w,mint).side,'left')
    assert.equal(tool(w,coral).side,'right')
    w.run({type:'activate',hand:'left'},'agent')
    assert.equal(tool(w,mint).pending,true)
    w.run({type:'aim',raised:false},'agent')
    w.advance(30)
    assert.equal(w.events.since(0,{type:'device.interrupted',target:mint}).events.length,1)
    assert.equal(tool(w,mint).uses,0)
    w.run({type:'aim',raised:true},'agent')
    w.advance(45)
    for(let i=0;i<3;i++){w.run({type:'activate'},'agent');w.advance(24)}
    assert.deepEqual(w.events.since(0,{type:'device.used'}).events.map(e=>e.target),[mint,coral,mint])
    w.run({type:'drop',hand:'left'},'agent')
    assert.equal(tool(w,mint).held,false)
    assert.equal(tool(w,mint).uses,2)
    assert.equal(tool(w,coral).partner,undefined)
    assert.equal(tool(w,coral).side,'right')
    assert.equal(tool(w,coral).uses,1)
    const denied=w.run({type:'activate',hand:'left'},'agent').find(e=>e.type==='command.rejected')
    assert.equal(denied?.data?.reason,'empty-hand')
    assert.equal(tool(w,coral).uses,1)
    assert.equal(w.state.flags['duet.rounds'],undefined)
  }finally{w.dispose()}
})

test('item author / pair.prop rejects a plain grip, aliasing both ports and a tool without pairing',()=>{
  for(const second of ['workshop.ball',mint]){
    const bad=mountAddon({...logic.mount,requires:[pack.id,'workshop'],bindings:{first:mint,second}},
      logic.addon,install,origin)
    assert.throws(()=>compile([...base,{file,data:pack},bad],map),/incompatible-binding/)
  }
  const single=structuredClone(pack)
  single.entities[1].grip!.handling!.paired=false
  assert.throws(()=>compile(sources(single),map),/incompatible-binding/)
})

test('item author / invalid sockets fail at compile time, an incompatible pair never attaches halfway',()=>{
  const broken=structuredClone(pack)
  const g=broken.entities[1].grip!
  delete g.sockets
  assert.throws(()=>compile(sources(broken),map),/tool-sockets/)
  const single=structuredClone(pack)
  single.entities[1].grip!.handling!.paired=false
  const generic=mountAddon(logic.mount,{...logic.addon,ports:{first:'grip',second:'grip'}},install,origin)
  const w=new World(compile([...base,{file,data:single},generic],map))
  try{
    const errors=w.run({type:'equip',id:mint,partner:coral},'agent')
    assert.equal(errors.find(e=>e.type==='command.rejected')?.data?.reason,'incompatible-grips')
    assert.equal(w.actor.held,null)
    for(const id of [mint,coral])assert.equal(tool(w,id).held,false)
  }finally{w.dispose()}
})

test('item author / file CAS changes reach without stripping the grip and restores the original bytes',()=>{
  tempRoom(root=>{
    const path=join(root,file),original=JSON.stringify(pack,null,2)+'\n'
    writeFileSync(path,original)
    const current=()=>PackSchema.parse(read(path))
    const load=()=>sources(current())
    const editor=new ContentWorkspace(map,{root,load})
    const {id:_,...verify}=trial
    const request={schema:1,id:'duet.reach',map,author:'道具作者',pack:pack.id,
      edits:[{op:'physics',id:mint,reach:1.3}],verify}
    const first=editor.preview(request)
    const concurrent=editor.preview({...request,id:'duet.other',edits:[{op:'physics',id:mint,reach:1.1}]})
    assert.equal(readFileSync(path,'utf8'),original)
    assert.equal(first.plan.base.version,def.version)
    assert.equal(first.changes.flags['duet.rounds'],1)
    const {receipt}=editor.commit(first.plan)
    assert.deepEqual(current().entities[0].grip,{...pack.entities[0].grip,reach:1.3})
    assert.throws(()=>editor.commit(concurrent.plan),/version-conflict/)
    assert.throws(()=>editor.rebase(concurrent.plan),/target-conflict/)
    const edited=compile(load(),map,{root})
    assert.equal(edited.version,first.plan.next.version)
    assert.deepEqual(replay(edited,first.recording).history,first.history)
    editor.rollback(receipt)
    assert.equal(readFileSync(path,'utf8'),original)
    assert.equal(compile(load(),map,{root}).version,def.version)
  })
})
