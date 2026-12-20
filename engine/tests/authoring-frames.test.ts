// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {compile} from '../src/content/compiler'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {commandFrames,EditError,limits,readTrial,rehearse} from '../src/authoring/rehearse'
import {runLimits} from '../src/authoring/contract'
import {verification} from '../src/authoring/edits'
import {runSchema} from '../src/authoring/requests'
import {createAuthoring} from '../src/authoring/session'
import {integrate} from '../src/authoring/integrate'

await ready()
const map='lab',file='content/packs/stage.json'
const stage={schema:1,id:'stage',title:'试验台',map,spawn:'stage.start',entities:[
  {id:'stage.start',name:'起点',p:[0,.012,0],anchor:{target:[0,1,-8]}},
  {id:'stage.pad',name:'地坪',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[22,.2,22]}},
  {id:'stage.post',name:'立柱',p:[0,6,-9],body:{mode:'fixed',shape:'box',size:[2,12,2]}}
]}
const source=[{file,data:stage}],def=compile(source,map)
const look={type:'look',yaw:0,pitch:.7}
const equip={type:'appearance',model:'human',reel:true}
const fire={type:'tether',op:'cast',aim:[0,8,-8]}
const fired={type:'tether.fired',target:'stage.post'}
const steps=[{ticks:6},{cmds:[look,equip,fire],ticks:23},{cmd:{type:'tether',op:'release'}}]
const proof={steps,expect:[{type:'tether.attached',target:'stage.post'}],assertions:[
  {kind:'order',within:0,events:[{type:'appearance.changed'},fired]},
  {kind:'count',on:fired,equals:1,ticks:[7,7]}
]}
const code=(expected:string,detail:object={})=>(error:unknown)=>{
  assert.ok(error instanceof EditError)
  assert.equal(error.code,expected)
  for(const [key,value] of Object.entries(detail))assert.deepEqual(error.detail[key],value)
  return true
}

test('frames / loader, rehearsal and integration keep input order and exactly one dispatch',()=>{
  const w=new World(def)
  try{
    const trial=readTrial(verification.parse(proof))
    const r=rehearse(w,trial)
    assert.deepEqual(r.recording.steps.map(e=>[e.tick,e.cmd.type]),[[7,'look'],[7,'appearance'],[7,'tether'],[30,'tether']])
    assert.equal(r.recording.ticks,30)
    assert.deepEqual(replay(def,r.recording),{snapshot:r.snapshot,history:r.history})
    assert.doesNotThrow(()=>integrate(map,source,{schema:1,checks:[{id:'hook',...proof}]}))
  }finally{w.dispose()}
})

test('frames / validate all commands, typed failures and aggregate ceilings with the old single command format',()=>{
  const trial=(...rows:unknown[])=>readTrial({steps:rows})
  for(const row of [{cmds:[]},{cmd:look,cmds:[look]},{cmds:[look],reject:'not-ready'},{cmds:true}]){
    assert.throws(()=>trial(row),EditError)
    assert.equal(verification.safeParse({steps:[row]}).success,false)
    assert.equal(runSchema.safeParse({steps:[row]}).success,false)
  }
  assert.throws(()=>trial({ticks:1},{cmds:[look,{type:'debug.pose',p:[0,0,0],yaw:0}]}),code('debug-only',{step:1,command:1}))
  assert.throws(()=>trial({cmds:[look,{...look,yaw:Infinity}]}),code('invalid-yaw',{step:0,command:1}))
  const full={cmds:Array(limits.commands).fill(look)}
  assert.doesNotThrow(()=>trial(full))
  assert.throws(()=>trial(full,{cmd:look}),code('command-budget',{step:1,limit:limits.commands}))
  const row={cmds:Array(limits.perTick).fill(look)}
  assert.equal(commandFrames([row],runLimits.commands)[0].length,limits.perTick)
  assert.throws(()=>commandFrames([{cmds:[...row.cmds,look]}],runLimits.commands),code('command-capacity'))
  assert.throws(()=>commandFrames(Array(Math.ceil((runLimits.commands+1)/limits.perTick)).fill(row),runLimits.commands),code('command-budget'))
})

