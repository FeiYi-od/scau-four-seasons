// SPDX-License-Identifier: MIT
// Open the public subpath and archives in real browser contexts. WALKS
// are timed on the ordinary animation loop. Capture mode is a separate
// deterministic comparison with no timing claims.
import {mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'
import assert from 'node:assert/strict'
const out=process.env.QA_OUT||'local/site-rehearsal'
mkdirSync(out,{recursive:true})
const origin=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
const routes=process.argv.slice(2)
const summary=[]
const browser=await launch()
try{
 for(const option of (routes.length?routes:['main','xiyuan','touch:arena-north','here_-11299_4009_54_0_690'])){
  const opts=option.split(':'),fragment=opts.pop(),mobile=opts.includes('touch'),archive=opts.includes('archive')
  const deterministic=opts.includes('locked')
  const source=new URL(archive?'archive/d6991615be2b/':origin.pathname.endsWith('/play.html')?'play.html':'./',origin)
  source.search=origin.search
  if(fragment!=='main')source.hash=fragment
  if(deterministic)source.searchParams.set('capture','')
  const tag=option.replaceAll(':','-')
  const ctx=await browser.newContext({locale:'zh-CN',hasTouch:mobile,isMobile:mobile,
    viewport:mobile?{width:390,height:844}:{width:1440,height:840},deviceScaleFactor:mobile?2:1})
  const p=await ctx.newPage(),errors=[],responses=[]
  try{
   p.setDefaultTimeout(30000)
   p.on('response',r=>{
    if(r.status()>=400)errors.push(r.status()+' '+r.url())
    responses.push({name:r.url(),status:r.status(),encoding:r.headers()['content-encoding']})
   })
   p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url()+' '+r.failure()?.errorText)})
   p.on('pageerror',e=>errors.push(e.message))
   p.on('console',m=>{if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*context lost/i.test(m.text()))
     errors.push(m.text().slice(0,240))})
   await p.addInitScript(()=>{
    performance.setResourceTimingBufferSize(10000)
    window.__opening=[]
    new MutationObserver(()=>{
      const entry=document.getElementById('boot')?.querySelector('span')?.textContent
      if(entry&&entry!==window.__opening.at(-1)?.[1])window.__opening.push([Math.round(performance.now()),entry])
      if(window.wushan&&!document.getElementById('boot')&&!window.__readyAt)window.__readyAt=performance.now()
    }).observe(document,{childList:true,subtree:true})
   })
   const t=Date.now()
   await p.goto(source.href,{waitUntil:'domcontentloaded',timeout:99000})
   await p.waitForFunction(()=>!!window.wushan?.equipment&&!document.getElementById('boot'),null,{timeout:135000})
   const elapsed=Date.now()-t
   const early=await p.evaluate(()=>{
    const state=window.wushan.data().state,script=document.querySelector('script[src*="engine."]')?.src
    const bytes=performance.getEntriesByType('resource').reduce((a,b)=>a+b.transferSize,0)
    return {script,at:state.actor.p,hour:state.hour,tick:state.tick,when:window.__readyAt,stages:window.__opening,
      bytes,refs:performance.getEntriesByType('resource').length,metrics:window.wushan.metrics()}
   })
   const version=process.env.SCRIPT
   if(version)assert(early.script?.endsWith('/'+version),early.script)
   assert.match(await p.title(),/^游历(?:华南农业大学|五山)(?:$| · )/)
   if(['main','arena'].includes(fragment))assert(Math.hypot(early.at[0]-97,early.at[2]-467)<1.4)
   if(fragment==='here_-11299_4009_54_0_690')assert(Math.hypot(early.at[0]+1129.9,early.at[2]+400.9)<5.3)
   assert(Math.abs(early.hour-(fragment.startsWith('here_')?11.5:8))<.085,String(early.hour))
   let reference='',walk
   if(deterministic){
    const payload=await p.evaluate(async()=>{
      const w=window.wushan
      w.renderSteps(30);await w.warm()
      for(let i=0;i<4;i++)w.renderSteps(9)
      await w.warm();w.renderSteps(12)
      return document.querySelector('#view').toDataURL('image/png').split(',')[1]
    })
    const img=Buffer.from(payload,'base64')
    reference=createHash('sha256').update(img).digest('hex')
    writeFileSync(out+'/'+tag+'-render.png',img)
   }else if(!mobile&&['main','gate','arena'].includes(fragment)){
    await p.waitForTimeout(1350)
    const initial=await p.evaluate(()=>window.wushan.data().state.actor.p)
    await p.keyboard.down('w')
    walk=await p.evaluate(async()=>{
      const m=()=>window.wushan.metrics(),start=performance.now(),before=m().frame,times=[]
      let last
      do{
        const now=await new Promise(resolve=>requestAnimationFrame(resolve))
        if(last)times.push(now-last)
        last=now
      }while(last-start<3200)
      const rows=times.sort((a,b)=>a-b),at=q=>rows[Math.floor(rows.length*q)]
      return {median:at(.5),p95:at(.95),max:rows.at(-1),frames:m().frame-before,
        dps:1000*(m().frame-before)/(last-start),to:window.wushan.data().state.actor.p}
    })
    await p.keyboard.up('w')
    walk.metres=Math.hypot(walk.to[0]-initial[0],walk.to[2]-initial[2])
    assert(walk.metres>1.55&&walk.frames>3,JSON.stringify(walk))
    await p.keyboard.press('z')
    await p.keyboard.press('z')
   }else await p.waitForTimeout(1300)
   await cleanShot(p,out+'/'+tag+'.png')
   const last=await p.evaluate(()=>window.wushan.metrics())
   if(mobile&&!deterministic){
    await wakeControls(p,true)
    await p.locator('#play [data-action=phone]').tap()
    await p.locator('.launcher-grid [data-action=gear]').waitFor({state:'visible'})
    await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
    await p.locator('.launcher-grid [data-action=gear]').tap()
    await cleanShot(p,out+'/'+tag+'-equipment.png')
   }
   assert.equal(last.resources.failed,0)
   assert.deepEqual(last.campus.errors,[])
   assert.deepEqual(errors,[])
   const report={option,url:p.url(),elapsed,early,walk,last,reference,responses}
   summary.push(report)
   console.log(option,elapsed+'ms',early.at.map(x=>x.toFixed(2)),reference||walk||'ok')
  }catch(error){
   const failure=await p.evaluate(()=>({boot:document.querySelector('#boot')?.textContent,url:location.href,open:window.__opening})).catch(()=>null)
   writeFileSync(out+'/'+tag+'-error.json',JSON.stringify({failure,errors,responses},null,2))
   console.log(failure,errors.slice(0,3))
   await cleanShot(p,out+'/'+tag+'-error.png').catch(()=>{})
   throw error
  }finally{
   await ctx.close()
   writeFileSync(out+'/report.json',JSON.stringify(summary,null,2))
  }
 }
}finally{await browser.close()}
