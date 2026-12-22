// SPDX-License-Identifier: MIT
// Run on a trusted build. Record CPU and transfer evidence, not simulated FPS.
import {launch,enterWorld,cleanShot} from '../chrome.mjs'
import {walkReport} from './walk-report.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createReadStream,readFileSync,writeFileSync,mkdirSync,realpathSync,statSync} from 'node:fs'
import {join,resolve,sep,extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const [input,out,fragment='here_-12016_4750_177_0_760',seconds='12',trace]=process.argv.slice(2)
assert(input&&out&&(!trace||trace==='--trace')&&Number(seconds)>=2&&Number(seconds)<=120,
  'walk-cost.mjs web | OFFLINE_HTML NEW_DIR [fragment] [seconds] [--trace]')
assert(/^[A-Za-z0-9_.-]{1,80}$/.test(fragment))
mkdirSync(out)
let server,browser
if(input==='web'){
  const dir=realpathSync('dist/worlds/campus')
  const {artifacts}=JSON.parse(readFileSync(join(dir,'meta.json')))
  server=createServer((req,res)=>{
    try{
      assert(req.method==='GET'&&req.headers.host==='127.0.0.1:'+server.address().port)
      const file=decodeURIComponent(new URL(req.url,'http://localhost/').pathname).slice(1)||'index.html'
      if(file==='favicon.ico'){res.writeHead(204).end();return}
      assert(Object.hasOwn(artifacts,file))
      const gzip=/\bgzip\b/.test(req.headers['accept-encoding']??'')&&Object.hasOwn(artifacts,file+'.gz')
      const key=gzip?file+'.gz':file
      const disk=realpathSync(resolve(dir,key))
      assert(disk.startsWith(dir+sep)&&statSync(disk).size===artifacts[key].bytes)
      const type={'.js':'text/javascript','.html':'text/html; charset=utf-8','.json':'application/json',
        '.svg':'image/svg+xml','.css':'text/css','.wasm':'application/wasm'}[extname(file)]
      res.writeHead(200,{'content-type':type||'application/octet-stream','content-length':artifacts[key].bytes,
        'cache-control':'private,max-age=600','vary':'Accept-Encoding',...(gzip?{'content-encoding':'gzip'}:{})})
      const stream=createReadStream(disk)
      res.on('close',()=>stream.destroy())
      stream.on('error',()=>res.destroy())
      stream.pipe(res)
    }catch{res.writeHead(404).end()}
  })
  server.listen(0,'127.0.0.1');await once(server,'listening')
}
const url=server?new URL('http://127.0.0.1:'+server.address().port+'/'):pathToFileURL(resolve(input))
url.hash=fragment
const errors=[],requests=[]
try{
  browser=await launch()
  const p=await browser.newPage({offline:url.protocol==='file:',locale:'zh-CN',serviceWorkers:'block',viewport:{width:1280,height:720}})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
  p.on('request',r=>{if(r.url().startsWith('http'))requests.push(new URL(r.url()).pathname.slice(0,128))})
  p.setDefaultTimeout(92000)
  await p.addInitScript(()=>{
    performance.setResourceTimingBufferSize(8192)
    const gl=WebGL2RenderingContext.prototype
    const ops=[],long=[]
    for(const key of ['compileShader','linkProgram','getProgramParameter','bufferData','texImage2D','texSubImage2D']){
      const raw=gl[key]
      gl[key]=function(...args){
        const start=performance.now(),v=raw.apply(this,args),ms=performance.now()-start
        if(ms>.6||key!=='getProgramParameter')ops.push([+start.toFixed(1),key,+ms.toFixed(2),key==='bufferData'?args[1]?.byteLength:0])
        return v
      }
    }
    new PerformanceObserver(q=>{for(const e of q.getEntries())long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask'})
    window.bench={ops,long,frames:[]}
  })
  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await enterWorld(p,false)
  await p.mouse.move(-10,-10)
  await p.evaluate(()=>{document.activeElement?.blur();wushan.command({type:'cycle',pace:'paused'})})
  const status=()=>p.evaluate(()=>{
    const w=wushan,a=w.data().state.actor,m=w.metrics()
    return {p:a.p,yaw:a.yaw,grounded:a.grounded,software:m.software,scale:m.scale,
      timing:m.timing,bytes:m.resources.readBytes,loaded:m.campus.loaded,decode:m.campus.stream.decode,art:m.campus.stream.sites,
      physics:m.physics,errors:m.campus.errors,peak:m.campus.stream.peakUploadedBytes,triangles:m.triangles,draws:m.draws}
  })
  await p.waitForTimeout(1550)
  const initial=await status()
  console.log('initial',initial.p,initial.yaw,initial.software,initial.loaded,initial.art?.ready,initial.timing.intervalMs)
  await cleanShot(p,join(out,'in.jpg'))
  const cdp=trace?await p.context().newCDPSession(p):undefined
  if(cdp){await cdp.send('Profiler.enable');await cdp.send('Profiler.start')}
  const shots=[]
  await p.evaluate(()=>{
    const b=window.bench
    b.start=performance.now()
    let previous=b.start
    function record(t){
      const now=performance.now(),gap=now-previous
      previous=now
      const m=wushan.metrics(),s=m.campus.stream
      b.frames.push([+now.toFixed(1),+gap.toFixed(1),m.frame,+m.timing.submittedMs.toFixed(1),m.timing.fixedSteps,m.draws,m.triangles,
       m.resources.readBytes,s.uploads,s.evictions,s.decode.totalMs,s.plans,s.planMs,s.sites?.loads,m.campus.waiting,m.physics?.count,
       b.frames.length%24===0?wushan.data().state.actor.p:null,t])
      requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
  })
  for(const phase of ['idle','first','return','again']){
    if(phase!=='idle'){
      if(phase!=='first')await p.evaluate(()=>wushan.command({type:'look',pitch:-.08,yaw:wushan.data().state.actor.yaw+Math.PI}))
      if(phase!=='first')await p.waitForTimeout(480)
      await p.keyboard.down('Shift')
      await p.keyboard.down('w')
    }
    const at=await p.evaluate(()=>performance.now())
    await p.waitForTimeout(phase==='idle'?1900:1000*Number(seconds))
    const end=await p.evaluate(()=>performance.now())
    if(phase!=='idle'){await p.keyboard.up('w');await p.keyboard.up('Shift')}
    const state=await status()
    shots.push({phase,at,end,...state,network:requests.length})
    console.log(phase,state.p,state.yaw,state.loaded,state.timing.intervalMs,state.timing.stepMs)
    if(phase==='first')await cleanShot(p,join(out,'out.jpg'))
  }
  if(cdp){const {profile}=await cdp.send('Profiler.stop');writeFileSync(join(out,'cpu.json'),JSON.stringify(profile))}
  const bench=await p.evaluate(()=>({...window.bench,assets:performance.getEntriesByType('resource')
    .filter(v=>v.name.startsWith('http')).map(v=>[new URL(v.name).pathname,v.startTime,v.responseEnd,v.transferSize])}))
  const raw={fragment,seconds:Number(seconds),chromiumVersion:browser.version(),initial,shots,bench,errors,requests}
  const report=walkReport(raw)
  writeFileSync(join(out,'profile.json'),JSON.stringify(raw))
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')
  console.table(report.legs.map(r=>({phase:r.phase,metres:r.displacement,p95:r.rafMs?.p95,over25:r.over25,
    submit:r.submitMs?.p95,transfers:r.transfers,bytes:r.transferBytes,links:r.links})))
  assert.deepEqual(errors,[])
  for(const r of report.legs){
    assert(r.rafMs?.count&&r.submitMs?.count,'No frame evidence for '+r.phase)
    assert.deepEqual(r.errors,[])
    if(r.phase!=='idle')assert(r.displacement>=Number(seconds)*2,'Route obstructed during '+r.phase)
  }
}finally{await browser?.close();server?.close()}