test('frames / same-tick rejections retain the command offset even with repeated commands and a quiet look',()=>{
  const play=(cmds:unknown[])=>{
    const w=new World(def)
    try{rehearse(w,readTrial({steps:[{ticks:5},{cmds}]}))}finally{w.dispose()}
  }
  assert.throws(()=>play([look,fire,equip]),code('command.rejected',{step:1,command:1}))
  assert.throws(()=>play([{type:'jump'},look,{type:'jump'}]),code('command.rejected',{step:1,command:2}))
})

test('frames / paused sessions prepend pending player resets, preserve rollback, and refuse overflow before publication',()=>{
  const w=new World(def)
  try{
    const editor=createAuthoring(w,()=>true)
    const reset=()=>w.request({type:'move',forward:0,right:0})
    const preview=()=>editor.preview({schema:1,id:'fixture',author:'QA',base:editor.status().base,steps:[{cmds:[look,equip]}]})
    reset()
    const pending=w.pendingCommands,plan=preview()
    assert.deepEqual(plan.recording.steps.map(s=>[s.tick,s.origin]),[[1,'player'],[1,'agent'],[1,'agent']])
    assert.deepEqual(replay(def,plan.recording).history,plan.history)
    editor.rollback(editor.commit(plan))
    assert.deepEqual(w.pendingCommands,pending)
    for(let i=1;i<limits.perTick-1;i++)reset()
    const before=w.save()
    assert.throws(preview,code('command-capacity',{step:0,pending:limits.perTick-1,commands:2}))
    assert.deepEqual(w.save(),before)
    assert.equal(w.pendingCommands.length,limits.perTick-1)
  }finally{w.dispose()}
})

test('frames / CLI preview, commit, run, replay, verify, reject and rollback against an isolated JSON pack',()=>{
  const root=mkdtempSync(join(tmpdir(),'wushan-frames-'))
  function cli(op:string,value:object,ok=true){
    const args=['--import',resolve('node_modules/tsx/dist/loader.mjs'),resolve('scripts/agent.ts'),map,op]
    const out=spawnSync(process.execPath,args,{input:JSON.stringify(value),cwd:root,encoding:'utf8'})
    assert.equal(out.status,ok?0:1,out.stdout.slice(0,500)+out.stderr.slice(-300))
    const result=JSON.parse(out.stdout)
    assert.equal(result.ok,ok)
    return result
  }
  try{
    mkdirSync(join(root,'content/packs'),{recursive:true})
    writeFileSync(join(root,file),JSON.stringify(stage))
    const check={...proof,assertions:[...proof.assertions,{kind:'flag',key:'guest.casts',equals:1}]}
    const plan=cli('preview',{schema:1,id:'guest.first',author:'guest',pack:'guest',map,
      create:{title:'腕索测试',requires:['stage']},edits:[{op:'add',section:'rules',value:{
        id:'guest.counter',on:fired,do:[{op:'increment',key:'guest.casts',amount:1}]
      }}],verify:check})
    const ticket=cli('commit',plan)
    const replayed=cli('replay',plan)
    assert.deepEqual(replayed.data.history,plan.data.history)
    assert.deepEqual(cli('verify',check).data.recording,plan.data.recording)
    const run=cli('run',{steps})
    assert.equal(run.data.snapshot.state.flags['guest.casts'],1)
    assert.deepEqual(cli('replay',run).data.snapshot,run.data.snapshot)
    const denied=cli('run',{steps:[{cmds:[fire,equip]}]})
    assert.equal(denied.data.history.events.find((e:{type:string})=>e.type==='command.rejected').data.reason,'no-reel')
    const invalid=cli('run',{steps:[{cmd:look},{cmds:[equip,{type:'debug.gate'}]}]},false)
    assert.equal(invalid.error,'debug-only')
    assert.deepEqual(invalid.detail,{step:1,command:1})
    cli('rollback',ticket)
    assert.equal(existsSync(join(root,'content/packs/guest.json')),false)
  }finally{rmSync(root,{recursive:true,force:true})}
})
