// SPDX-License-Identifier: MIT
import {launch,cleanShot} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4815/')
const b=await launch(),out=process.env.QA_OUT||'local/arrival',reports=[]
mkdirSync(out,{recursive:true})
try{
for(const [name,width,height] of [['desktop',1440,810],['touch',390,844],['landscape',844,390],['missing',1024,640],['client',820,434]]){
  const minimal=['landscape','client'].includes(name)
  const p=await b.newPage({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,reducedMotion:minimal?'reduce':'no-preference',isMobile:width<900,hasTouch:width<900})
  p.setDefaultTimeout(90000)
  const errors=[],urls=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>urls.push(r.url()))
  let go
  const barrier=new Promise(ok=>{go=ok})
  // Use genuine network files, holding one required resource so we can
  // observe a completed image sequence even when the whole game fits in RAM.
  await p.route('**/*',async r=>{
    const path=new URL(r.request().url()).pathname
    if(name==='client'&&/engine\..*js$/.test(path))return r.abort()
    if(name==='missing'&&path.includes('/arrival/player.'))return r.abort()
    if(path.includes('/maps/')&&/\.json(?:\.gz)?$/.test(path))await barrier
    return r.continue()
  })
  await p.addInitScript(()=>{
    window.trace=[]
    const record=()=>{
      const el=document.getElementById('boot'),progress=el?.querySelector('progress')
      if(!progress)return
      const t=window.trace,last=t.at(-1),n=progress.value
      if(last?.n!==n)t.push({n,ms:Math.round(performance.now()),label:el.querySelector('span').textContent})
    }
    new MutationObserver(record).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['value']})
  })
  const photo=tag=>cleanShot(p,out+'/'+name+'-'+tag+'.png')
  try{
    await p.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000})
    if(name==='client'){
      await p.locator('#boot.failed button').waitFor()
      await photo('recovery')
      assert.match(await p.locator('#boot span').innerText(),/脚本加载失败/)
      reports.push({name,recovery:true})
      continue
    }
    await p.waitForFunction(()=>document.querySelector('.ws-alley .ws-hero img')?.naturalWidth>100&&document.querySelector('.ws-title img')?.naturalWidth>0&&document.querySelector('progress')?.value>=8)
    await p.waitForTimeout(950)
    await photo('gate')
    if(!minimal&&name!=='missing'){
      await p.waitForFunction(()=>document.querySelector('#boot.pair')&&Number(getComputedStyle(document.querySelector('.ws-hall')).opacity)>.95)
      await photo('court')
    }
    if(name==='missing')await p.waitForTimeout(1200)
    const active=await p.evaluate(()=>[...document.querySelectorAll('#boot .ws-hero')].map(el=>{
      const box=el.getBoundingClientRect()
      return [box.x,box.y,box.width,box.height]
    }))
    go()
    await p.waitForFunction(()=>window.wushan?.metrics().frame>=2&&!document.querySelector('#boot'))
    await photo('play')
    const trace=await p.evaluate(()=>window.trace)
    assert(trace.some(x=>x.n>0&&x.n<100))
    assert(trace.every((x,i)=>!i||x.n>=trace[i-1].n))
    if(!minimal)assert.equal(trace.at(-1).n,100)
    if(minimal)assert(!urls.some(path=>path.includes('/arrival/court.')))
    assert.deepEqual(errors,[])
    reports.push({name,active,trace,requests:urls.filter(x=>x.includes('/arrival/')).length})
    console.log(name,trace.map(x=>x.n).join(' '),errors)
  }finally{go();await p.close();writeFileSync(out+'/arrival.json',JSON.stringify(reports,null,2))}
}
}finally{await b.close()}
