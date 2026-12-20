// SPDX-License-Identifier: MIT
// Independent author exercise. Only Blender, public CLIs and real controls.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {appendFileSync,constants,copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch,cleanShot} from '../chrome.mjs'
import {emptyProject} from './author-kit.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const output=resolve(process.env.QA_OUT||join(root,'local/watch'))
mkdirSync(output,{recursive:true})
const dir=mkdtempSync(join(output,'qa-')),project=join(dir,'project')
const sample='docs/examples/authoring/',watch=sample+'watch/'
const path=p=>join(project,p),read=p=>JSON.parse(readFileSync(path(p),'utf8'))
const write=(p,obj)=>writeFileSync(path(p),JSON.stringify(obj,null,2)+'\n')
const copy=(from,to)=>{
  mkdirSync(dirname(path(to)),{recursive:true})
  copyFileSync(path(from),path(to),constants.COPYFILE_EXCL)
}
const report={maps:{},errors:[]}
const blender=process.env.BLENDER??(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender')
function run(exe,args,body,failed=false){
  const r=spawnSync(exe,args,{cwd:project,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024,
    input:body===undefined?'':JSON.stringify(body),shell:process.platform==='win32'&&exe.endsWith('.cmd')})
  if(r.error)throw r.error
  appendFileSync(join(dir,'commands.log'),[args.join(' '),r.stderr.slice(-400),r.stdout.slice(0,640),''].join('\n'))
  assert.equal(r.status===0,!failed,args.join(' ')+'\n'+r.stdout.slice(0,1000)+'\n'+r.stderr.slice(-700))
  return r.stdout
}
function call(script,args,input,failure){
  const r=JSON.parse(run(process.execPath,['--import','tsx','scripts/'+script+'.ts',...args],input,!!failure))
  if(failure){assert.equal(r.error,failure);return r}
  assert.equal(r.ok,true)
  return r.data
}
const agent=(...args)=>call('agent',...args),tool=(...args)=>call('blender/import',args)
function artwork(source,name,collection){
  const file=path('art/'+name+'.blend')
  run(blender,['--factory-startup','--background','--disable-autoexec','--python-exit-code','1','--python',source,'--',file])
  assert.ok(tool('list',file).collections.some(x=>x.name===collection))
  const preview=tool('preview',file,'--collection',collection)
  assert.ok(!existsSync(path(preview.file)))
  const applied=tool('apply',file,'--collection',collection,'--expect',preview.version)
  assert.ok(applied.applied&&applied.changed&&applied.bytes>0)
  assert.equal(applied.version,preview.version)
  write('proof/'+name+'.json',applied)
}
function verify(map,repo){
  const use=(op,input,failure)=>agent([map,op],input,failure)
  const base=use('discover').version,mount=read(watch+map+'.nightwatch.json')
  const addon=read(watch+'nightwatch.json'),{light,pad}=mount.bindings
  const {steps}=read(watch+'play.json')
  const completed={type:'activity.completed',subject:'nightwatch.shift'}
  const check={steps,expect:[
    {type:'grip.taken',target:light},{type:'zone.entered',subject:light,target:pad},
    {type:'grip.released',target:light},{type:'zone.settled',origin:'physics',subject:light,target:pad},
    {type:'custom.nightwatch.safe',origin:'rule',subject:light,target:pad},completed,
    {type:'state.changed',where:{key:'nightwatch.shifts',value:1}}
  ]}
  const change={schema:1,id:'watch.install',author:'mei',mount,addon,verify:check}
  const batch={schema:1,base,changes:[change]}
  const bad=structuredClone(batch)
  bad.changes[0].mount.bindings.light=pad
  const rejected=use('integrate',bad,'integration-failed')
  assert.ok(rejected.issues.some(x=>x.code==='incompatible-binding'))
  write('proof/'+map+'-diagnosis.json',rejected)
  const preview=use('integrate',batch)
  assert.equal(use('validate').version,base)
  const file=repo.project.mount.replace('<map>',map).replace('<addon>',addon.id)
  copy(watch+map+'.nightwatch.json',file)
  const version=use('validate').version
  assert.equal(version,preview.version)
  const item=agent([map,'inspect',light]),rule=agent([map,'inspect','nightwatch.rest'])
  assert.ok(rule.uses.includes(light)&&rule.source.origin.startsWith(file+'#'))
  assert.equal(rule.source.file,'content/addons/nightwatch.json')
  write('proof/'+map+'-sources.json',{item,rule})
  write('proof/'+map+'-verify.json',check)
  const early=use('run',{steps:[steps[0],steps[1],steps[4]]})
  assert.ok(early.history.events.some(e=>e.type==='grip.released'&&e.target===light))
  assert.ok(!early.history.events.some(e=>e.type==='activity.completed'||e.type==='custom.nightwatch.safe'))
  const replay=use('run',{steps})
  assert.equal(replay.snapshot.state.flags['nightwatch.shifts'],1)
  assert.equal(replay.snapshot.state.actor.held,null)
  assert.deepEqual(use('replay',replay).snapshot,replay.snapshot)
  write('proof/'+map+'-run.json',replay)
  const chain=['zone.settled','custom.nightwatch.safe','activity.waypoint','activity.completed','state.changed']
  let parent
  const causes=chain.map(type=>{
    const e=replay.history.events.find(e=>e.type===type&&(parent?e.cause===parent:e.subject===light&&e.target===pad))
    assert.ok(e,type)
    parent=e.id
    return e.id
  })
  report.maps[map]={version,light,pad,early:early.snapshot.state.challenge?.stage,causes,ticks:replay.snapshot.state.tick}
  return {schema:1,expected:version,checks:[{id:'watch',...check}]}
}
function revise(){
  const map='tide',version=report.maps.tide.version,check=read('proof/tide-verify.json')
  const use=(op,body)=>agent([map,op],body)
  const proposal={schema:1,map,version,id:'record.shift',author:'wen',pack:'logbook',
    create:{title:'值班簿',requires:['nightwatch']},edits:[{op:'add',section:'rules',value:{
      id:'logbook.sign',on:{type:'activity.completed',subject:'nightwatch.shift'},
      do:[{op:'increment',key:'logbook.pages',amount:1}]
    }}],verify:{...check,expect:[...check.expect,{type:'state.changed',where:{key:'logbook.pages',value:1}}]}}
  write('proof/proposal.json',proposal)
  const plan=use('preview',proposal)
  assert.equal(use('validate').version,version)
  const receipt=use('commit',plan)
  write('proof/plan.json',plan)
  write('proof/receipt.json',receipt)
  const replay=use('replay',plan)
  assert.equal(replay.snapshot.state.flags['logbook.pages'],1)
  write('proof/history.json',agent([map,'history',proposal.id]))
  const changed=use('validate').version
  assert.notEqual(version,changed)
  use('rollback',receipt)
  assert.equal(use('validate').version,version)
  assert.ok(!existsSync(path('content/packs/logbook.json')))
  assert.deepEqual(read('content/addons/nightwatch.json'),read(watch+'nightwatch.json'))
  report.revision={version,changed,restored:version}
}
async function play(browser,map){
  const ctx=await browser.newContext({viewport:{width:1140,height:720},serviceWorkers:'block'})
  try{
    await ctx.setOffline(true)
    const page=await ctx.newPage(),result=report.maps[map]
    page.setDefaultTimeout(18000)
    page.on('pageerror',e=>report.errors.push(e.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url())})
    await page.goto(pathToFileURL(path('dist/worlds/'+map+'/五山引擎.html')).href)
    await page.waitForFunction(()=>window.wushan?.data().state.tick>6&&window.wushan.metrics().draws>0)
    await page.keyboard.press('p')
    await page.locator('[data-action="addon:nightwatch.phone"]:visible').click()
    await page.locator('[data-action="invoke:nightwatch.phone.start"]:visible').click()
    await page.waitForFunction(()=>window.wushan.data().state.challenge?.id==='nightwatch.shift')
    await page.keyboard.press('e')
    await page.waitForFunction(id=>window.wushan.data().state.actor.held===id,result.light)
    await page.keyboard.press('c')
    await page.waitForTimeout(620)
    await cleanShot(page,join(dir,map+'-carry.jpg'))
    await page.keyboard.down('w')
    try{
      await page.waitForFunction(z=>window.wushan.data().state.actor.p[2]<z,map==='tide'?.09:-2.15)
    }finally{await page.keyboard.up('w')}
    await page.waitForFunction(()=>window.wushan.data().state.challenge?.stage===2)
    await page.waitForTimeout(450)
    await page.keyboard.press('g')
    await page.waitForFunction(()=>window.wushan.data().state.flags['nightwatch.shifts']===1)
    await cleanShot(page,join(dir,map+'-settled.jpg'))
    const frame=await page.evaluate(()=>{
      const api=window.wushan,{map,version,state}=api.data(),{draws,triangles}=api.metrics()
      return {map,version,draws,triangles,online:navigator.onLine,held:state.actor.held,events:api.events(0).events}
    })
    write('proof/'+map+'-browser.json',frame)
    const {events,...metrics}=frame
    assert.equal(frame.map,map)
    assert.equal(frame.version,result.version)
    assert.ok(!frame.online&&frame.draws>0&&frame.triangles>0&&!frame.held)
    assert.ok(events.some(e=>e.type==='app.invoked'&&e.origin==='player'))
    assert.ok(events.some(e=>e.type==='zone.settled'&&e.subject===result.light))
    assert.ok(!events.some(e=>e.type==='command.rejected'))
    assert.deepEqual(report.errors,[])
    result.browser=metrics
  }finally{await ctx.close()}
}

