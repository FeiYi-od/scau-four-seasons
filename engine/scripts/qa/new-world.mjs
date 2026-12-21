// SPDX-License-Identifier: MIT
// External creator acceptance. No engine imports, built-in map identifiers,
// copied node_modules, GLB, debug poses or capture clocks.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {appendFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'
import {emptyProject} from './author-kit.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const output=resolve(process.env.QA_OUT||join(root,'local/new-world'))
mkdirSync(output,{recursive:true})
const folder=mkdtempSync(join(output,'run-')),project=join(folder,'project')
const file=key=>join(project,key)
const read=key=>JSON.parse(readFileSync(file(key),'utf8'))
const write=(key,value)=>{
  mkdirSync(dirname(file(key)),{recursive:true})
  writeFileSync(file(key),JSON.stringify(value,null,2)+'\n')
}
const report={commands:[],browser:[],errors:[]}
function execute(cmd,args,input){
  const result=spawnSync(cmd,args,{cwd:project,encoding:'utf8',timeout:120000,
    shell:process.platform==='win32'&&cmd.endsWith('.cmd'),maxBuffer:8*1024*1024,
    input:input===undefined?'':JSON.stringify(input)})
  report.commands.push({args,status:result.status})
  appendFileSync(join(folder,'commands.log'),[args.join(' '),result.stderr,result.stdout.slice(0,1200),''].join('\n'))
  if(result.error)throw result.error
  assert.equal(result.status,0,args.join(' ')+'\n'+result.stdout.slice(0,1300)+'\n'+result.stderr.slice(-500))
  return result.stdout
}
function npm(...args){
  const cli=process.env.npm_execpath
  if(cli)return execute(process.execPath,[cli,...args])
  return execute(process.platform==='win32'?'npm.cmd':'npm',args)
}
function agent(args,body){
  const response=JSON.parse(execute(process.execPath,['--import','tsx','scripts/agent.ts',...args],body))
  assert.ok(response.ok)
  return response.data
}
async function play(map,version,app,entry,seat){
  const browser=await launch()
  try{
    const context=await browser.newContext({viewport:{width:1140,height:720},serviceWorkers:'block'})
    await context.setOffline(true)
    const page=await context.newPage()
    page.setDefaultTimeout(30000)
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url())})
    await page.goto(pathToFileURL(file('dist/五山引擎.html')).href)
    await page.waitForFunction(()=>window.wushan?.data().state.tick>6&&window.wushan.metrics().draws>0)
    const frame=await page.evaluate(()=>{
      const gl=document.querySelector('#view').getContext('webgl2'),api=window.wushan
      const {draws,triangles,software}=api.metrics(),{map,version,state}=api.data()
      return {map,version,webgl:!!gl&&!gl.isContextLost(),draws,triangles,software,
        online:navigator.onLine,grounded:state.actor.grounded}
    })
    report.browser.push(frame)
    assert.ok(frame.webgl&&frame.draws>0&&frame.triangles>0&&frame.grounded&&!frame.online)
    assert.equal(frame.map,map)
    assert.equal(frame.version,version)
    await page.keyboard.press('p')
    await page.locator('#modal [data-action="library"]:visible').click()
    await page.locator('#modal [data-action="addon:'+app.id+'"]:visible').click()
    await page.locator('[data-action="invoke:'+app.id+'.'+entry.id+'"]:visible').click()
    await page.waitForFunction(id=>window.wushan.data().state.challenge?.id===id,entry.cmd.id)
    await page.keyboard.press('e')
    await page.waitForFunction(id=>window.wushan.data().state.actor.seated?.host===id,seat)
    await page.keyboard.press('e')
    await page.waitForFunction(id=>window.wushan.events(0).events.some(e=>e.type==='activity.completed'&&e.subject===id),entry.cmd.id)
    const events=await page.evaluate(()=>window.wushan.events(0).events.map(({type,origin})=>({type,origin})))
    report.browser.push(events)
    assert.ok(events.some(e=>e.type==='app.invoked'&&e.origin==='player'))
    assert.ok(events.some(e=>e.type==='seat.vacated'))
    assert.ok(events.every(e=>e.type!=='command.rejected'))
    assert.deepEqual(report.errors,[])
  }finally{await browser.close()}
}

