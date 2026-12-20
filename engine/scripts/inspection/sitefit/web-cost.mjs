// SPDX-License-Identifier: MIT
// Local, paired cold contexts. Serve the exact gzip variants used by the
// game. Count response body bytes separately from GPU draw statistics.
import assert from 'node:assert/strict'
import {statSync,createReadStream,readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {resolve,sep,extname} from 'node:path'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {launch} from '../../chrome.mjs'

const [before,after,poses,out,repetitions='3',...names]=process.argv.slice(2)
const samples=JSON.parse(readFileSync(poses,'utf8'))
const shots=names.map(name=>samples.find(a=>a[0]===name))
assert.ok(shots.length&&shots.every(Boolean))
const roots=[before,after].map(p=>resolve(p)),runs=[],errors=[]
for(const root of roots)assert.ok(existsSync(resolve(root,'index.html')))
mkdirSync(out,{recursive:true})
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css',
  '.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.wasm':'application/wasm'}
let traffic=[],active=0
const host='127.0.0.1',port=4526
const server=createServer((req,res)=>{
  try{
    assert.equal(req.method,'GET')
    const root=roots[active]
    const path=decodeURIComponent(new URL(req.url,'http://local/').pathname)
    if(path==='/favicon.ico'){res.writeHead(204);return res.end()}
    const file=resolve(root,'.'+(path==='/'?'/index.html':path))
    if(!file.startsWith(root+sep)||!statSync(file).isFile())throw Error()
    const gzip=/\bgzip\b/.test(req.headers['accept-encoding']??'')&&existsSync(file+'.gz')
    const url=gzip?file+'.gz':file,size=statSync(url).size
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Content-Length':size,
      'Cache-Control':/[./][0-9a-f]{12,16}\./.test(path)?'private,max-age=31536000,immutable':'private,no-cache',
      Vary:'Accept-Encoding',...(gzip?{'Content-Encoding':'gzip'}:{})})
    traffic.push([path,size])
    const stream=createReadStream(url)
    stream.on('error',()=>res.destroy())
    res.on('close',()=>stream.destroy())
    stream.pipe(res)
  }catch{res.writeHead(404);res.end('Not found')}
})
server.listen(port,host)
await once(server,'listening')
let browser
const total=s=>s.reduce((n,v)=>n+v[1],0)
const mobile=!!process.env.TOUCH
try{
  browser=await launch()
  for(let i=0;i<Number(repetitions);i++)for(active of(i%2?[1,0]:[0,1])){
    const label=active?'after':'before',trial=i+1
    const context=await browser.newContext({locale:'zh-CN',isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,
      serviceWorkers:'block',viewport:mobile?{width:844,height:390}:{width:1280,height:768}})
    const page=await context.newPage()
    page.setDefaultTimeout(120000)
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('response',r=>{if(r.status()>=400)errors.push([label,r.status(),r.url()])})
    page.on('console',m=>{if(/GL_INVALID|lost context|Model art unavailable|THREE.WebGLProgram|framebuffer/i.test(m.text()))
      errors.push([label,m.text().slice(0,300)])})
    traffic=[]
    await page.addInitScript(()=>performance.setResourceTimingBufferSize(10000))
    await page.goto('http://'+host+':'+port+'/?capture#'+shots[0][1])
    await page.waitForFunction(()=>window.wushan?.renderSteps)
    await page.mouse.move(-9,-9)
    const state=await page.evaluate(async()=>{
      const w=window.wushan,ready=performance.now()
      document.activeElement?.blur()
      w.command({type:'cycle',pace:'paused'})
      w.command({type:'weather',mode:'clear',seconds:0})
      w.renderSteps(3)
      await w.warm()
      w.renderSteps(0)
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      return {ready,warm:performance.now(),gl:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'n/a',
        size:[canvas.width,canvas.height],depth:gl.getParameter(gl.DEPTH_BITS),samples:gl.getParameter(gl.SAMPLES)}
    })
    let last=shots[0][1],offset=0
    const run={label,trial,state,cold:total(traffic),stages:[]};runs.push(run)
    for(const [name,id,eye,target,fov=65,hour=13] of shots){
      const sample=await page.evaluate(async({eye,target,fov,hour,id,travel})=>{
        const w=window.wushan,start=performance.now()
        w.frameFrom(null)
        if(travel)w.command({type:'travel',id})
        w.command({type:'time',hour})
        w.renderSteps(40)
        await w.warm()
        w.frameFrom({eye,target,fov})
        w.renderSteps(1);await w.warm();w.renderSteps(0);await w.warm()
        const c=document.querySelector('canvas'),gl=c.getContext('webgl2')
        const pixel=new Uint8Array(4)
        const flush=()=>gl.readPixels(c.width>>1,c.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        flush()
        const m=w.renderSteps(0),settle=performance.now()-start
        const times=[]
        for(let j=0;j<12;j++){
          const t=performance.now()
          w.renderSteps(0);flush()
          if(j>=2)times.push(+(performance.now()-t).toFixed(3))
        }
        const reject=w.events(0).events.filter(e=>e.type==='command.rejected').map(x=>x.data)
        return {size:[c.width,c.height],settle,draws:m.metrics.draws,triangles:m.metrics.triangles,position:m.fixed,
          grounded:w.data().state.actor.grounded,times,error:gl.getError(),reject}
      },{eye,target,fov,hour,id,travel:id!==last})
      last=id
      const files=traffic.slice(offset)
      offset+=files.length
      const common=files.filter(([name])=>name.includes('/campus/art/'))
      const stage={name,id,...sample,requests:files.length,bodyBytes:total(files),art:common,artBytes:total(common)}
      run.stages.push(stage)
      if(sample.error||sample.reject.length)errors.push([label,name,sample.error,sample.reject])
    }
    writeFileSync(resolve(out,label+'-'+trial+'-requests.json'),JSON.stringify(traffic)+'\n')
    await context.close()
    console.log(label,trial,'warm',state.warm.toFixed(0),'bytes',run.cold,run.stages.map(s=>s.name+' '+s.artBytes+'/'+s.triangles).join(' '))
    writeFileSync(resolve(out,'report.json'),JSON.stringify({mobile,runs,errors},null,2)+'\n')
  }
  assert.deepEqual(errors,[])
}finally{
  if(browser)await browser.close()
  server.close()
  server.closeAllConnections()
}