console.log('QA directory',dir)
try{
  emptyProject(root,project,['docs/examples/authoring'])
  mkdirSync(path('proof'))
  const npm=process.env.npm_execpath
  run(npm?process.execPath:process.platform==='win32'?'npm.cmd':'npm',
    [...(npm?[npm]:[]),'ci',process.argv.includes('--offline-install')?'--offline':'--prefer-offline','--no-audit','--no-fund'])
  const repo=agent(['discover'])
  assert.deepEqual(repo.maps,[])
  artwork('scripts/blender/sample.py','quay','栈桥 · 候船区')
  artwork(watch+'lamp.py','watch','夜航 · 交接灯')
  const trace=tool('trace','keeper','木柄')
  assert.equal(trace.links[0].id,'keeper.lamp')
  write('proof/trace.json',trace)
  copy(sample+'haven.json','content/packs/cove.json')
  copy(watch+'harbour.json','content/packs/harbour.json')
  copy(watch+'nightwatch.json','content/addons/nightwatch.json')
  const maps={tide:verify('tide',repo),haven:verify('haven',repo)}
  revise()
  const ci=agent(['ci','--config'],{schema:1,maps})
  write('proof/ci.json',ci)
  for(const map of Object.keys(maps)){
    run(process.execPath,['scripts/build.mjs','--map='+map])
    const meta=read('dist/worlds/'+map+'/meta.json')
    assert.deepEqual(Object.keys(meta.manifest.maps),[map])
    assert.equal(!!meta.manifest.maps[map].paths.wick,map==='tide')
    assert.ok(!Object.keys(meta.inputs).some(p=>/campusView|view\/grounds/.test(p)))
  }
  const browser=await launch()
  try{
    report.chrome=browser.version()
    for(const map of Object.keys(maps))await play(browser,map)
  }finally{await browser.close()}
  report.ok=true
  console.log('Verified',report.maps)
}finally{
  writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n')
  if(!process.argv.includes('--keep'))rmSync(project,{recursive:true,force:true})
}
