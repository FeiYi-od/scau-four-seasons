// SPDX-License-Identifier: MIT
// Real CPU, browser and HTTP cache. Browser route interception disables the
// Chromium cache, so a loopback-only relay measures actual response bodies.
import {strict as assert} from 'node:assert'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {createServer,request} from 'node:http'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,dirname,resolve} from 'node:path'
import {readFileSync,writeFileSync,appendFileSync,mkdtempSync,mkdirSync,cpSync,rmSync,readdirSync,existsSync} from 'node:fs'
import {launch} from '../chrome.mjs'
import {emptyProject} from './author-kit.mjs'

const root=fileURLToPath(new URL('../../',import.meta.url))
const out=resolve(process.env.QA_OUT||join(root,'local/bundles'))
mkdirSync(out,{recursive:true})
const dir=mkdtempSync(join(out,'run-')),project=join(dir,'project')
const logs=join(dir,'commands.log'),report={samples:[],builds:[],checks:[]}
const save=()=>writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2))
const requested=Number(process.env.QA_PORT??0)
let port=requested,base
const source=p=>join(project,p)
const input=p=>JSON.parse(readFileSync(source(p),'utf8'))
const write=(p,v)=>writeFileSync(source(p),JSON.stringify(v,null,2)+'\n')
function run(cmd,args,success=true){
  const start=performance.now()
  const res=spawnSync(cmd,args,{cwd:project,encoding:'utf8',timeout:180000,
    shell:process.platform==='win32'&&cmd.endsWith('.cmd')})
  appendFileSync(logs,[cmd+' '+args.join(' '),res.stdout,res.stderr,''].join('\n'))
  if(res.error)throw res.error
  assert.equal(res.status===0,success,String(res.stderr).slice(-1200))
  return {ms:Math.round(performance.now()-start),stdout:res.stdout,stderr:res.stderr}
}
function build(...flags){
  const info=run(process.execPath,['scripts/build.mjs',...flags])
  const map=flags.find(n=>n.startsWith('--map='))?.slice(6)
  const meta=input('dist/'+(map?'worlds/'+map+'/':'')+'meta.json')
  const {script,artifacts,manifest}=meta
  const item={flags,ms:info.ms,script,scriptBytes:artifacts[script+'.gz'].bytes,html:artifacts['五山引擎.html'].bytes,
    maps:Object.keys(manifest.maps),files:Object.keys(artifacts).length}
  report.builds.push(item)
  console.log('build',item.maps.join('+'),item.script,item.html,'bytes')
  return meta
}
function copy(p){cpSync(join(root,p),source(p),{recursive:true})}
function cleanProject(){
  emptyProject(root,project,['public/models/workshop.glb.gz'])
  for(const name of readdirSync(join(root,'content/packs'))){
    const p='content/packs/'+name
    if(name.endsWith('.json')&&JSON.parse(readFileSync(join(root,p),'utf8')).map==='workshop')copy(p)
  }
  for(const name of readdirSync(join(root,'content/installs'))){
    if(!name.endsWith('.json'))continue
    const p='content/installs/'+name,link=JSON.parse(readFileSync(join(root,p),'utf8'))
    if(link.map==='workshop'){copy(p);copy('content/addons/'+link.addon+'.json')}
  }
  const npm=process.env.npm_execpath
  const cmd=npm?process.execPath:process.platform==='win32'?'npm.cmd':'npm'
  run(cmd,[...(npm?[npm]:[]),'ci',process.argv.includes('--offline-install')?'--offline':'--prefer-offline','--no-audit','--no-fund'])
  assert.ok(existsSync(source('node_modules/esbuild/package.json')))
  assert.ok(!existsSync(source('public/campus'))&&!existsSync(source('content/venues')))
  const meta=build()
  assert.deepEqual(Object.keys(meta.manifest.maps),['workshop'])
  assert.equal(Object.keys(meta.inputs).some(k=>/src\/(adapters\/campusView|view\/campus|view\/grounds|content\/(roads|cover))\.ts$/.test(k)),false)
  assert.equal(Object.keys(meta.artifacts).some(k=>/campus\/|models\/(arena|blue|yellow)\./.test(k)),false)
  report.checks.push('clean-install-workshop')
  return meta
}

const log=[]
let fault,hold
function relay(req,res){
  const url=new URL(req.url,base)
  if(!['127.0.0.1','bundle-probe.test'].includes(url.hostname)||req.method!=='GET'){res.writeHead(403);res.end();return}
  const path=decodeURIComponent(url.pathname),row={path,started:Date.now(),cache:req.headers['cache-control']}
  log.push(row)
  if(fault?.path===path&&fault.status){
    row.status=fault.status;row.fault=true
    res.writeHead(fault.status);res.end()
    return
  }
  const upstream=request({host:'127.0.0.1',port,path:url.pathname+url.search,
    headers:{'accept-encoding':req.headers['accept-encoding']??'identity'}},response=>{
    row.status=response.statusCode
    row.bytes=Number(response.headers['content-length']??0)
    const forward=()=>{
      res.writeHead(response.statusCode,response.headers)
      if(fault?.path===path&&fault.remaining>0){
        // The GZip timestamp is outside the payload CRC. Change only one
        // header byte: same length, same expanded model, different digest.
        fault.remaining--;row.fault=true
        const chunks=[]
        response.on('data',c=>chunks.push(c)).on('end',()=>{
          const bytes=Buffer.concat(chunks)
          bytes[4]^=1;res.end(bytes)
        })
      }else response.pipe(res)
      res.on('finish',()=>{row.finished=Date.now()})
    }
    if(hold===path)setTimeout(forward,280)
    else forward()
  })
  upstream.on('error',()=>{res.writeHead(502);res.end()})
  upstream.end()
}

