// SPDX-License-Identifier: MIT
// Compare two production builds on the same machine. Run alone, with both
// sites served locally. Report browser timings separately from bundle sizes.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {launch,enterWorld,wakeControls,rejectedDraw} from '../chrome.mjs'
const before=process.env.OLD_BASE,after=process.env.BASE,out=process.env.QA_OUT
assert(before&&after&&out)
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[],runs=[]
function size(folder){
  if(!folder)return
  const name=readdirSync(folder).find(s=>/^engine\.[0-9a-f]+\.js$/.test(s))
  const js=readFileSync(join(folder,name)),html=readFileSync(join(folder,'play.html'))
  return {engine:name,js:js.length,jsGzip:gzipSync(js,{level:9}).length,
    html:html.length,htmlGzip:gzipSync(html,{level:9}).length}
}
async function sample(group,url){
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:720},deviceScaleFactor:1})
  page.setDefaultTimeout(90000)
  const requests=[]
  page.on('request',r=>{if(/\/campus\/mod-/.test(r.url()))requests.push(r.url().split('/').pop())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{const e=rejectedDraw(m.text());if(e)errors.push(e)})
  await page.addInitScript(()=>performance.setResourceTimingBufferSize(8192))
  try{
    await page.goto(url+'#clean.start',{waitUntil:'domcontentloaded'})
    await enterWorld(page,false)
    await page.waitForFunction(()=>wushan.metrics().frame>5)
    const open=await page.evaluate(()=>{
      const res=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
        .filter(r=>r.responseEnd>0&&new URL(r.name).origin===location.origin)
      return {ms:Math.round(performance.now()),resources:res.length,encoded:res.reduce((n,r)=>n+r.encodedBodySize,0),
        installedBytes:wushan.mods?.status().storageBytes??0,map:wushan.data().version}
    })
    assert.deepEqual(requests,[]);assert.equal(open.installedBytes,0)
    if(group==='enabled'){
      await page.evaluate(async()=>{
        const m=wushan.mods
        for(const a of m.status().apps)await m.install(a.id)
        if(m.status().apps.some(a=>!a.active))throw Error('activation failed')
      })
      assert.equal(new Set(requests).size,requests.length)
    }
    // Keep shader warmup and the first streaming burst out of the walk.
    await page.waitForTimeout(3400)
    // A parked cleaning tricycle blocks forward travel at clean.start.
    // Walk to the right along the open pavement in both builds.
    await wakeControls(page,false)
    await page.keyboard.down('d')
    const walk=await page.evaluate(async()=>{
      const w=wushan,a=w.data().state.actor.p.slice(),f=w.metrics().frame,start=performance.now()
      await new Promise(resolve=>setTimeout(resolve,5250))
      const m=w.metrics(),ms=performance.now()-start,b=w.data().state.actor.p
      return {ms,submitted:m.frame-f,fps:(m.frame-f)*1000/ms,metres:Math.hypot(b[0]-a[0],b[2]-a[2]),
        software:m.software,render:m.timing.intervalMs,physics:m.timing.stepMs,draws:m.draws,triangles:m.triangles,
        bytes:w.mods?.status().storageBytes??0}
    })
    await page.keyboard.up('d')
    assert.ok(walk.metres>0.5&&walk.submitted>10,JSON.stringify({group,walk}))
    if(group!=='enabled')assert.deepEqual(requests,[])
    console.log(group,open.ms,walk.fps,walk.render?.p95,walk.metres)
    runs.push({group,open,walk,requests})
  }finally{await page.close()}
}
try{
  for(const group of ['before','after','after','before','enabled'])await sample(group,group==='before'?before:after)
  assert.equal(new Set(runs.map(r=>r.open.map)).size,1)
  assert.deepEqual(errors,[])
  const report={chrome:browser.version(),before:size(process.env.OLD_SITE),after:size(process.env.SITE),runs,errors}
  writeFileSync(join(out,'comparison.json'),JSON.stringify(report,null,2))
}finally{await browser.close()}
