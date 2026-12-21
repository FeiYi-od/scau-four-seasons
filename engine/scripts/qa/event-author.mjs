// SPDX-License-Identifier: MIT
// An external integration client. Only the CLI and the public browser API
// cross the project boundary. All installations take place in a new folder.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch,wakeControls} from '../chrome.mjs'
import {tank,sampling,splitSampling} from './event-fixture.ts'
import {emptyProject} from './author-kit.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=resolve(process.env.QA_OUT||join(root,'local/event-author'))
mkdirSync(out,{recursive:true})
const run=mkdtempSync(join(out,'run-')),project=join(run,'project')
const file=key=>join(project,key),read=key=>JSON.parse(readFileSync(file(key),'utf8'))
const write=(key,value)=>{
  mkdirSync(dirname(file(key)),{recursive:true})
  writeFileSync(file(key),JSON.stringify(value,null,2)+'\n',{flag:'wx'})
}
const report={commands:[],failures:[],browser:[],errors:[]}
function exec(args,input,expected=0,npm=false){
  const win=npm&&process.platform==='win32'
  const cmd=npm?(win?'npm.cmd':'npm'):process.execPath
  const r=spawnSync(cmd,args,{cwd:project,encoding:'utf8',timeout:150000,shell:win,maxBuffer:16*1024*1024,
    input:input===undefined?'':JSON.stringify(input)})
  report.commands.push({args,status:r.status})
  if(r.error)throw r.error
  assert.equal(r.status,expected,args.join(' ')+'\n'+r.stdout.slice(0,1600)+'\n'+r.stderr.slice(-600))
  return r.stdout
}
function agent(args,input,code){
  const row=JSON.parse(exec(['--import','tsx','scripts/agent.ts',...args],input,code?1:0))
  if(code){
    const issue=row.issues?.find(i=>i.code===code)
    assert.ok(!row.ok&&(issue||row.error===code),JSON.stringify(row).slice(0,1200))
    report.failures.push({code,authors:issue?.authors,sources:issue?.files})
    return issue
  }
  assert.ok(row.ok)
  return row.data
}

