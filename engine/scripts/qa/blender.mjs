// SPDX-License-Identifier: MIT
// End-to-end, from Blender's bundled Python through the public CLI to WebGL.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync,appendFileSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch,cleanShot} from '../chrome.mjs'
import {emptyProject} from './author-kit.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=resolve(process.env.QA_OUT||join(root,'local/blender'))
mkdirSync(out,{recursive:true})
const dir=mkdtempSync(join(out,'qa-')),project=join(dir,'project')
const path=p=>join(project,p),json=p=>JSON.parse(readFileSync(path(p),'utf8'))
const digest=p=>createHash('sha256').update(readFileSync(path(p))).digest('hex')
const write=(p,obj)=>writeFileSync(path(p),JSON.stringify(obj,null,2)+'\n')
const blender=process.env.BLENDER??(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender')
const report={errors:[],checks:[],commands:0}

function run(exe,args,input,failure=false){
  const r=spawnSync(exe,args,{cwd:project,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024,
    input:input?JSON.stringify(input):'',shell:process.platform==='win32'&&exe.endsWith('.cmd')})
  report.commands++
  appendFileSync(join(dir,'commands.log'),[args.join(' '),r.stderr.slice(-500),r.stdout.slice(0,600),''].join('\n'))
  if(r.error)throw r.error
  assert.equal(r.status===0,!failure,args.join(' ')+'\n'+r.stdout.slice(-800)+'\n'+r.stderr.slice(-800))
  return r.stdout
}
function cli(script,args,input,reason){
  const answer=JSON.parse(run(process.execPath,['--import','tsx',script,...args],input,!!reason))
  if(reason){
    assert.match(answer.error,reason)
    report.checks.push(answer.error)
    return answer
  }else{
    assert.equal(answer.ok,true)
    return answer.data
  }
}
const tool=(args,reason)=>cli('scripts/blender/import.ts',args,null,reason)
const agent=(args,body,reason)=>cli('scripts/agent.ts',args,body,reason)
function make(name,...opts){
  mkdirSync(join(dir,name))
  const output=join(dir,name,'quay.blend')
  run(blender,['--factory-startup','--background','--disable-autoexec','--python-exit-code','1',
    '--python','scripts/blender/sample.py','--',output,...opts])
  return output
}
async function play(version){
  const browser=await launch()
  try{
    const ctx=await browser.newContext({viewport:{width:1260,height:840},serviceWorkers:'block'})
    await ctx.setOffline(true)
    const page=await ctx.newPage()
    page.setDefaultTimeout(30000)
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url())})
    await page.goto(pathToFileURL(path('dist/五山引擎.html')).href)
    await page.waitForFunction(()=>window.wushan?.data().state.tick>22)
    const frame=await page.evaluate(()=>{
      const api=window.wushan,{draws,triangles,software}=api.metrics()
      return {draws,triangles,software,version:api.data().version,online:navigator.onLine,
        seat:api.inspect('landing.seat.middle').source,box:api.inspect('landing.case').source}
    })
    report.frame=frame
    assert.ok(frame.draws>0&&!frame.online)
    assert.equal(frame.version,version)
    assert.match(frame.seat.origin,/中央座位$/)
    assert.match(frame.box.origin,/翻新$/)
    await cleanShot(page,join(dir,'landing.jpg'))
    await page.keyboard.press('e')
    await page.waitForFunction(()=>window.wushan.data().state.actor.seated?.host==='landing.seat')
    await page.keyboard.press('e')
    await page.waitForFunction(()=>!window.wushan.data().state.actor.seated&&!window.wushan.data().state.actor.transition)
    await page.keyboard.press('p')
    await page.locator('#modal [data-action="library"]:visible').click()
    await page.locator('#modal [data-action="addon:porter.phone"]:visible').click()
    await page.locator('[data-action="invoke:porter.phone.pick"]:visible').click()
    await page.waitForFunction(()=>window.wushan.data().state.actor.p[0]>1.8)
    await page.keyboard.press('e')
    await page.waitForFunction(()=>window.wushan.data().state.actor.held==='landing.case')
    await page.keyboard.press('c')
    await page.waitForTimeout(2750)
    await cleanShot(page,join(dir,'holding.jpg'))
    const hit=await page.evaluate(()=>{
      for(const v of [.68,.74,.81,.59,.88])for(const u of [.5,.59,.65,.42]){
        const h=window.wushan.pick(u,v).hits[0]
        if(h?.entity==='landing.case')return h
      }
    })
    assert.equal(hit?.glb?.asset,'pier')
    assert.equal(hit?.blender?.object,'海图箱 · 翻新')
    assert.equal(hit?.blender?.collection,'栈桥 · 候船区')
    assert.equal(hit?.part,'landing.case')
    report.pick=hit
    await page.keyboard.press('g')
    await page.waitForFunction(()=>!window.wushan.data().state.actor.held)
    report.facts=await page.evaluate(()=>window.wushan.events(0).events.map(e=>e.type))
    assert.ok(report.facts.includes('grip.taken')&&report.facts.includes('seat.vacated')&&
      report.facts.includes('app.invoked')&&!report.facts.includes('command.rejected'))
    assert.deepEqual(report.errors,[])
  }finally{await browser.close()}
}
console.log('QA directory',dir)
try{
  emptyProject(root,project,['tests/blender.test.ts'])
  const npm=process.env.npm_execpath
  run(npm?process.execPath:process.platform==='win32'?'npm.cmd':'npm',
    [...(npm?[npm]:[]),'ci',process.argv.includes('--offline-install')?'--offline':'--prefer-offline','--no-audit','--no-fund'])
  run(process.execPath,['node_modules/typescript/bin/tsc','--noEmit'])
  if(process.argv.includes('--panels')){
    const {reviewCabinet}=await import('./blender-panels.mjs')
    report.panels=await reviewCabinet({dir,project,blender,run,tool,agent,write,digest,json})
    console.log('Verified',report.panels.model,report.panels.bytes,'bytes')
  }else await reviewPier()
  report.ok=true
}finally{
  writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n')
  if(!process.argv.includes('--keep'))rmSync(project,{recursive:true,force:true})
}
async function reviewPier(){
  const original=make('one'),next=make('two','--finish'),raw=make('plain','--plain'),bad=make('wrong','--wrong-units')
  const checksum=()=>createHash('sha256').update(readFileSync(original)).digest('hex')
  const initial=checksum()
  const group=tool(['list',original]).collections.find(c=>c.package)
  const operation=(op,file,...options)=>[op,file,'--collection',group.name,...options]
  const verify={steps:[
    {ticks:12},{cmd:{type:'sit',id:'landing.seat.middle'},ticks:184},{cmd:{type:'stand'},ticks:95},
    // Reach down, take the supported box, then lift clear of the pier.
    // The pickup view points downward, so a throw before lift can leave
    // the original contact pair intact and never start a new collision.
    {cmd:{type:'travel',id:'landing.pickup'},ticks:12},{cmd:{type:'grab',id:'landing.case'},ticks:58},
    {cmd:{type:'turn',radians:.42},ticks:10},{cmd:{type:'throw',charge:.21},ticks:180}
  ],expect:[{type:'seat.occupied',target:'landing.seat.middle'},{type:'seat.vacated'},{type:'grip.taken',target:'landing.case'},
    {type:'grip.turned'},{type:'grip.thrown',subject:'landing.case'},{type:'body.impact',subject:'landing.case',target:'landing.pier'}]}
  write('verify.json',verify)
  const preview=tool(operation('preview',original,'--verify','verify.json'))
  assert.equal(existsSync(path(preview.file)),false)
  assert.equal(existsSync(path('public/'+preview.model)),false)
  const plain=tool(operation('preview',raw,'--annotations',raw.replace('.blend','.json')))
  assert.deepEqual(plain.origins,preview.origins)
  assert.equal(plain.compatibility,preview.compatibility)
  tool(operation('apply',bad),/unit-mismatch/)
  write('lost.json',{schema:1,objects:{'中央座位':{ws_host:'不存在'}}})
  tool(operation('apply',original,'--annotations','lost.json'),/missing-link/)
  write('dupe.json',{schema:1,objects:{'朝向器材':{ws_id:'landing.case',ws_role:'anchor'}}})
  tool(operation('apply',original,'--annotations','dupe.json'),/duplicate-id/)
  const installed=tool(operation('apply',original,'--expect',preview.version))
  assert.equal(installed.model,preview.model)
  const generated=path(installed.file),stamp=statSync(generated).mtimeMs
  const again=tool(operation('apply',original))
  assert.ok(!again.applied&&again.newModelBytes===0&&statSync(generated).mtimeMs===stamp)
  const hand='content/packs/porter.json'
  mkdirSync(path('content/packs'),{recursive:true})
  write(hand,{schema:1,id:'porter',map:'tide',requires:['landing'],title:'协作者',entities:[],
    apps:[{id:'porter.phone',title:'渡口',icon:'box',description:'寄送一件行李',entries:[
      {id:'pick',title:'到器材领取点',icon:'pin',cmd:{type:'travel',id:'landing.pickup'}}]}],
    rules:[{id:'porter.counter',on:{type:'grip.taken',target:'landing.case'},do:[{op:'increment',key:'porter.count',amount:1}]}]})
  const untouched=digest(hand)
  const before=agent(['tide','run'],{steps:verify.steps})
  assert.equal(before.snapshot.state.flags['porter.count'],1)
  const thrown=before.history.events.find(e=>e.type==='grip.thrown'&&e.subject==='landing.case')
  assert(before.history.events.some(e=>e.type==='body.impact'&&e.subject==='landing.case'&&
    e.target==='landing.pier'&&e.tick>thrown.tick&&e.cause===thrown.id))
  // Keep the original rapid input as a separate interruption check.
  // Neither turning the load nor throwing it may block on a pose timer.
  const rapid=verify.steps.map(step=>step.cmd?.type==='grab'?{...step,ticks:10}:step)
  const fast=agent(['tide','run'],{steps:rapid})
  const grip=fast.history.events.filter(e=>e.type.startsWith('grip.'))
  assert.deepEqual(grip.map(e=>e.type),['grip.taken','grip.turned','grip.thrown'])
  assert.deepEqual(grip.map(e=>e.tick-grip[0].tick),[0,10,20])
  assert.equal(fast.snapshot.state.actor.held,null)
  const baseline=agent(['manifest'])
  run(process.execPath,['scripts/build.mjs'])
  const first=json('dist/meta.json')
  const plan=tool(operation('preview',next,'--verify','verify.json'))
  assert.equal(plan.compatible,true)
  assert.notEqual(plan.model,installed.model)
  tool(operation('apply',next,'--expect',installed.version),/version-conflict/)
  const updated=tool(operation('apply',next,'--expect',plan.version,'--verify','verify.json'))
  assert.ok(updated.applied&&updated.newModelBytes>0)
  assert.equal(untouched,digest(hand))
  assert.ok(existsSync(path('public/'+installed.model)))
  assert.equal(initial,checksum())
  const inspector=agent(['tide','inspect','landing.case'])
  assert.ok(inspector.authoring.generated&&!inspector.authoring.writable)
  assert.match(inspector.source.origin,/翻新$/)
  assert.equal(agent(['tide','context'],{schema:1,query:'中央座位'}).items[0].id,'landing.seat.middle')
  assert.equal(tool(['trace','landing','提把']).links[0].id,'landing.case')
  assert.equal(tool(['trace','landing',inspector.definition.view.node]).links[0].id,'landing.case')
  assert.ok(!JSON.stringify(updated.origins).includes(dir))
  const ci=agent(['ci','--config'],{schema:1,baseline,maps:{tide:{schema:1,requireCompatible:true,checks:[{id:'use',...verify}]}}})
  const after=agent(['tide','run'],{steps:verify.steps})
  assert.deepEqual(agent(['tide','replay'],after).snapshot,after.snapshot)
  assert.deepEqual(after.snapshot.state, before.snapshot.state)
  agent(['tide','replay'],before,/version-conflict/)
  const intact=readFileSync(generated)
  write(installed.file,{...json(installed.file),title:'人工改动'})
  tool(operation('apply',next),/stale-pack/)
  assert.equal(json(installed.file).title,'人工改动')
  writeFileSync(generated,intact)
  run(process.execPath,['scripts/build.mjs'])
  const second=json('dist/meta.json')
  assert.equal(first.script,second.script)
  assert.equal(first.manifest.player,second.manifest.player)
  assert.notEqual(first.manifest.maps.tide.paths.pier,second.manifest.maps.tide.paths.pier)
  assert.ok(!second.artifacts[first.manifest.maps.tide.paths.pier])
  report.rebuild={first:installed.model,repeatBytes:again.newModelBytes,next:updated.model,bytes:updated.bytes,
    untouched:untouched===digest(hand),compatible:updated.compatible,ticks:ci.maps.tide.checks[0].ticks,
    deltaBytes:ci.maps.tide.impact.costs.deltaBytes,links:Object.keys(updated.origins).length}
  await play(updated.version)
  if(process.argv.includes('--vehicle')){
    const {reviewRig}=await import('./blender-vehicle.mjs')
    report.vehicle=await reviewRig({dir,project,blender,run,tool,agent,write,digest})
  }
  console.log('Verified',report.rebuild,report.frame.draws,'draws')
}
