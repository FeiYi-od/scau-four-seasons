// SPDX-License-Identifier: MIT
// No capture flag or forced clock. Measure the same walk on a fresh browser
// context and following a reload. Report observed frame intervals separately
// from transfer sizes and CPU simulation. A touch viewport is not a handset.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,wakeControls} from '../chrome.mjs'

const address=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
const out=process.env.QA_OUT??'local/field-start'
const mobile=process.env.MOBILE==='1'
assert(!address.searchParams.has('capture')&&['http:','https:'].includes(address.protocol))
mkdirSync(out,{recursive:true})
const browser=await launch()
const samples=[],issues=[]
const context=await browser.newContext({locale:'zh-CN',viewport:mobile?{width:412,height:880}:{width:1440,height:900},
  deviceScaleFactor:mobile?2:1,hasTouch:mobile,isMobile:mobile})
const page=await context.newPage(),cdp=await context.newCDPSession(page)
page.on('console',e=>{if(e.type()==='error'||/INVALID_(OPERATION|VALUE)|shader error/i.test(e.text()))issues.push(e.text().slice(0,300))})
page.on('pageerror',e=>issues.push(e.message))
page.on('response',r=>{if(r.status()>=400)issues.push([r.status(),r.url()])})
await page.addInitScript(()=>{performance.setResourceTimingBufferSize(8192)})
const sample=async()=>page.evaluate(()=>{
  const w=window.wushan,m=w.metrics(),ready=!document.querySelector('#boot')
  const rows=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
    .filter(r=>r.responseEnd>0&&new URL(r.name).origin===location.origin)
  const sum=k=>rows.reduce((total,r)=>total+r[k],0)
  const keys=['scale','draws','triangles','timing','software','textures','geometries','resources','frame','journey']
  const data=w.data()
  return {ms:performance.now(),ready,version:data.version,position:data.state.actor.p,
    large:rows.filter(r=>r.encodedBodySize>=256*1024).map(r=>[new URL(r.name).pathname,r.encodedBodySize,r.transferSize])
      .sort((a,b)=>b[1]-a[1]),
    transfers:{finished:rows.length,wire:sum('transferSize'),encoded:sum('encodedBodySize'),
      encodedNonCached:rows.filter(r=>r.transferSize).reduce((n,r)=>n+r.encodedBodySize,0),
      servedFromCache:rows.filter(r=>r.transferSize===0&&r.decodedBodySize>0).length},
    metrics:Object.fromEntries(keys.map(k=>[k,m[k]]))}
})
try{
 for(const pass of ['cold','repeat']){
  await page.goto(address.href,{waitUntil:'domcontentloaded',timeout:90000})
  await page.waitForFunction(()=>!!window.wushan?.actor,null,{timeout:120000})
  const scene=await sample()
  await page.waitForFunction(()=>!document.querySelector('#boot'))
  const open=await sample()
  assert(open.ready)
  if(mobile)await wakeControls(page,true)
  let input
  if(mobile){
    const box=await page.locator('#stick').boundingBox()
    assert(box)
    const x=box.x+box.width/2,y=box.y+box.height/2
    const send=(type,d=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y:y-d}]})
    input={start:async()=>{await send('touchStart');await send('touchMove',box.width*.32)},stop:()=>send('touchEnd')}
  }else input={start:()=>page.keyboard.down('w'),stop:()=>page.keyboard.up('w')}
  await input.start()
  // Sample the browser callback cadence without querying engine state in
  // the loop. Distinguish skipped renders via the submission count below.
  const frames=await page.evaluate(()=>new Promise(resolve=>{
    const t=performance.now(),intervals=[]
    let before
    const poll=now=>{
      if(before!==undefined)intervals.push(now-before)
      before=now
      if(intervals.length<160&&now-t<6000)return requestAnimationFrame(poll)
      const sorted=[...intervals].sort((a,b)=>a-b)
      resolve({n:intervals.length,median:sorted[sorted.length>>1],p95:sorted[Math.floor(sorted.length*.95)],
        over50:intervals.filter(i=>i>50).length,ms:now-t,intervals})
    }
    requestAnimationFrame(poll)
  }))
  await input.stop()
  const walking=await sample()
  const metres=Math.hypot(walking.position[0]-open.position[0],walking.position[2]-open.position[2])
  const summary={pass,openMs:Math.round(open.ms),firstSceneMs:Math.round(scene.ms),metres,
    transferMiB:open.transfers.wire/1048576,rafMedianMs:frames.median,rafP95Ms:frames.p95,
    submitted:walking.metrics.frame-open.metrics.frame,elapsedMs:frames.ms,
    gameP95Ms:walking.metrics.timing.intervalMs.p95,over50:frames.over50,n:frames.n,software:walking.metrics.software}
  console.log(JSON.stringify(summary))
  samples.push({summary,scene,open,walking,frames})
  assert(metres>1&&frames.n>=8&&summary.submitted>=4,'missing movement or render progress')
  assert.equal(walking.version,scene.version)
 }
 assert.equal(samples[0].open.version,samples[1].open.version)
 assert.deepEqual(issues,[])
}finally{
 writeFileSync(join(out,'startup.json'),JSON.stringify({url:address.href,mobile,samples,issues},null,2))
 await browser.close()
}
