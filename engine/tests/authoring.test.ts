import {test} from 'node:test'
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {copyFileSync,existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {roster} from '../src/systems/community/portraits'
import {context} from '../src/authoring/discovery'
import {replay} from '../src/kernel/replay'
import {ContentWorkspace} from '../src/authoring/project'
import {integrate} from '../src/authoring/integrate'
import {proposal,schema} from '../src/authoring/edits'

await ready()
const json=(name:string)=>JSON.parse(readFileSync(name,'utf8'))
const example=(name:string)=>json('docs/examples/authoring/'+name+'.json')
function fixture(){
  mkdirSync('local',{recursive:true})
  const root=mkdtempSync(resolve('local','author-test-'))
  const packs=join(root,'content/packs')
  mkdirSync(packs,{recursive:true})
  mkdirSync(join(root,'public/models'),{recursive:true})
  const model='public/models/workshop.glb.gz'
  copyFileSync(model,join(root,model))
  for(const name of ['workshop','workshop.routes','workshop.move']){
    const file='content/packs/'+name+'.json'
    copyFileSync(file,join(root,file))
  }
  const load=()=>readdirSync(packs).filter(f=>f.endsWith('.json')).map(f=>({
    file:'content/packs/'+f,data:json(join(packs,f))
  }))
  const workspace=new ContentWorkspace('workshop',{root,load})
  const def=()=>compile(load(),'workshop',{root})
  return {root,workspace,packs,def,load,base:join(packs,'workshop.json'),cleanup:()=>rmSync(root,{force:true,recursive:true})}
}
function scenario(title:string,fn:(ctx:ReturnType<typeof fixture>)=>void|Promise<void>){
  test('author / '+title,async()=>{
    const ctx=fixture()
    try{await fn(ctx)}finally{ctx.cleanup()}
  })
}
const tune=(id:string,object:string,friction:number)=>({
  schema:1,id,author:id.split('.')[0],map:'workshop',pack:'workshop',
  edits:[{op:'physics',id:object,friction}]
})
const box=tune('lin.box','workshop.crate',.37)
const ball=tune('yu.ball','workshop.ball',.81)

scenario('standalone reading pack compiles, plays, replays and rolls back without modifying the base',ctx=>{
  const {workspace:w,def,packs,base}=ctx
  const path=join(packs,'workshop.reading.json')
  const source=readFileSync(base),original=def()
  const review=w.preview(example('reading'))
  assert.equal(existsSync(path),false)
  assert.equal(review.plan.base.version,original.version)
  assert.deepEqual(w.history(),[])
  assert.equal(review.impact.cost.after.slots,review.impact.cost.before.slots+2)
  assert.deepEqual(review.impact.edits.find(e=>e.id==='reading.bench.left')?.referencedBy,['reading.rest'])
  assert.equal(review.changes.flags['reading.visits'],1)
  assert.equal(review.recording.ticks,284)
  assert.throws(()=>replay(original,review.recording),/version-conflict/)
  const {receipt,event}=w.commit(JSON.parse(JSON.stringify(review.plan)))
  assert.equal(event.type,'content.committed')
  assert.deepEqual(source,readFileSync(base))
  assert.ok(existsSync(path))
  const published=def()
  assert.equal(published.version,review.plan.next.version)
  assert.deepEqual(replay(published,review.recording).history,review.history)
  const occupied=review.history.events.find(e=>e.type==='seat.occupied')!
  const completed=review.history.events.find(e=>e.type==='activity.completed')!
  const changed=review.history.events.find(e=>e.type==='state.changed')!
  assert.equal(review.history.events.find(e=>e.type==='activity.progress')?.cause,occupied.id)
  assert.equal(changed.cause,completed.id)
  assert.throws(()=>w.commit(review.plan),/duplicate-transaction/)
  assert.throws(()=>w.rollback({...receipt,digest:'0'.repeat(64)}),/receipt-mismatch/)
  assert.throws(()=>w.rollback({...receipt,original:'untrusted'}))
  assert.equal(w.rollback(receipt).event.type,'content.rolled-back')
  assert.equal(existsSync(path),false)
  assert.equal(def().version,original.version)
  assert.throws(()=>w.rollback(receipt),/not-committed/)
  const history=w.history('reading.first')
  assert.ok(!Array.isArray(history))
  assert.deepEqual(history.events.map(e=>e.type),['content.committed','content.rolled-back'])
})

scenario('stale writers rebase distinct targets, detect same-host edits and preserve exact original bytes',ctx=>{
  const {workspace:w,base}=ctx
  const original=readFileSync(base)
  const first=w.preview(box),parallel=w.preview(ball)
  const conflicting=w.preview(tune('su.box','workshop.crate',.62))
  const a=w.commit(first.plan)
  assert.throws(()=>w.commit(parallel.plan),/version-conflict/)
  assert.throws(()=>w.rebase(conflicting.plan),/target-conflict/)
  const retry=w.rebase(parallel.plan)
  assert.equal(retry.plan.base.version,first.plan.next.version)
  assert.notEqual(retry.plan.digest,parallel.plan.digest)
  const b=w.commit(retry.plan)
  const props=ctx.def().entities
  assert.equal(props.find(e=>e.id==='workshop.crate')?.body?.friction,.37)
  assert.equal(props.find(e=>e.id==='workshop.ball')?.body?.friction,.81)
  assert.throws(()=>w.rollback(a.receipt),/version-conflict/)
  w.rollback(b.receipt)
  w.rollback(a.receipt)
  assert.deepEqual(readFileSync(base),original)
})

scenario('a changed proposal, whitespace-only external saves and an occupied write lock fail closed',ctx=>{
  const {workspace:w,base,root}=ctx
  const {plan}=w.preview(box)
  const changed=structuredClone(plan)
  changed.proposal.author='other'
  assert.throws(()=>w.commit(changed),/plan-mismatch/)
  const folder=join(root,'local/authoring')
  mkdirSync(folder,{recursive:true})
  const lock=join(folder,'write.lock')
  writeFileSync(lock,'in use')
  assert.throws(()=>w.commit(plan),/workspace-busy/)
  assert.equal(readFileSync(lock,'utf8'),'in use')
  rmSync(lock)
  const text=readFileSync(base,'utf8')+'\n'
  writeFileSync(base,text)
  assert.throws(()=>w.commit(plan),/source-conflict/)
  const {receipt}=w.commit(w.rebase(plan).plan)
  const edited=readFileSync(base,'utf8')+'\n'
  writeFileSync(base,edited)
  assert.throws(()=>w.rollback(receipt),/source-conflict/)
  assert.equal(readFileSync(base,'utf8'),edited)
})

scenario('Rapier rejects overlap, suspended props, invalid slots and travel blockers with no partial result',ctx=>{
  const {workspace:w,base}=ctx
  const before=readFileSync(base)
  assert.throws(()=>w.preview(example('conflict')),{code:'space-conflict',detail:{
    id:'workshop.crate',point:[0,.35,-4.6],blockedBy:'workshop.bench',source:ctx.def().index['workshop.bench']
  }})
  const edit=(...edits:unknown[])=>w.preview({...box,edits})
  assert.throws(()=>edit({op:'move',id:'workshop.ball',p:[0,35,0]}),/unsupported/)
  assert.throws(()=>edit({op:'move',id:'workshop.crate',p:[-3.2,.36,7.2]}),/anchor-blocked/)
  const slot={id:'new',at:[.02,.24,0],height:.48,depth:.41}
  assert.throws(()=>edit({op:'seat.add',id:'workshop.bench',slot}),/seat-spacing/)
  assert.throws(()=>edit({op:'seat.add',id:'workshop.bench',slot:{...slot,at:[.99,0,0]}}),/seat-surface/)
  assert.throws(()=>edit({op:'seat.remove',id:'workshop.bench',slotId:'elsewhere'}),/unknown-seat/)
  assert.throws(()=>edit(...box.edits,{op:'move',id:'workshop.door',p:[1,1,1]}),/source-owned/)
  assert.throws(()=>edit({op:'remove',section:'entities',id:'workshop.bench'}),/missing-reference/)
  assert.throws(()=>w.preview({...box,budget:{dynamic:1}}),/cost-budget/)
  assert.throws(()=>w.preview({...box,verify:{steps:[{ticks:1}],expect:[{type:'seat.occupied'}]}}),/missing-event/)
  assert.deepEqual(readFileSync(base),before)
  assert.deepEqual(w.history(),[])
})

scenario('rules cannot introduce contradictory outcomes or unbounded signal chains',({workspace:w})=>{
  const add=(id:string,type:string,effect:object)=>({op:'add',section:'rules',value:{id,on:{type},do:[effect]}})
  const draft={...box,pack:'workshop.rules',create:{title:'通知',requires:['workshop']}}
  const flag=(value:boolean)=>({op:'flag',key:'check',value})
  assert.throws(()=>w.preview({...draft,edits:[
    add('demo.first','seat.occupied',flag(true)),add('demo.second','seat.occupied',flag(false))
  ]}),/rule-conflict/)
  assert.throws(()=>w.preview({...draft,edits:[
    add('demo.first','custom.a',{op:'signal',type:'custom.b'}),
    add('demo.second','custom.b',{op:'signal',type:'custom.a'})
  ]}),/signal-cycle/)
  const cross=example('reading')
  cross.create.requires=[]
  cross.edits.push(add('demo.gate','custom.test',{op:'gate',entity:'workshop.door',mode:'open'}))
  assert.throws(()=>w.preview(cross),/undeclared-dependency/)
})

scenario('strict IDs, typed operations and source ownership limit writes to canonical JSON packs',ctx=>{
  const {workspace:w,packs,root}=ctx
  assert.match(schema().$schema as string,/2020-12/)
  assert.throws(()=>proposal.parse({...box,pack:'../private'}))
  assert.throws(()=>w.preview({...box,pack:'workshop.constructor'}))
  assert.throws(()=>w.preview({...box,path:'content/packs/other.json'}))
  assert.throws(()=>w.preview({...box,map:'campus'}),/map-conflict/)
  assert.throws(()=>w.preview({...box,verify:{steps:[{cmd:{type:'debug.pose',p:[0,0,0],yaw:0}}]}}),/debug-only/)
  const target=join(root,'unrelated.json')
  writeFileSync(target,'{}')
  symlinkSync(target,join(packs,'workshop.reading.json'))
  assert.throws(()=>w.preview(example('reading')),/unsafe-file/)
  assert.equal(readFileSync(target,'utf8'),'{}')
})

test('author / real campus bench can be fixed and re-slotted, Blender-generated venue remains read-only',()=>{
  const c=new ContentWorkspace('campus'),draft=example('freight')
  const review=c.preview(draft)
  assert.equal(review.impact.cost.after.dynamic,review.impact.cost.before.dynamic-1)
  assert.equal(review.impact.cost.after.slots,review.impact.cost.before.slots-1)
  assert.equal(review.impact.edits.find(e=>e.id==='freight.bench.middle')?.after,null)
  assert.throws(()=>c.preview({...draft,pack:'arena'}),/source-owned/)
})

scenario('the JSON-only CLI accepts its own output, including review, replay, inspect, history and undo',async ctx=>{
  // A synchronous parent can stall in the pipe while a large replay waits
  // for EOF. End stdin explicitly, drain both streams and bound each child.
  const cli=async(op:string,data?:unknown,id?:string,ok=true)=>{
    const p=await new Promise<{status:number;stdout:string;stderr:string}>((done,fail)=>{
      const child=execFile(process.execPath,['--import',resolve('node_modules/tsx/dist/loader.mjs'),
        resolve('scripts/agent.ts'),'workshop',op,...(id?[id]:[])],
        {cwd:ctx.root,encoding:'utf8',timeout:25000},(err,stdout,stderr)=>{
          if(err&&(err.killed||typeof err.code!=='number'))return fail(err)
          done({status:err?Number(err.code):0,stdout,stderr})
        })
      child.stdin!.on('error',fail).end(JSON.stringify(data??null))
    })
    assert.equal(p.status,ok?0:1,p.stderr+p.stdout.slice(0,500))
    const output=JSON.parse(p.stdout)
    assert.equal(output.ok,ok)
    return output
  }
  assert.equal((await cli('preview',example('conflict'),undefined,false)).detail.blockedBy,'workshop.bench')
  const p=await cli('preview',example('reading')),published=await cli('commit',p)
  const body=(await cli('inspect',undefined,'reading.bench.left')).data
  assert.equal(body.authoring.writable,true)
  assert.equal(body.seat.host,'reading.bench')
  assert.equal(body.source.pointer,'/entities/0/seat/slots/0')
  assert.equal((await cli('probe',{p:[4.12,.1,-13.5]})).data.seats.length,2)
  assert.deepEqual((await cli('replay',p)).data.history,p.data.history)
  const history=(await cli('history',undefined,'reading.first')).data
  assert.deepEqual(history.receipt,published.data.receipt)
  assert.equal((await cli('rollback',published)).data.event.type,'content.rolled-back')
  assert.equal((await cli('replay',p,undefined,false)).error,'version-conflict')
})

scenario('approved package order installs a team contribution, verifies the real branch and unwinds in reverse',ctx=>{
  const input=example('cooperate')
  const review=integrate('workshop',ctx.load(),input,ctx.root)
  const receipts=[]
  for(const item of review.order.flatMap(p=>p.authors)){
    const tx=input.changes.find((v:{id:string})=>v.id===item.id)
    receipts.push(ctx.workspace.commit(ctx.workspace.preview(tx).plan).receipt)
  }
  assert.equal(ctx.def().version,review.version)
  const played=replay(ctx.def(),review.checks[0].recording)
  assert.equal(played.snapshot.state.flags['field.entries'],1)
  for(const receipt of receipts.reverse())ctx.workspace.rollback(receipt)
  assert.equal(ctx.def().version,review.impact.before)
})

scenario('in-place edits leave unrelated compact rows byte-identical for another author',ctx=>{
  const compact=JSON.stringify(json(ctx.base))
  writeFileSync(ctx.base,compact)
  const {receipt}=ctx.workspace.commit(ctx.workspace.preview(ball).plan)
  const edited=readFileSync(ctx.base,'utf8')
  assert.equal(edited.includes('\n'),false)
  const neighbour=JSON.parse(compact).entities.find((e:{id:string})=>e.id==='workshop.crate')
  assert.ok(edited.includes(JSON.stringify(neighbour)))
  ctx.workspace.rollback(receipt)
  assert.equal(readFileSync(ctx.base,'utf8'),compact)
})

const chen='classmate.chen'
const amend=(id:string,...edits:object[])=>({
  schema:1,map:'workshop',pack:'workshop.classmate',id,author:id.split('.')[0],edits
})
scenario('ordinary classmate has a body, answers Use, walks, saves, replays and disappears on rollback',ctx=>{
  const {workspace:ws,def,root,load}=ctx,tx=example('classmate')
  const old=new World(def()),before=old.save()
  old.dispose()
  const plan=ws.preview(tx)
  const placement=plan.impact.placements.find(e=>e.id===chen)
  assert(placement&&'segments' in placement&&placement.segments===3)
  assert.deepEqual(plan.impact.edits.find(e=>e.id===chen)?.referencedBy,['classmate.greeting'])
  const result=integrate('workshop',load(),{schema:1,changes:[tx]},root)
  assert.equal(result.version,plan.plan.next.version)
  const {receipt}=ws.commit(plan.plan)
  const rehearsal=ws.preview(example('classmate-edit'))
  assert(rehearsal.history.events.some(e=>e.type==='resident.footstep'&&e.subject===chen))
  const w=new World(def())
  try{
    assert.equal(w.compatibility(before),'incompatible')
    assert.throws(()=>w.load(before),/incompatible-save/)
    const info=context(w,load(),{schema:1,id:chen}).items[0]
    assert.deepEqual(info.allowedEdits,['portrait','move','replace','remove'])
    assert.equal(info.source.file,'content/packs/workshop.classmate.json')
    assert.equal(info.source.pointer,'/entities/1')
    assert.equal(roster(w,chen)[0].active,true)
    assert.equal(w.physics.standBlocker([1.65,.114,-6.9],['player']),chen)
    const copy=replay(w.def,plan.recording)
    w.load(copy.snapshot)
    const reply=copy.history.events.find(f=>f.type==='resident.replied')!
    assert.equal(reply.subject,chen)
    assert.equal(w.state.flags['classmate.chats'],1)
    assert.equal(w.state.social!.people[chen].reason,'reply')
    assert(copy.history.events.some(e=>e.type==='resident.intent'&&e.cause===reply.id))
    assert(copy.history.events.some(e=>e.type==='state.changed'&&e.cause===reply.id))
    w.run({type:'portrait',id:chen,appearance:{height:171,style:'bob'}})
    const save=w.save()
    w.run({type:'portrait',id:chen,appearance:null})
    assert.equal(roster(w,chen)[0].appearance.style,'tail')
    w.load(save)
    assert.equal(roster(w,chen)[0].appearance.height,171)
    w.advance(550)
    assert(w.position(chen)[0]<.6)
    const moved=w.save()
    w.load(moved)
    assert.deepEqual(w.position(chen),moved.state.social!.people[chen].p)
  }finally{w.dispose()}
  ws.rollback(receipt)
  const restored=new World(def())
  try{restored.load(before);assert.equal(roster(restored).length,0)}finally{restored.dispose()}
})

scenario('a route moves with home, full undo restores the entire row and keeps another author',ctx=>{
  const {workspace:ws,def}=ctx
  ws.commit(ws.preview(example('classmate')).plan)
  const row=()=>def().entities.find(e=>e.id===chen)!
  const old=row()
  const change=ws.preview(amend('mai.shift',{op:'move',id:chen,p:[1.9,.114,-6.9],yaw:.75}))
  const shift=ws.commit(change.plan),moved=row()
  assert.equal(moved.yaw,.75)
  assert.deepEqual(moved.resident!.walk,[[.35,.114,-6.9],[.35,.114,-6]])
  const update={...moved,name:'小禾',resident:{...moved.resident,lines:['来啦！'],walk:[[1.4,.114,-6.9]],outfit:'court'}}
  const altered=ws.commit(ws.preview(amend('mai.redraw',{op:'replace',section:'entities',value:update},
    {op:'portrait',id:chen,appearance:{height:170}})).plan)
  assert.equal(row().resident!.appearance!.height,170)
  assert.equal(row().name,'小禾')
  assert.throws(()=>ws.inverse({schema:1,id:'mai.stale',author:'mai',receipt:shift.receipt}),/target-conflict/)
  const extra={...old,id:'classmate.lu',name:'小陆',p:[.2,.114,-9],resident:{outfit:'varsity',lines:['早。']}}
  ws.commit(ws.preview(amend('lu.new',{op:'add',section:'entities',value:extra})).plan)
  const undo=ws.inverse({schema:1,id:'mai.restore',author:'mai',receipt:altered.receipt})
  assert.deepEqual(undo.plan.proposal.edits,[{op:'replace',section:'entities',value:moved}])
  ws.commit(undo.plan)
  assert.deepEqual(row(),moved)
  assert(def().index[extra.id])
  assert.throws(()=>ws.preview(amend('mai.leave',{op:'remove',section:'entities',id:chen})),/missing-reference/)
  const close=ws.commit(ws.preview(amend('mai.dismiss',{op:'remove',section:'entities',id:chen},
    {op:'remove',section:'rules',id:'classmate.greeting'})).plan)
  assert.equal(def().index[chen],undefined)
  ws.rollback(close.receipt)
  assert.deepEqual(row(),moved)
})

scenario('check new feet, the closing walk segment, travel landings and support even during integration',ctx=>{
  const {workspace:ws,load,root}=ctx,tx=example('classmate'),person=tx.edits[1].value
  const add=(value:object)=>({op:'add',section:'entities',value})
  const create=(...edits:object[])=>({...tx,edits,verify:undefined})
  const stand=(p:number[],id=chen)=>({...person,id,p,resident:{...person.resident,walk:undefined}})
  for(const id of ['player','world','navigation.pin','workshop.ball'])
    assert.throws(()=>ws.preview(create(add(stand(person.p,id)))),/duplicate-id/)
  assert.throws(()=>ws.preview(create(add(stand([1.65,2,-6.9])))),/unsupported/)
  assert.throws(()=>ws.preview(create(add(stand([3.26,.114,-8.7])))),/space-conflict/)
  assert.throws(()=>ws.preview(create(add(person),add(stand(person.p,'classmate.twin')))),/space-conflict/)
  assert.throws(()=>ws.preview(create(tx.edits[0],add(stand([1.4,.114,-8.8])))),/anchor-blocked/)
  assert.throws(()=>ws.preview(create(add({...person,resident:{...person.resident,walk:[[1,4,-6.9]]}}))),/unsupported/)
  const wall={id:'classmate.pole',name:'立柱',p:[.875,1.05,-6.45],
    body:{mode:'fixed',shape:'box',size:[.12,1.9,.08]},view:{kind:'box',color:'#23816a'}}
  const blocked=create(add(person),add(wall))
  assert.throws(()=>ws.preview(blocked),(e:any)=>{
    const {id,segment,blockedBy,point,source}=e.detail
    assert.deepEqual([id,segment,blockedBy,source.pack,source.pointer,source.file],
      [chen,2,wall.id,tx.pack,'/entities/1','content/packs/workshop.classmate.json'])
    return e.code==='resident-path-blocked'&&point[0]<wall.p[0]&&point[2]>-6.9
  })
  assert.throws(()=>integrate('workshop',load(),{schema:1,changes:[blocked]},root),
    (e:any)=>e.issues?.some((x:any)=>x.code==='resident-path-blocked'))
  const installed=ws.commit(ws.preview(tx).plan)
  assert.throws(()=>ws.preview(amend('le.pole',add(wall))),/resident-path-blocked/)
  ws.rollback(installed.receipt)
  const plinth={...wall,p:[1.65,.2,-6.9],body:{...wall.body,size:[1,.2,1]}}
  ws.commit(ws.preview({...create(add(plinth),add(stand([1.65,.314,-6.9]))),id:'mai.platform'}).plan)
  assert.throws(()=>ws.preview(amend('mai.pull',{op:'remove',section:'entities',id:plinth.id})),/support-conflict/)
})

scenario('a story in a different pack owns its post across preview, rebase, integration and inverse',ctx=>{
  const {workspace:ws,def,load,root}=ctx
  ws.commit(ws.preview(example('classmate')).plan)
  const prior=ws.commit(ws.preview(amend('mai.shift',{op:'move',id:chen,p:[1.7,.114,-6.9]})).plan)
  const shift=amend('mai.again',{op:'move',id:chen,p:[1.75,.114,-6.9]})
  const stale=ws.preview(shift)
  const at='classmate.corner'
  const story={id:'friend.ask',title:'问路',description:'问一问同学',icon:'flag',at,
    story:{cast:[{id:chen,at}],pages:[
      {id:'friend.first',who:chen,text:'找球场吗？',answers:[{id:'friend.yes',label:'是的',next:'friend.end'}]},
      {id:'friend.end',who:chen,text:'往前走就是。',ending:'问完了',memory:['找到球场了吗？']}]}}
  const book={...amend('le.story',{op:'add',section:'actions',value:story}),pack:'workshop.friend',
    create:{title:'在工坊问路',requires:['workshop.classmate']}}
  ws.commit(ws.preview(book).plan)
  const w=new World(def())
  try{
    const info=context(w,load(),{schema:1,id:chen}).items[0]
    assert.deepEqual(info.allowedEdits,['portrait'])
    assert(w.def.refs[chen].includes(story.id))
  }finally{w.dispose()}
  assert.throws(()=>ws.preview(shift),/source-owned/)
  assert.throws(()=>ws.rebase(stale.plan),/source-owned/)
  assert.throws(()=>ws.inverse({schema:1,id:'mai.undo',author:'mai',receipt:prior.receipt}),/source-owned/)
  assert.throws(()=>integrate('workshop',load(),{schema:1,changes:[shift]},root),
    (e:any)=>e.issues?.some((x:any)=>x.code==='source-owned'))
  const update=ws.preview(amend('mai.face',{op:'portrait',id:chen,appearance:{style:'bob'}}))
  ws.commit(update.plan)
  assert.equal(def().entities.find(e=>e.id===chen)?.resident?.appearance?.style,'bob')
})