let browser,child,server
async function start(){
  child=spawn(process.execPath,['scripts/serve.mjs'],{cwd:project,
    env:{...process.env,PORT:String(port),HOST:'127.0.0.1'}})
  const [banner]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Local server did not start')})])
  const actual=/http:\/\/127\.0\.0\.1:(\d+)\//.exec(String(banner))
  assert.ok(actual,'Expected a loopback HTTP listener')
  port=Number(actual[1])
  server=createServer(relay).listen(requested?requested+1:0,'127.0.0.1')
  await once(server,'listening')
  base='http://127.0.0.1:'+server.address().port
  browser=await launch()
}
const context=(touch=false,insecure=false)=>browser.newContext({
  viewport:touch?{width:390,height:844}:{width:920,height:660},
  isMobile:touch,hasTouch:touch,serviceWorkers:'block',
  ...(insecure?{proxy:{server:base}}:{})
})
async function visit(ctx,label,href,map,broken=false){
  const first=log.length,errors=[],page=await ctx.newPage()
  const url=new URL(href)
  url.searchParams.set('capture','')
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
  try{
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.wushan?.renderSteps||
      /已重试一次|引擎脚本加载失败/.test(document.querySelector('#boot span')?.textContent??''))
    const state=await page.evaluate(async()=>{
      const api=window.wushan,ms=Math.round(performance.now())
      if(!api)return {ms,failed:document.querySelector('#boot span')?.textContent}
      const build=api.data()
      api.command({type:'cycle',pace:'paused'})
      api.command({type:'time',hour:16})
      api.renderSteps(3)
      // The API is playable before the optional sound packs have finished.
      // Do not abort a cold download and count its retry as a warm request.
      await Promise.all([api.warm(),api.audio.ready()])
      const requests=performance.getEntriesByType('resource')
      return {ms,online:navigator.onLine,secure:window.isSecureContext,packed:Object.keys(window.__packed??{}).length,
        map:build.map,version:build.version,hour:api.data().state.hour,tick:api.data().state.tick,
        cacheHits:requests.filter(e=>e.transferSize===0&&e.encodedBodySize>0).length,
        pageErrors:api.metrics().campus?.errors??[]}
    })
    const records=log.slice(first),paths=records.map(r=>r.path)
    const summary={label,...state,bytes:records.reduce((s,r)=>s+(r.bytes||0),0),
      requests:records.length,errors,network:records}
    report.samples.push(summary);save()
    console.log(label,summary.bytes,'bytes',summary.requests,'requests',summary.ms,'ms')
    if(broken)assert.match(state.failed,broken==='script'?/引擎脚本加载失败/:/资源校验失败.*已重试一次/)
    else{
      assert.equal(state.map,map,state.failed??JSON.stringify(errors))
      assert.equal(state.hour,16)
      assert.deepEqual(state.pageErrors,[])
      assert.deepEqual(errors,[])
    }
    return {paths,records,...state,bytes:summary.bytes}
  }finally{await page.close()}
}
async function singleFile(dist,map,label='file:'+map){
  const ctx=await context()
  await ctx.setOffline(true)
  const href=pathToFileURL(source(dist+'/五山引擎.html'))
  href.searchParams.set('map',map)
  const r=await visit(ctx,label,href,map)
  assert.equal(r.online,false)
  assert.equal(r.records.length,0)
  assert.ok(r.packed>0)
  await ctx.close()
}

function checkStage(meta){
  const stage=(ok=true)=>run(process.execPath,['scripts/stage.mjs'],ok)
  stage()
  assert.match(stage().stdout,/Staged 0 of/)
  const key=meta.manifest.player
  const path=source('dist/'+key),dest=source('local/preview/'+key)
  const good=readFileSync(path),bad=Buffer.from(good)
  bad[4]^=1
  writeFileSync(dest,bad);stage()
  assert.ok(readFileSync(dest).equals(good))
  const previous=readFileSync(source('local/preview/index.html'))
  writeFileSync(path,bad)
  assert.match(stage(false).stderr,/Damaged build output/)
  assert.ok(readFileSync(source('local/preview/index.html')).equals(previous))
  const rebuilt=build()
  assert.equal(meta.script,rebuilt.script)
  assert.ok(readFileSync(path).equals(good))
  report.checks.push('stage-reuses-intact','stage-repairs-equal-length','stage-refuses-damaged-source','build-repairs-cache')
}

