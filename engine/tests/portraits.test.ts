// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import test from 'node:test'
import {ContentWorkspace} from '../src/authoring/project'
import {createAuthoring} from '../src/authoring/session'
import {compile} from '../src/content/compiler'
import {basePortrait,isPortraitPatch,portraitChoices,portraitRanges,resolvePortrait,type Portrait} from '../src/content/portrait'
import {PortraitPatchSchema} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {checkCommand,type Cmd} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {editPortrait,roster} from '../src/systems/community/portraits'

await ready()
const file='content/packs/hall.json',id='hall.guide',short='hall.small',legacy='hall.legacy'
const original={look:'lin',height:179,jaw:.23,style:'crop'} as const
const student=(id:string,x:number,appearance?:Partial<Portrait>)=>({
  id,name:id,p:[x,.014,0],resident:{outfit:'court',lines:['同学你好。'],...appearance&&{appearance}}
})
const data={schema:1,id:'hall',map:'hall',title:'矮廊',spawn:'hall.entry',entities:[
  {id:'hall.entry',name:'入口',p:[4,.012,4],anchor:{target:[0,1,0]}},
  {id:'hall.slab',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[14,.2,16]}},
  {id:'hall.beam',name:'横梁',p:[-3,1.79,0],body:{mode:'fixed',shape:'box',size:[1,.3,3]}},
  student(id,0,original),student(short,-3,{look:'ning',height:145}),student(legacy,3)
]}
const def=compile([{file,data}],'hall')
const command=(appearance:Partial<Portrait>|null,who=id):Cmd=>({type:'portrait',id:who,appearance})
const read=(w:World,who=id)=>roster(w,who)[0]
const cm=(w:World,who=id)=>{
  const c=w.physics.object(who).collider(0)
  return Math.round(100*(c.translation().y+c.halfHeight()+c.radius()-w.position(who)[1]))
}

test('portraits / pack and command accept the same finite bounded vocabulary',()=>{
  assert.equal(basePortrait('qiao').style,'bob')
  assert.equal(basePortrait('lin').style,'wave')
  const check=(appearance:unknown,valid:boolean)=>{
    assert.equal(isPortraitPatch(appearance),valid)
    assert.equal(PortraitPatchSchema.safeParse(appearance).success,valid)
    assert.equal(checkCommand({type:'portrait',id,appearance})===null,valid||appearance===null)
  }
  for(const [key,[lo,hi]] of Object.entries(portraitRanges)){
    for(const v of [lo,hi])check({[key]:v},true)
    for(const v of [lo-.001,hi+.001,Infinity,NaN,'0',null,undefined])check({[key]:v},false)
  }
  for(const [key,options] of Object.entries(portraitChoices)){
    for(const v of options)check({[key]:v},true)
    check({[key]:'other'},false)
  }
  for(const v of [null,{},[],{height:166.5},{style:'bob',hair:'black'},JSON.parse('{"__proto__":1,"tone":1}')])check(v,false)
  assert.equal(checkCommand({type:'portrait',id,appearance:{tone:1},name:'x'}),'extra-field')
  assert.equal(checkCommand({type:'portrait',id}),'invalid-appearance')
  assert.deepEqual(resolvePortrait({look:'jun',height:185},{look:'ning',jaw:.22}),{...basePortrait('ning'),height:185,jaw:.22})
})

test('portraits / patches merge per person and reset to the author without sharing data or changing a recording',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  const before=w.save(),others=roster(w).slice(1)
  const input={height:205,cheeks:.3}
  w.request(command(input),'agent')
  input.height=173
  const first=w.step().find(f=>f.type==='portrait.changed')!
  assert.equal(first.subject,id)
  assert.equal(first.origin,'agent')
  assert.equal(first.data?.height,205)
  assert.equal(first.data?.reset,false)
  assert.equal(w.events.trace(first.id).path[0].type,'command.requested')
  assert.equal(cm(w),205)
  w.run(command({cheeks:-.66,style:'tail'}))
  const row=read(w)
  assert.deepEqual(row.authored,original)
  assert.deepEqual(row.overlay,{height:205,cheeks:-.66,style:'tail'})
  assert.equal(row.appearance.jaw,.23)
  row.overlay!.height=145;Object.assign(row.authored,{look:'qiao'});row.appearance.jaw=0
  assert.equal(read(w).appearance.height,205)
  assert.equal(read(w).appearance.jaw,.23)
  assert.equal(read(w).authored.look,'lin')
  assert.deepEqual(roster(w).slice(1),others)
  const live=w.save(),copy=replay(def,structuredClone(w.recording))
  assert.deepEqual(copy.snapshot,live)
  const reset=w.run(command(null)).find(f=>f.type==='portrait.changed')
  assert(reset?.data?.reset)
  assert.equal(cm(w),179)
  assert(!Object.hasOwn(w.state.social!.people[id],'appearance'))
  assert.deepEqual(read(w).appearance,resolvePortrait(original))
  w.load(live);assert.equal(cm(w),205)
  for(const bad of [{wat:1},{height:113},{jaw:NaN},{tone:Infinity},{},null]){
    const invalid=structuredClone(live)
    Object.assign(invalid.state.social!.people[id],{appearance:bad})
    assert.throws(()=>w.load(invalid),/invalid-community/)
    assert.equal(cm(w),205)
    assert.deepEqual(read(w).overlay,{height:205,cheeks:-.66,style:'tail'})
  }
  w.load(before)
  assert.equal(cm(w),179)
  assert.equal(read(w,legacy).overlay,null)
  assert.equal(cm(w,legacy),170)
})