function install(){
  const repo=agent(['discover'])
  assert.equal(repo.maps.length,0)
  const asset=tank('pool-'+run.slice(-6).toLowerCase(),8)
  write(repo.project.pack.replace('<id>',asset.id),asset)
  for(const name of ['tidelog','recorder']){
    const addon=read('docs/examples/authoring/'+name+'.json')
    write(repo.project.addon.replace('<id>',addon.id),addon)
  }
  const list=agent(['discover']),map=list.maps[0].id
  const call=(op,input,code)=>agent([map,op],input,code)
  const inspect=id=>agent([map,'inspect',id])
  const info=call('discover'),baseline=agent(['manifest'])
  assert.equal(list.maps.length,1)
  assert.ok(list.addons.every(a=>a.installed.length===0))
  assert.ok(info.events['actor.footstep'].origins.includes('physics'))
  assert.ok(info.events['actor.footstep'].fields.includes('water'))
  const requestSchema=agent(['schema','--only='+info.stdin.verify])
  assert.ok(requestSchema.properties.snapshot)
  const deck=call('probe',{p:inspect(info.spawn).definition.p}).support.id
  const field=list.addons.find(a=>Object.values(a.ports).includes('water'))
  const logger=list.addons.find(a=>a.id==='recorder')
  const ports={},requires=new Set()
  for(const [key,capability] of Object.entries(field.ports)){
    assert.ok(info.project.ports.includes(capability))
    const {items}=call('context',{schema:1,capability,around:{center:'player',radius:18}})
    const match=capability==='body'?items.find(i=>i.id===deck):items[0]
    assert.ok(match,capability)
    ports[key]=match.id
    requires.add(match.source.pack)
  }
  const addon=read(field.source),recorder=read(logger.source)
  const changes=[
    {schema:1,id:'record',author:'marin',addon:recorder,
      mount:{schema:1,map,addon:recorder.id,bindings:{},requires:[addon.id]}},
    {schema:1,id:'collect',author:'lin',addon,
      mount:{schema:1,map,addon:addon.id,bindings:ports,requires:[...requires]}}
  ]
  const check=sampling(ports),parts=splitSampling(ports)
  const review={schema:1,map,base:info.version,changes,checks:[{id:'coauthors',...check}]}
  const wrong=structuredClone(review)
  wrong.changes[1].mount.bindings.pool=ports.deck
  const mismatch=call('integrate',wrong,'incompatible-binding')
  assert.ok(mismatch.authors.some(a=>a.author==='lin'))
  const stale=structuredClone(review)
  stale.changes[0].addon.content.rules[0].on.where.rule='tidelog.stable'
  const staleIssue=call('integrate',stale,'invalid-event-source')
  assert.deepEqual(staleIssue.authors.map(a=>a.author).sort(),['lin','marin'])
  const candidate=call('integrate',review)
  assert.equal(call('validate').version,info.version)
  assert.ok(!existsSync(file('content/installs')))
  assert.deepEqual(candidate.order.map(o=>o.id),[asset.id,addon.id,recorder.id])
  // Branch publication deliberately remains explicit. The two new mount
  // files are created exclusively in this private, disposable project.
  for(const id of [addon.id,recorder.id]){
    const {mount}=changes.find(c=>c.mount.addon===id)
    write(info.project.mount.replace('<map>',map).replace('<addon>',id),mount)
  }
  const installed=call('discover')
  assert.equal(installed.version,candidate.version)
  assert.ok(installed.addons.every(a=>a.installed.includes(map)))
  const consumer=inspect(recorder.content.rules[0].id),producer=inspect(consumer.definition.on.where.rule)
  assert.ok(consumer.uses.includes(producer.id)&&producer.uses.includes(ports.pool))
  assert.equal(consumer.source.file,logger.source)
  assert.equal(producer.source.file,field.source)
  const ci={schema:1,baseline,maps:{[map]:{schema:1,expected:installed.version,checks:review.checks}}}
  const integrated=agent(['ci','--config'],ci).maps[map]
  const verified=call('verify',check)
  assert.equal(verified.proof,integrated.checks[0].proof)
  assert.equal(verified.proof,candidate.checks[0].proof)
  const reference=call('replay',verified)
  assert.equal(reference.snapshot.state.flags['tidelog.rounds'],1)
  const lineage=reference.history.events.map(e=>[e.id,e.tick,e.type,e.origin,e.subject,e.target??null,e.cause??null])
  const before=call('verify',parts.first),{snapshot}=call('replay',before)
  assert.ok(snapshot.state.actor.water.submerged&&snapshot.state.timers.some(t=>t.rule==='tidelog.dip'))
  const continuation={snapshot,...parts.rest}
  const resumed=call('verify',continuation),end=call('replay',resumed)
  const sample=resumed.assertions[0].facts
  assert.ok(sample[0].from==='checkpoint'&&sample[1].from==='checkpoint')
  assert.ok(end.history.events.every(e=>e.id>snapshot.seq))
  assert.equal(end.snapshot.state.flags['recorder.samples'],1)
  assert.equal(end.snapshot.state.flags['tidelog.rounds'],1)
  call('verify',{...continuation,snapshot:{...snapshot,version:'stale'}},'incompatible-save')
  const bad=structuredClone(continuation)
  delete bad.assertions[0].from
  call('verify',bad,'assertion-cause')
  for(const [name,value] of Object.entries({check,continuation,ci,review,recording:verified.recording}))
    write(name+'.json',value)
  const version=installed.version
  report.installed={map,version,ports,authors:changes.map(c=>c.author),order:candidate.order.map(o=>o.id),
    ticks:verified.ticks,events:verified.events,checks:verified.assertions.length,proof:verified.proof,
    checkpoint:resumed.checkpoint,causes:sample,sources:[consumer.source,producer.source,inspect(ports.pool).source]}
  return {map,version,parts,lineage,recording:verified.recording}
}