async function workshop(meta){
  const ctx=await context()
  const cold=await visit(ctx,'cold',base,'workshop')
  const warm=await visit(ctx,'warm',base,'workshop')
  assert.ok(cold.paths.includes('/'+meta.script))
  assert.equal(new Set(cold.paths).size,cold.paths.length)
  assert.deepEqual(warm.paths,['/'])
  const path='content/packs/workshop.move.json',pack=input(path)
  pack.actions[0].description+=' · 校验'
  write(path,pack)
  const next=build()
  const update=await visit(ctx,'content-update',base,'workshop')
  assert.notEqual(cold.version,update.version)
  assert.equal(meta.script,next.script)
  assert.deepEqual(update.paths,['/','/'+next.manifest.maps.workshop.path])
  assert.equal(update.bytes,next.artifacts['index.html.gz'].bytes+next.artifacts[next.manifest.maps.workshop.path+'.gz'].bytes)
  await ctx.close()
  report.checks.push('cold','warm','definition-only-update')
  await singleFile('dist','workshop')
  const key='/'+next.manifest.player
  const phone=await context(true,true)
  fault={path:key,remaining:1}
  const repaired=await visit(phone,'http-phone-retry','http://bundle-probe.test/','workshop')
  assert.equal(repaired.secure,false)
  assert.equal(repaired.paths.filter(p=>p===key).length,2)
  await phone.close()
  const broken=await context()
  fault={path:key,remaining:3}
  const rejected=await visit(broken,'permanent-failure',base,'workshop',true)
  assert.equal(rejected.paths.filter(p=>p===key).length,2)
  await broken.close()
  const missing=await context()
  fault={path:'/'+next.script,status:503}
  await visit(missing,'missing-client',base,'workshop','script')
  fault=null;await missing.close()
  report.checks.push('http-lan-fallback','one-retry-only','no-partial-world','missing-client-message')
  checkStage(next)
}

async function multi(){
  for(const path of ['scripts','art','content','public'])copy(path)
  const meta=build()
  const campus=meta.manifest.maps.campus
  const ctx=await context()
  hold='/'+campus.path
  const cold=await visit(ctx,'campus-delayed-definition',base+'/?map=campus','campus')
  const json=cold.records.find(r=>r.path===hold)
  for(const key of Object.values(campus.surface).flat()){
    const r=cold.records.find(r=>r.path==='/'+key)
    assert.ok(r&&r.started<json.finished,'Spatial asset waited for JSON '+key)
  }
  hold=null
  const warm=await visit(ctx,'campus-warm',base+'/?map=campus','campus')
  assert.deepEqual(warm.paths,['/'])
  const other=await visit(ctx,'other-map',base+'/?map=workshop','workshop')
  assert.equal(other.paths.some(p=>/campus\/|models\/(arena|blue|yellow|player)\.|engine\./.test(p)),false)
  const path='content/packs/workshop.move.json',pack=input(path)
  pack.actions[0].description+=' · 校验'
  write(path,pack)
  const next=build()
  assert.equal(next.script,meta.script)
  assert.equal(next.manifest.maps.campus.path,campus.path)
  assert.notEqual(next.manifest.maps.workshop.path,meta.manifest.maps.workshop.path)
  const untouched=await visit(ctx,'campus-after-workshop-edit',base+'/?map=campus','campus')
  assert.deepEqual(untouched.paths,['/'])
  const edited=await visit(ctx,'workshop-after-own-edit',base+'/?map=workshop','workshop')
  assert.deepEqual(edited.paths,['/','/'+next.manifest.maps.workshop.path])
  await ctx.close()
  await singleFile('dist','campus')
  await singleFile('dist','workshop','file:multi-workshop')
  report.checks.push('parallel-spatial-bootstrap','multi-world-cache-sharing','cross-map-version-isolation','standalone-offline')
  write('content/packs/qa.optional.json',{schema:1,id:'qa.optional',map:'workshop',title:'未启用模型',
    models:{unused:'models/arena.glb.gz'},entities:[]})
  const cropped=build('--map=workshop')
  assert.equal(cropped.script,report.builds[0].script)
  assert.equal(cropped.manifest.maps.workshop.paths.unused,undefined)
  assert.equal(Object.keys(cropped.artifacts).some(p=>p.includes('models/arena.')),false)
  const touch=await context(true)
  await visit(touch,'cropped-mobile',base+'/worlds/workshop/','workshop')
  await touch.close()
  run(process.execPath,['scripts/stage.mjs','--map=workshop'])
  assert.ok(existsSync(source('local/preview/worlds/workshop/五山引擎.html')))
  assert.ok(!existsSync(source('local/preview/worlds/workshop/campus')))
  report.checks.push('unused-model-pruned','isolated-stage')
}

console.log('QA directory',dir)
try{
  const meta=cleanProject()
  await start()
  await workshop(meta)
  if(!process.argv.includes('--quick'))await multi()
  report.ok=true
}finally{
  save()
  await browser?.close()
  server?.close();server?.closeAllConnections()
  child?.kill('SIGTERM')
  if(!process.argv.includes('--keep'))rmSync(project,{force:true,recursive:true})
}
