// SPDX-License-Identifier: MIT
// Browser acceptance for the optional HTTP representation. Uses the actual
// browser loader and worker. The corrupted response is confined to this context.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch} from '../chrome.mjs'

const address=new URL(process.env.WUSHAN_URL)
const control=process.env.CONTROL_URL&&new URL(process.env.CONTROL_URL)
const mbps=Number(process.env.MBPS??0),count=Number(process.env.RUNS??1)
const failures=process.env.FAULTS!=='0'
const out=process.env.QA_OUT??'local/contact-delivery'
assert([address,control].filter(Boolean).every(url=>['https:','http:'].includes(url.protocol)&&!url.searchParams.has('capture')))
assert(Number.isSafeInteger(count)&&count>=1&&count<=30)
assert(!mbps||Number.isFinite(mbps)&&mbps>=5&&mbps<=5000)
mkdirSync(out,{recursive:true})
const browser=await launch(),results=[]
async function trial(name){
  const ref=name==='control',url=ref?control:address
  const context=await browser.newContext({locale:'zh-CN',viewport:{width:1440,height:900},serviceWorkers:'block'})
  const page=await context.newPage(),cdp=await context.newCDPSession(page)
  const urls=[],errors=[],workers=[]
  let damaged=false
  try{
    if(mbps&&!['truncate','tamper','unsupported','worker-error'].includes(name)){
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:45,
        downloadThroughput:mbps*1e6/8,uploadThroughput:mbps*1e6/8})
    }
    page.on('pageerror',e=>errors.push(e.message))
    page.on('worker',w=>workers.push(w.url().split(':')[0]))
    page.on('request',r=>urls.push(new URL(r.url()).pathname))
    if(name==='worker-error'||name==='unsupported')await page.addInitScript(fault=>{
      const native=window.Worker
      window.Worker=fault==='unsupported'?undefined:class extends native{
        constructor(src,opt){
          if(opt?.name==='wushan-contact')throw Error('Worker policy blocked')
          super(src,opt)
        }
      }
    },name)
    if(name==='truncate'||name==='tamper')await context.route('**/campus/wct.*.gz',async route=>{
      if(damaged)return route.continue()
      damaged=true
      const data=await (await route.fetch()).body()
      data[7]^=1
      return route.fulfill({contentType:'application/gzip',body:name==='truncate'?data.subarray(1):data})
    })
    await page.goto(url.href,{timeout:120000,waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>!!window.wushan?.actor,null,{timeout:150000})
    const scene=await page.evaluate(()=>performance.now())
    await page.waitForFunction(()=>!document.querySelector('#boot'),null,{timeout:45000})
    const info=await page.evaluate(()=>{
      const open=performance.now()
      const w=window.wushan,manifest=JSON.parse(document.querySelector('#wushan-build').textContent)
      const requests=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
      const transferred=requests.filter(r=>new URL(r.name).origin===location.origin).reduce((n,r)=>n+r.transferSize,0)
      return {open,transferred,transfer:manifest.transfer??{},resources:w.metrics().resources,
        version:w.data().version,p:w.data().state.actor.p}
    })
    const keys=Object.keys(info.transfer),originals=urls.filter(path=>keys.some(k=>path.endsWith('/'+k)))
    const alternate=urls.filter(path=>path.includes('/campus/wct.'))
    const {resources:r}=info,restored=['tamper','truncate'].includes(name)
    const expected=ref||name==='worker-error'||name==='unsupported'?0:keys.length-Number(restored)
    assert.equal(damaged,restored)
    assert(ref?keys.length===0:keys.length>0)
    assert.equal(r.alternate??0,expected)
    assert.equal(r.alternateFallbacks??0,Number(restored))
    assert.equal(alternate.length,expected+Number(restored))
    assert.equal(originals.length,keys.length-expected)
    assert.equal(r.failed,0)
    assert.equal(r.compressedInUse,0)
    if(expected>0)assert(r.avoidedBytes>0&&workers.length>=expected)
    assert.deepEqual(errors,[])
    if(results.length){
      assert.equal(info.version,results[0].version)
      assert(Math.hypot(...info.p.map((v,i)=>v-results[0].p[i]))<.1)
    }
    results.push({name,scene,...info,originals,alternate,workers})
    console.log(name,Math.round(scene),Math.round(info.open),(info.transferred/1048576).toFixed(2),
      r.alternate,r.alternateFallbacks,r.avoidedBytes,alternate.length)
  }finally{
    await context.close()
    writeFileSync(join(out,'transfer.json'),JSON.stringify({mbps,count,results},null,2))
  }
}
try{
  for(let i=0;i<count;i++){
    const series=control?['control','compact']:['compact']
    for(const test of i%2?series.reverse():series)await trial(test)
  }
  if(failures)for(const test of ['tamper','truncate','worker-error','unsupported'])await trial(test)
}finally{await browser.close()}