test('portraits / overhead denial is atomic, non-residents are rejected and cosmetic-only edits remain available',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  const deny=(cmd:Cmd)=>w.run(cmd).find(f=>f.type==='command.rejected')?.data?.reason
  assert.equal(deny(command({style:'long',height:205},short)),'portrait-blocked')
  assert.equal(cm(w,short),145)
  assert.equal(read(w,short).overlay,null)
  assert.equal(deny(command({style:'bob'},'hall.slab')),'not-a-resident')
  assert.equal(deny(command(null,'hall.absent')),'not-a-resident')
  assert.equal(deny(command({style:'long'},short)),undefined)
  assert.deepEqual(read(w,short).overlay,{style:'long'})
})

test('portraits / a live grip or committed landing protects the current skeleton through a reset',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  w.run(command({height:145,jaw:.3}))
  const m=w.state.social!.people[id],at=w.state.tick,cause=1
  const locked=()=>{
    const unexpected=():never=>assert.fail('rejected edit emitted a portrait event')
    assert.equal(editPortrait(w,id,null,unexpected),'portrait-busy')
    assert.equal(editPortrait(w,id,{height:205,dye:'plum'},unexpected),'portrait-busy')
    assert.deepEqual(read(w).overlay,{height:145,jaw:.3})
    assert.equal(cm(w),145)
  }
  m.handling={item:'hall.ball',at,cause,held:true,sent:false}
  locked()
  delete m.handling
  m.lace={story:'hall.story',at,cause}
  locked()
  delete m.lace
  m.jump={at,cause,lead:1}
  locked()
  delete m.jump
  w.run(command(null))
  assert.equal(cm(w),179)
  assert.equal(read(w).overlay,null)
})

test('portraits / browser preview replays a single change, then rolls back the previous height and face',t=>{
  const w=new World(def)
  t.after(()=>w.dispose())
  w.run(command({height:173,brow:-.35}))
  const editor=createAuthoring(w,()=>true)
  const plan=editor.preview({schema:1,id:'guest.preview',author:'test',base:editor.status().base,
    steps:[{cmd:command({height:187,style:'tail'})}],
    expect:[{type:'portrait.changed',subject:id,origin:'agent',where:{height:187,style:'tail',reset:false}}]})
  assert.equal(cm(w),173)
  const receipt=editor.commit(plan)
  assert.equal(cm(w),187)
  assert.equal(read(w).appearance.style,'tail')
  editor.rollback(receipt)
  assert.equal(cm(w),173)
  assert.deepEqual(read(w).overlay,{height:173,brow:-.35})
})

test('portraits / persistent edits stay inside the appearance layer and selective undo keeps a second author',t=>{
  mkdirSync('local',{recursive:true})
  const root=mkdtempSync(resolve('local/portrait-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  mkdirSync(join(root,'content/packs'),{recursive:true})
  const meeting={id:'hall.meet',name:'会面',p:[1,.014,1],anchor:{target:[0,1,0],meet:id}}
  const target=join(root,file),source=JSON.stringify({...data,entities:[...data.entities,meeting]},null,2)+'\n'
  writeFileSync(target,source)
  const load=()=>[{file,data:JSON.parse(readFileSync(target,'utf8'))}]
  const ws=new ContentWorkspace('hall',{root,load})
  const tx=(id:string,edit:object)=>({schema:1,map:'hall',pack:'hall',id,author:id.split('.')[0],edits:[edit]})
  const portrait=(id:string,appearance:unknown)=>({op:'portrait',id,appearance})
  const authored=(key:string)=>load()[0].data.entities.find((e:{id:string})=>e.id===key).resident
  assert.throws(()=>ws.preview(tx('a.beam',portrait(short,{height:200}))),/portrait-blocked/)
  assert.throws(()=>ws.preview(tx('a.floor',portrait('hall.slab',{height:178}))),/not-a-resident/)
  assert.throws(()=>ws.preview(tx('a.replace',{op:'replace',section:'entities',value:student(id,2)})),/source-owned/)
  const review=ws.preview(tx('a.edit',portrait(id,{height:181,bridge:.2})))
  assert.equal(readFileSync(target,'utf8'),source)
  const first=ws.commit(review.plan)
  assert.deepEqual(authored(id).appearance,{...original,height:181,bridge:.2})
  ws.commit(ws.preview(tx('b.edit',portrait(legacy,{tone:.56}))).plan)
  const undo=ws.inverse({schema:1,id:'a.undo',author:'a',receipt:first.receipt})
  assert.equal(undo.plan.proposal.edits[0].op,'portrait')
  ws.commit(undo.plan)
  assert.deepEqual(authored(id).appearance,original)
  assert.deepEqual(authored(legacy).appearance,{tone:.56})
  const before=readFileSync(target,'utf8')
  const reset=ws.commit(ws.preview(tx('b.clear',portrait(legacy,null))).plan)
  assert.equal(authored(legacy).appearance,undefined)
  ws.rollback(reset.receipt)
  assert.equal(readFileSync(target,'utf8'),before)
})
