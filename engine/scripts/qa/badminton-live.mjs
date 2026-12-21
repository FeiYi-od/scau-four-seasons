// SPDX-License-Identifier: MIT
// Live compositor intervals (not deterministic capture or isolated WebGL
// readbacks). Compare on the same device, size, browser and power mode.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
url.hash='sport.bird.4'
url.searchParams.delete('capture')
const out=process.env.QA_OUT||'local/badminton-live'
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[]
const viewport={width:1440,height:900}
const scale=Number(process.env.QA_DPR||2)
try{
  const page=await browser.newPage({viewport,deviceScaleFactor:scale,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await enterWorld(page,false)
  await page.evaluate(()=>{
    const samples=window.courtFrames=[]
    let last=performance.now()
    const sample=t=>{
      if(t>last)samples.push([t,t-last])
      last=t
      if(!samples.done)requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  const now=()=>page.evaluate(()=>performance.now())
  await page.waitForTimeout(1200)
  const intro=await now()
  await page.keyboard.press('KeyE')
  await page.locator('.exchange:visible').first().waitFor()
  await page.waitForTimeout(420)
  const start=await now()
  await page.keyboard.press('Digit1')
  await page.locator('#ws-pitch .ws-line:visible').waitFor()
  await page.waitForTimeout(900)
  const result=await page.evaluate(async()=>{
    const rows=window.courtFrames,w=window.wushan
    const rally=performance.now()
    let next=0
    await new Promise(resolve=>{
      const sample=t=>{
        if(t>next){
          w.command({type:'swing',shot:'clear',aim:0})
          next=t+292
        }
        if(t-rally<12500)requestAnimationFrame(sample)
        else resolve()
      }
      requestAnimationFrame(sample)
    })
    rows.done=true
    const hits=w.events(0).events.filter(e=>e.type==='badminton.hit')
    const metrics=w.metrics()
    return {rows,rally,hits:hits.length,draws:metrics.draws,triangles:metrics.triangles,software:metrics.software}
  })
  const {rows,rally,...summary}=result
  const stats=(a,b=Infinity)=>{
    const times=rows.filter(([t])=>t>=a&&t<b).map(([,ms])=>ms).sort((a,b)=>a-b)
    const q=f=>+times[Math.floor(f*(times.length-1))]?.toFixed(2)
    return {frames:times.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),over25:times.filter(ms=>ms>25).length}
  }
  const report={viewport,scale,...summary,invite:stats(intro,start),start:stats(start,rally),play:stats(rally),errors}
  console.log(JSON.stringify(report))
  writeFileSync(join(out,'timing.json'),JSON.stringify({...report,intro,accept:start,rally,rows})+'\n')
  assert.deepEqual(errors,[])
  assert(summary.hits>=2&&report.play.frames>0,'Expected a rally in real time')
}finally{await browser.close()}
