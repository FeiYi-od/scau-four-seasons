// SPDX-License-Identifier: MIT
// Real requestAnimationFrame clock. Test on the real HTTP build, with no
// capture hooks. Cold start, cold send, then reuse from the handset.
import {launch} from '../../chrome.mjs'
import {writeFileSync,mkdirSync,existsSync,statSync,createReadStream} from 'node:fs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {resolve,join,sep,extname} from 'node:path'
import assert from 'node:assert/strict'

const [path,out]=process.argv.slice(2)
const root=resolve(path),host='127.0.0.1',port=4526
mkdirSync(out,{recursive:true})
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css',
  '.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.wasm':'application/wasm'}
const report={traffic:[],errors:[],stages:[]},slow=Number(process.env.DELAY??0),denied=!!process.env.FAIL
// Exercise the real page queue without slowing initial entry. The base
// atlas is optional. Missing geometry underneath the actor is not.
const landingDelay=Number(process.env.LANDING_DELAY??0),failLanding=!!process.env.LANDING_FAIL
let holdUntil=0,block=false,held=0
const server=createServer((req,res)=>{
  try{
    const url=decodeURIComponent(new URL(req.url,'http://local/').pathname)
    if(url==='/favicon.ico'){res.writeHead(204);return res.end()}
    const file=resolve(root,'.'+(url==='/'?'/index.html':url))
    if(req.method!=='GET'||!file.startsWith(root+sep)||!statSync(file).isFile())throw Error()
    const gzip=/\bgzip\b/.test(req.headers['accept-encoding']??'')&&existsSync(file+'.gz')
    const target=gzip?file+'.gz':file,bytes=statSync(target).size
    report.traffic.push({url,bytes})
    if(denied&&url.includes('overflight.')){res.writeHead(503);return res.end()}
    const reply=()=>{
      if(res.destroyed)return
      res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Content-Length':bytes,
        ...(gzip?{'Content-Encoding':'gzip'}:{}),'Cache-Control':'private, max-age=3600'})
      const stream=createReadStream(target)
      stream.on('error',()=>res.destroy())
      res.on('close',()=>stream.destroy())
      stream.pipe(res)
    }
    if(url.startsWith('/campus/pages/')&&(block||Date.now()<holdUntil)){
      held++
      if(block){res.writeHead(404);return res.end()}
      setTimeout(reply,holdUntil-Date.now())
    }else if(slow&&url.includes('overflight.'))setTimeout(reply,slow)
    else reply()
  }catch{res.writeHead(404);res.end()}
})
const aerial=()=>report.traffic.filter(s=>s.url.includes('/overflight.'))
const sectors=()=>report.traffic.filter(s=>s.url.includes('/campus/flight/'))
server.listen(port,host)
await once(server,'listening')
let browser
try{
  browser=await launch()
  const page=await browser.newPage({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1280,height:720}})
  page.setDefaultTimeout(150000)
  page.on('pageerror',e=>report.errors.push(String(e)))
  page.on('console',m=>{if(/GL_INVALID|lost context|THREE.WebGLProgram|framebuffer/i.test(m.text()))report.errors.push(m.text().slice(0,340))})
  await page.goto('http://'+host+':'+port+'/#campus.xy.fan')
  await page.waitForFunction(()=>window.wushan?.metrics().frame>=2)
  await page.mouse.move(-11,-11)
  report.cold={transit:await page.evaluate(()=>window.wushan.metrics().transit),
    requests:report.traffic.length,bytes:report.traffic.reduce((v,q)=>v+q.bytes,0),aerial:aerial().length}
  assert.equal(report.cold.aerial,0)
  assert.equal(sectors().length,0)
  for(const back of failLanding?[false]:[false,true]){
    if(!back){block=failLanding;holdUntil=Date.now()+landingDelay}
    await page.keyboard.press(back?'p':'m')
    if(back)await page.waitForFunction(()=>[...document.querySelectorAll('[data-action="back"]')].some(e=>
      !e.closest('[inert],[hidden]')&&e.getClientRects().length&&getComputedStyle(e).pointerEvents!=='none'))
    const stage=await page.evaluate(async back=>{
      const w=window.wushan
      const act=key=>{
        const el=[...document.querySelectorAll('[data-action="'+key+'"]')].find(e=>!e.closest('[inert],[hidden]'))
        if(!el)throw Error('No action '+key)
        el.click()
      }
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const before=w.data().state
      if(back){
        act('back')
      }else{
        if(document.querySelector('#map-drawer').hidden)act('directory')
        const input=document.querySelector('#place-search')
        input.value='四柱半圆门廊';input.dispatchEvent(new Event('input',{bubbles:true}))
        act('select:district.qilin37.entry')
        act('travel:district.qilin37.entry')
      }
      document.activeElement?.blur()
      const start=performance.now(),frames=[]
      for(let i=0;i<20&&!w.metrics().transit.active;i++)await next()
      do{
        await next()
        const {transit:t,journey:j,frame}=w.metrics()
        if(t.landing==='loading'&&frames.length%30===0&&Math.hypot(...w.data().state.actor.p.map((v,i)=>v-before.actor.p[i]))>1)
          throw Error('Travel committed before the landing pages arrived')
        frames.push({time:performance.now()-start,frame,phase:t.phase,plate:t.plate,landing:t.landing,
          alpha:t.alpha,ready:t.prepared,waiting:j.pending,detail:t.detail,tiles:t.tiles,span:t.span})
        if(performance.now()-start>30000)throw Error('Transfer took over 30s')
      }while(w.metrics().transit.active)
      await next()
      const end=w.data().state
      return {back,from:before.actor.p,to:end.actor.p,elapsed:performance.now()-start,
        events:w.events(0).events.filter(e=>e.type==='actor.travelled'&&e.tick>before.tick),
        input:!document.body.hasAttribute('data-flight'),journey:w.metrics().journey,transit:w.metrics().transit,frames}
    },back)
    report.stages.push(stage)
    const intervals=stage.frames.slice(1).map((r,i)=>r.time-stage.frames[i].time).sort((a,b)=>a-b)
    console.log(back?'return':'out',Math.round(stage.elapsed),stage.frames.length,intervals.length?
      [0.5,.95,1].map(x=>Math.round(intervals[Math.floor((intervals.length-1)*x)])):'empty',
      Math.round(stage.journey.lastMs),stage.transit.plate,aerial().length)
    assert.ok(stage.input&&!stage.journey.pending)
    if(!back&&(landingDelay||failLanding))assert.ok(held>0,'no destination page requested')
    if(failLanding){
      assert.equal(stage.events.length,0)
      assert.equal(stage.transit.refused,1)
      assert.equal(stage.transit.completed,0)
      assert.ok(Math.hypot(...stage.to.map((x,i)=>x-stage.from[i]))<.1)
      break
    }
    if(!back&&landingDelay>0)assert.ok(stage.frames.some(f=>f.landing==='loading'))
    assert.equal(stage.events.length,1)
    assert.ok(stage.frames.some(row=>row.phase==='lift')&&stage.frames.some(row=>row.phase==='land'))
    assert.ok(stage.frames.every(row=>!row.waiting||row.alpha===1))
    assert.equal(stage.transit.completed,back?2:1)
    assert.equal(stage.transit.tiles,2)
    assert.equal(stage.transit.failedTiles,0)
    assert.ok(stage.frames.some(k=>k.detail>.95))
    assert.ok(stage.frames.every(k=>k.tiles<=2))
    assert.ok(Math.hypot(...stage.to.map((x,i)=>x-stage.from[i]))>1800)
  }
  if(!failLanding)assert.ok(Math.hypot(...report.stages[1].to.map((x,i)=>x-report.stages[0].from[i]))<.1)
  if(!denied)assert.equal(aerial().length,1)
  assert.equal(sectors().length,2)
  console.log('aerial bytes',aerial().reduce((s,r)=>s+r.bytes,0),'endpoints only',sectors().reduce((s,r)=>s+r.bytes,0))
  assert.equal(report.errors.length,0)
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2))
  await browser?.close();server.closeAllConnections();server.close()
}
