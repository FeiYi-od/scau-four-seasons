// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {ContentWorkspace} from '../src/authoring/project'
import {integrate} from '../src/authoring/integrate'

await ready()
const map='studio'
const slab=(id:string,x:number,h=.5,y=h/2)=>({id,name:id,p:[x,y,0],body:{mode:'fixed',shape:'box',size:[.8,h,.8]},view:{kind:'box'}})
const rule=(id:string,key=id)=>({id,on:{type:'time.changed'},do:[{op:'increment',key,amount:1}]})
const initial={schema:1,id:'base',title:'底板',map,spawn:'entry',entities:[
  {id:'entry',name:'起点',p:[0,0,2],anchor:{target:[0,1,-2],travel:true}},
  {id:'floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[10,.2,10]}},
  slab('left',-3),slab('right',3)
],rules:[rule('first'),rule('middle'),rule('last')]}
const update=(id:string,edits:object[],pack='base',create?:string[])=>({
  schema:1,id,map,pack,author:id.split('.')[0],edits,...(create?{create:{title:pack,requires:create}}:{})
})
const add=(value:object,section='rules')=>({op:'add',section,value})
const tune=(id:string,value:number)=>({op:'physics',id,friction:value})
const check={steps:[{cmd:{type:'time',hour:19},ticks:4}],assertions:[{kind:'flag',key:'middle',equals:1}]}
const undo=(receipt:object,id='ana.undo')=>({schema:1,id,author:'ana',receipt,verify:check})
function fresh(){
  mkdirSync('local',{recursive:true})
  const root=mkdtempSync(resolve('local/inverse-')),directory=join(root,'content/packs')
  mkdirSync(directory,{recursive:true})
  const file=(pack='base')=>join(directory,pack+'.json')
  writeFileSync(file(),JSON.stringify(initial))
  const load=()=>readdirSync(directory).filter(f=>f.endsWith('.json')).map(f=>({
    file:'content/packs/'+f,data:JSON.parse(readFileSync(join(directory,f),'utf8'))
  }))
  const workspace=new ContentWorkspace(map,{root,load})
  const commit=(tx:object)=>workspace.commit(workspace.preview(tx).plan)
  const review=(...changes:object[])=>integrate(map,load(),{schema:1,changes},root)
  const def=()=>compile(load(),map,{root})
  return {workspace,root,file,commit,def,review,cleanup:()=>rmSync(root,{recursive:true,force:true})}
}
const scenario=(name:string,fn:(ctx:ReturnType<typeof fresh>)=>void|Promise<void>)=>test('inverse / '+name,async()=>{
  const ctx=fresh()
  try{await fn(ctx)}finally{ctx.cleanup()}
})

scenario('out-of-order undo keeps a later edit in the same file and is itself reversible',({workspace:w,commit,file,def,review})=>{
  const ana=commit(update('ana.first',[tune('left',.15)]))
  commit(update('bo.second',[tune('right',.81)]))
  const combined=readFileSync(file())
  assert.throws(()=>w.rollback(ana.receipt),/version-conflict/)
  const inverse=w.inverse(undo(ana.receipt))
  assert.equal(inverse.inverse?.exact,false)
  assert.equal(inverse.plan.inverseOf?.id,ana.receipt.id)
  assert.equal(inverse.assertions[0].kind,'flag')
  assert.equal(review(inverse.plan).version,inverse.plan.next.version)
  const extra=update('chen.third',[add(rule('extra'))])
  const team=review(inverse.plan,extra)
  assert.deepEqual(readFileSync(file()),combined)
  const published=w.commit(inverse.plan)
  assert.equal(published.event.inverseOf?.digest,ana.receipt.digest)
  assert.equal(def().entities.find(e=>e.id==='left')?.body?.friction,undefined)
  assert.equal(def().entities.find(e=>e.id==='right')?.body?.friction,.81)
  assert.equal(def().version,inverse.plan.next.version)
  const third=commit(extra)
  assert.equal(def().version,team.version)
  w.rollback(third.receipt)
  w.rollback(published.receipt)
  assert.deepEqual(readFileSync(file()),combined)
})

scenario('restoring a removed middle rule preserves dispatch order and later additions',({workspace:w,commit,def,review})=>{
  const a=commit(update('ana.remove',[{op:'remove',section:'rules',id:'middle'}]))
  commit(update('bo.append',[add(rule('fourth'))]))
  const draft=w.inverse(undo(a.receipt))
  const output=review(draft.plan)
  w.commit(draft.plan)
  assert.equal(def().version,output.version)
  assert.deepEqual(def().rules.map(r=>r.id),['first','middle','last','fourth'])
})

scenario('same-target adoption, ABA, manual rewrites, bad receipts and stale approvals are rejected',({workspace:w,commit,file})=>{
  // Start with the optional field already present so the last writer can
  // reproduce the exact bytes, not just the same compiled value.
  commit(update('editor.seed',[tune('left',.17)]))
  const a=commit(update('ana.first',[tune('left',.23)]))
  const original=readFileSync(file())
  assert.throws(()=>w.inverse(undo({...a.receipt,digest:'0'.repeat(64)})),/receipt-mismatch/)
  assert.throws(()=>w.inverse({...undo(a.receipt),original:'replace everything'}))
  const prior=w.inverse(undo(a.receipt))
  const manual=JSON.parse(original.toString())
  manual.entities[2].name='another owner'
  writeFileSync(file(),JSON.stringify(manual))
  assert.throws(()=>w.inverse(undo(a.receipt)),/target-conflict/)
  writeFileSync(file(),original)
  const b=commit(update('bo.adopt',[tune('left',.8)]))
  assert.throws(()=>w.inverse(undo(a.receipt)),/target-conflict/)
  const c=commit(update('chen.restore',[tune('left',.23)]))
  assert.deepEqual(readFileSync(file()),original)
  assert.throws(()=>w.inverse(undo(a.receipt)),/target-conflict/)
  assert.throws(()=>w.rollback(a.receipt),/target-conflict/)
  assert.throws(()=>w.commit(prior.plan),/target-conflict/)
  w.rollback(c.receipt);w.rollback(b.receipt)
  assert.deepEqual(w.inverse(undo(a.receipt)).plan,prior.plan)
  const d=commit(update('dan.move',[tune('right',.29)]))
  assert.throws(()=>w.commit(prior.plan),/version-conflict/)
  const fresh=w.rebase(prior.plan)
  assert.equal(fresh.plan.base.version,d.event.to.version)
  assert.notEqual(fresh.plan.digest,prior.plan.digest)
  w.commit(fresh.plan)
})

scenario('remove an untouched created package, preserve unrelated packs, reject active dependants',({workspace:w,commit,file,review,def})=>{
  const a=commit(update('ana.create',[add(rule('bonus'))],'gifts',[]))
  commit(update('bo.second',[tune('right',.82)]))
  const backup=readFileSync(file('gifts')),other=readFileSync(file())
  const dependent=commit(update('chen.consume',[add(rule('scored'))],'score',['gifts']))
  assert.throws(()=>w.inverse(undo(a.receipt)),/missing-pack/)
  assert.deepEqual(readFileSync(file('gifts')),backup)
  w.rollback(dependent.receipt)
  const inverse=w.inverse(undo(a.receipt))
  assert(inverse.inverse?.removePack)
  assert.equal(inverse.plan.next.source,null)
  const candidate=review(inverse.plan)
  const published=w.commit(inverse.plan)
  assert.equal(def().version,candidate.version)
  assert(!existsSync(file('gifts')))
  assert.deepEqual(readFileSync(file()),other)
  w.rollback(published.receipt)
  assert.deepEqual(readFileSync(file('gifts')),backup)
  commit(update('da.add',[add(rule('keep'))],'gifts'))
  const keep=w.inverse(undo(a.receipt,'ana.own'))
  assert(!keep.inverse?.removePack)
  w.commit(keep.plan)
  assert.deepEqual(def().rules.map(r=>r.id),['first','middle','last','keep'])
})

scenario('without explicit links, another author’s box still holds a physical claim on its platform',({workspace:w,commit,file})=>{
  const table=commit(update('ana.table',[add(slab('table',0,.75),'entities')],'equipment',[]))
  const box=commit(update('bo.case',[add(slab('case',0,.25,.875),'entities')],'props',[]))
  assert.throws(()=>w.inverse(undo(table.receipt)),(e:unknown)=>{
    const err=e as {message:string;detail:{id:string;other:string}}
    return err.message==='support-conflict'&&err.detail.id==='case'&&err.detail.other==='table'
  })
  assert(existsSync(file('equipment')))
  w.rollback(box.receipt)
  w.commit(w.inverse(undo(table.receipt)).plan)
  assert(!existsSync(file('equipment')))
})

scenario('two real CLI writers race; only one publishes and the other can review, rebase and undo',async({workspace:w,root,def})=>{
  const cli=(operation:string,input:object)=>new Promise<{ok:boolean;data?:unknown;error?:string}>((resolveReply,reject)=>{
    const proc=spawn(process.execPath,['--import',resolve('node_modules/tsx/dist/loader.mjs'),
      resolve('scripts/agent.ts'),map,operation],{cwd:root})
    let out='',err=''
    proc.stdout.on('data',data=>out+=data)
    proc.stderr.on('data',data=>err+=data)
    proc.on('error',reject)
    proc.on('close',code=>{
      try{const reply=JSON.parse(out);assert.equal(code,reply.ok?0:1);resolveReply(reply)}
      catch(e){reject(new Error(String(e)+'\n'+out.slice(-300)+err.slice(-300)))}
    })
    proc.stdin.end(JSON.stringify(input))
  })
  const plans=[w.preview(update('ana.race',[tune('left',.31)])).plan,w.preview(update('bo.race',[tune('right',.77)])).plan]
  const replies=await Promise.all(plans.map(plan=>cli('commit',plan)))
  assert.equal(replies.filter(r=>r.ok).length,1,JSON.stringify(replies))
  const winner=replies.findIndex(r=>r.ok),loser=1-winner
  assert(['workspace-busy','version-conflict'].includes(replies[loser].error!))
  const retry=w.rebase(plans[loser])
  w.commit(retry.plan)
  const published=replies[winner].data as ReturnType<ContentWorkspace['commit']>
  const plan=await cli('inverse',undo(published.receipt))
  assert(plan.ok)
  const receipt=await cli('commit',plan)
  assert(receipt.ok)
  const actual=def().entities.filter(e=>['left','right'].includes(e.id)).map(e=>e.body?.friction)
  assert.equal(actual[winner],undefined)
  assert.equal(actual[loser],[.31,.77][loser])
  assert((await cli('rollback',receipt)).ok)
})