console.log('QA directory',folder)
try{
  emptyProject(root,project,['docs/examples/authoring','docs/authoring.md','docs/bundles.md',
    'tests/onboarding.test.ts','content/addons'])
  npm('ci',process.argv.includes('--offline-install')?'--offline':'--prefer-offline','--no-audit','--no-fund')
  npm('run','typecheck')
  npm('test')
  const repo=JSON.parse(npm('run','-s','agent','--','discover')).data
  assert.deepEqual(repo.maps,[])
  const schemas=agent(['schema'])
  for(const id of ['pack','probe','space','run','plan','receipt','proposal','mount','integrate','ci'])assert.ok(schemas[id])
  assert.deepEqual(agent(['schema','--only=space']),schemas.space)
  const sample=read(repo.project.example)
  write(repo.project.pack.replace('<id>',sample.id),sample)
  const map=agent(['discover']).maps[0].id
  const call=(operation,input)=>agent([map,operation],input)
  const index=call('discover')
  assert.equal(agent([]).map,map)
  assert.ok(index.operations.actor&&index.stdin.space)
  assert.equal(call('actor').hands,'free')
  const baseline=agent(['manifest'])
  const template=repo.addons.find(a=>a.ports?.seat==='seat'&&a.ports.entry==='travel')
  const addon=read(template.source),bindings={},deps=new Set()
  for(const [key,capability] of Object.entries(template.ports)){
    const {items}=call('context',{schema:1,capability,around:{center:'player',radius:4}})
    assert.ok(items.length)
    bindings[key]=items[0].id
    deps.add(items[0].source.pack)
  }
  const position=agent([map,'inspect',index.spawn]).definition.p
  const ground=call('space',{op:'describe',point:position})
  const floor=agent([map,'inspect',ground.support.id]).authoring
  assert.ok(ground.status==='clear'&&!floor.writable&&floor.restriction==='prop-size')
  const approach=call('space',{op:'resolve',target:{id:bindings.seat}})
  assert.ok(approach.allowed&&approach.interaction.host===bindings.seat)
  const mount={schema:1,map,addon:addon.id,bindings,requires:[...deps]}
  const app=addon.content.apps.find(a=>a.entries.some(e=>e.cmd.type==='action'))
  const entry=app.entries.find(e=>e.cmd.type==='action')
  const verify={steps:[
    {cmd:{type:'invoke',id:app.id+'.'+entry.id},ticks:4},
    {cmd:{type:'sit',id:bindings.seat},ticks:190},
    {cmd:{type:'stand'},ticks:90}
  ],expect:[{type:'activity.completed',subject:entry.cmd.id}]}
  const review=call('integrate',{schema:1,base:index.version,changes:[
    {schema:1,id:'guide.install',author:'lin',mount,addon,verify}
  ]})
  assert.equal(call('validate').version,index.version)
  write(repo.project.mount.replace('<map>',map).replace('<addon>',addon.id),mount)
  const installed=call('validate').version
  assert.equal(installed,review.version)
  const proposal={schema:1,map,id:'review.counter',author:'hong',version:installed,pack:'guest',
    create:{title:'来访记录',requires:[addon.id]},edits:[{op:'add',section:'rules',value:{
      id:'guest.visit',on:verify.expect[0],do:[{op:'increment',key:'guest.count',amount:1}]
    }}],verify:{...verify,expect:[...verify.expect,{type:'state.changed',where:{key:'guest.count',value:1}}]}}
  const plan=call('preview',proposal)
  const receipt=call('commit',plan)
  const replay=call('replay',plan)
  assert.equal(replay.snapshot.state.flags['guest.count'],1)
  call('rollback',receipt)
  assert.equal(call('validate').version,installed)
  const ci=agent(['ci','--config'],{schema:1,baseline,maps:{
    [map]:{schema:1,expected:installed,checks:[{id:'visitor',...verify}]}
  }})
  report.world={map,pack:sample.id,bindings,version:installed,inspected:ci.maps[map].inspected,
    ticks:ci.maps[map].checks[0].ticks,install:review.order.map(p=>p.id),replayed:replay.snapshot.state.flags}
  npm('run','build')
  const full=read('dist/meta.json')
  assert.deepEqual(Object.keys(full.manifest.maps),[map])
  assert.deepEqual(full.manifest.maps[map].paths,{})
  assert.ok(!Object.keys(full.inputs).some(p=>/campusView|view\/grounds/.test(p)))
  assert.ok(Object.keys(full.inputs).some(p=>/GLTFLoader/.test(p))&&full.inputs['src/view/avatar/import.ts'])
  await play(map,installed,app,entry,bindings.seat)
  npm('run','build','--','--builtin-avatars')
  const meta=read('dist/meta.json')
  assert.deepEqual(Object.keys(meta.manifest.maps),[map])
  assert.deepEqual(meta.manifest.maps[map].paths,{})
  assert.ok(!Object.keys(meta.inputs).some(p=>/GLTFLoader|campusView|view\/grounds/.test(p)))
  report.compact={full:full.artifacts[full.script].bytes,compact:meta.artifacts[meta.script].bytes}
  assert.ok(report.compact.compact<report.compact.full)
  await play(map,installed,app,entry,bindings.seat)
  report.ok=true
  console.log('Verified',map,report.world.ticks,'ticks',report.browser[0].draws,'draws')
}finally{
  writeFileSync(join(folder,'report.json'),JSON.stringify(report,null,2)+'\n')
  if(!process.argv.includes('--keep'))rmSync(project,{recursive:true,force:true})
}