async function play(browser,installed,mobile){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1200,height:740},
    isMobile:mobile,hasTouch:mobile,offline:true,serviceWorkers:'block'})
  const page=await ctx.newPage()
  const url=pathToFileURL(file('dist/五山引擎.html'))
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url())})
  page.setDefaultTimeout(30000)
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.data().state.tick>8&&window.wushan.metrics().draws>0)
  const action=async name=>{
    const modal=await page.locator('#modal:not(.stowing)').isVisible()
    if(!modal)await wakeControls(page,mobile)
    const target=page.locator((modal?'#modal':'#play')+' [data-action="'+name+'"]:visible').first()
    if(mobile)await target.tap()
    else await target.click()
  }
  if(mobile)await action('phone')
  else await page.keyboard.press('p')
  await action('saves')
  await page.waitForFunction(()=>window.wushan.author.status().paused)
  const session=await page.evaluate(({first,rest})=>{
    const api=window.wushan,a=api.author,before=api.data()
    const preview=(id,author,trial)=>a.preview({schema:1,id,author,base:a.status().base,...trial})
    const plan=preview('dive','lin',first)
    const untouched=JSON.stringify(before)===JSON.stringify(api.data())
    const receipt=a.commit(plan),mid=api.data()
    const other=preview('read','marin',rest)
    const isolated=JSON.stringify(mid)===JSON.stringify(api.data())
    a.rollback(receipt)
    let conflict
    try{a.commit(other)}catch(e){conflict=e.message}
    const restored=JSON.stringify(before.state)===JSON.stringify(api.data().state)
    return {map:before.map,version:before.version,untouched,isolated,restored,conflict,offline:!navigator.onLine,
      pending:mid.state.timers.map(t=>t.rule),flags:other.changes.flags,ancestors:other.assertions[0].facts,
      origins:api.catalog()['custom.tidelog.reading'].origins}
  },installed.parts)
  assert.equal(session.map,installed.map)
  assert.equal(session.version,installed.version)
  assert.ok(session.offline&&session.untouched&&session.isolated&&session.restored)
  assert.ok(session.pending.includes('tidelog.dip')&&session.conflict==='unknown-ticket')
  assert.equal(session.flags['recorder.samples'],1)
  assert.equal(session.ancestors[1].from,'checkpoint')
  assert.deepEqual(session.origins,['rule'])
  await action('home')
  await action('library')
  await action('addon:tidelog.phone')
  await action('invoke:tidelog.phone.begin')
  await page.waitForFunction(()=>window.wushan.data().state.challenge?.id==='tidelog.round')
  if(mobile)await action('jump')
  else await page.keyboard.press('Space')
  await page.waitForFunction(()=>window.wushan.data().state.flags['tidelog.landings']===1)
  const live=await page.evaluate(()=>{
    const w=window.wushan
    return w.events(0).events.filter(e=>['app.invoked','actor.jumped','actor.landed','state.changed'].includes(e.type))
      .map(({id,type,origin,cause})=>({id,type,origin,cause}))
  })
  assert.deepEqual(live.map(e=>e.origin),['player','player','physics','rule'])
  // A fresh browser world then plays the complete recording through
  // renderer and simulation, sampling actual physical states on both sides.
  url.searchParams.set('capture','')
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.review)
  const replay=await page.evaluate(recording=>{
    const api=window.wushan
    api.review(recording)
    const frames=[]
    let prev=0
    for(const tick of [150,302,360,630,1086,1160,recording.ticks]){
      const {metrics}=api.renderSteps(tick-prev)
      const {actor,flags}=api.data().state
      frames.push({tick,water:actor.water?.depth,submerged:!!actor.water?.submerged,
        samples:flags['recorder.samples']??0,draws:metrics.draws,triangles:metrics.triangles})
      prev=tick
    }
    const gl=document.querySelector('#view').getContext('webgl2')
    return {frames,webgl:!!gl&&!gl.isContextLost(),flags:api.data().state.flags,
      lineage:api.events(0).events.map(e=>[e.id,e.tick,e.type,e.origin,e.subject,e.target??null,e.cause??null]),
      version:api.data().version}
  },installed.recording)
  assert.ok(replay.webgl&&replay.frames.every(f=>f.draws&&f.triangles))
  assert.equal(replay.version,installed.version)
  assert.ok(replay.frames[4].submerged&&!replay.frames[4].samples)
  assert.equal(replay.frames[5].samples,1)
  assert.equal(replay.flags['tidelog.rounds'],1)
  assert.deepEqual(replay.lineage,installed.lineage)
  const {lineage,...summary}=replay
  report.browser.push({mobile,session,live,replay:{...summary,matchingEvents:lineage.length}})
  await ctx.close()
}

console.log('QA project',project)
try{
  emptyProject(root,project,['docs/examples/authoring','scripts/qa/event-fixture.ts',
    'tests/event-addon.test.ts','tests/rule-depth.test.ts','tests/rule-feedback.test.ts'])
  exec(['ci',process.argv.includes('--offline-install')?'--offline':'--prefer-offline','--no-audit','--no-fund'],undefined,0,true)
  exec(['run','typecheck'],undefined,0,true)
  exec(['test'],undefined,0,true)
  const installed=install()
  console.log('Verified',installed.map,installed.version.slice(0,12),report.installed.ticks,'ticks')
  exec(['scripts/build.mjs'])
  const browser=await launch()
  try{
    for(const mobile of [false,true])await play(browser,installed,mobile)
    assert.deepEqual(report.errors,[])
  }finally{await browser.close()}
  report.ok=true
  if(!process.argv.includes('--keep'))rmSync(project,{recursive:true,force:true})
}finally{
  writeFileSync(join(run,'report.json'),JSON.stringify(report,null,2)+'\n')
  console.log('QA report',join(run,'report.json'))
}
