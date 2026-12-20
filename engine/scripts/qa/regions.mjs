// SPDX-License-Identifier: MIT
// No debug moves, edits, geometry repairs or screenshots. Compare the
// same published entry IDs, viewport and cold browser context on both builds.
import {mkdirSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {launch} from '../chrome.mjs'
const dir=process.env.QA_OUT||'local/regions'
mkdirSync(dir,{recursive:true})
const browser=await launch(),mobile=!!process.env.MOBILE
const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1080,height:620},isMobile:mobile,hasTouch:mobile})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const errors=[],entries=process.argv.slice(2)
const n=+(process.env.REPEAT??1)
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(90000)
const cdp=await page.context().newCDPSession(page)
const cpu=!!process.env.PROFILE
const samples=[],report={mobile,url:url.href,errors,samples}
try{
  if(cpu){await cdp.send('Profiler.enable');await cdp.send('Profiler.start')}
  await page.addInitScript(()=>{
    performance.setResourceTimingBufferSize(12000)
    globalThis.stalls=[]
    if(PerformanceObserver.supportedEntryTypes.includes('longtask'))
      new PerformanceObserver(list=>{for(const e of list.getEntries())stalls.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true})
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  report.init=await page.evaluate(()=>{
    document.activeElement?.blur()
    const gl=document.querySelector('canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
    return {ms:performance.now(),gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),metrics:wushan.metrics(),
      version:wushan.data().version,devicePixelRatio,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
  })
  if(!entries.length)entries.push('-')
  for(let run=0;run<n;run++)for(const entry of entries){
    const sample=await page.evaluate(async entry=>{
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      const round=x=>Math.round(x*100)/100
      const stats=a=>{a.sort((u,v)=>u-v);return {n:a.length,p50:round(a[a.length>>1]||0),p95:round(a[Math.floor(a.length*.95)]||0),max:round(a.at(-1)||0)}}
      const previous=w.metrics()
      const before=performance.now(),begin=w.data().state.tick
      const targets=entry.split(',')
      for(const id of targets){
        if(id!=='-')w.command({type:'travel',id})
        w.renderSteps(12)
      }
      const issued=performance.now()
      let last=issued
      const gaps=[]
      const handle=setInterval(()=>{const now=performance.now();gaps.push(now-last);last=now},4)
      await w.warm()
      const loaded=performance.now()
      clearInterval(handle);gaps.push(loaded-last)
      const cold=w.renderSteps(0),submit=performance.now()
      const stamp=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
      // Poll without blocking other tasks. This measures completion of
      // the command queue including earlier work, not a GPU timer query.
      while(gl.clientWaitSync(stamp,0,0)===gl.TIMEOUT_EXPIRED){
        if(performance.now()-submit>12000)throw Error('Graphics queue did not drain')
        await new Promise(done=>setTimeout(done,2))
      }
      gl.deleteSync(stamp)
      const finished=performance.now(),frames=[]
      for(let j=0;j<14;j++){
        await new Promise(done=>requestAnimationFrame(done))
        const t=performance.now()
        w.renderSteps(0)
        frames.push(performance.now()-t)
      }
      await w.warm()
      const m=w.metrics(),v=m.campus
      const current=w.data().state.tick
      const resources=performance.getEntriesByType('resource').filter(e=>e.startTime>=before)
      const events=w.events(0).events.filter(e=>e.type==='command.rejected'&&e.tick>begin)
      return {entry,begin,tick:current,travelMs:round(issued-before),loadMs:round(loaded-issued),submitMs:round(submit-loaded),
        gpuQueueMs:round(finished-submit),gapsMs:stats(gaps),cpuMs:stats(frames),
        stalls:stalls.filter(([t])=>t>=issued&&t<=loaded).map(([,d])=>d),events,gl:gl.getError(),
        bytes:resources.reduce((a,b)=>a+b.transferSize,0),newPages:v?.requests-(previous.campus?.requests||0)||0,
        batch:cold.metrics.campus,resources:m.resources,stream:v,triangles:m.triangles,draws:m.draws,textures:m.textures,geometries:m.geometries}
    },entry)
    sample.heap=await cdp.send('Runtime.getHeapUsage')
    samples.push(sample)
    console.log(entry,'load',sample.loadMs,'gap',sample.gapsMs.max,'cpu',sample.cpuMs.p95,'submit',sample.submitMs,
      'stalls',sample.stalls.length,'gpuQ',sample.gpuQueueMs,'pages',sample.newPages,'triangles',sample.triangles)
    writeFileSync(dir+'/regions.json',JSON.stringify(report,null,2))
    assert.deepEqual(errors,[])
    assert.deepEqual(sample.events,[])
    assert.equal(sample.gl,0)
    if(sample.stream){
      assert.deepEqual(sample.stream.errors,[])
      assert(sample.stream.peak<=sample.stream.capacity)
      assert.equal(sample.stream.waiting,0)
    }
  }
  if(cpu){
    const {profile}=await cdp.send('Profiler.stop')
    writeFileSync(dir+'/cpu.cpuprofile',JSON.stringify(profile))
    const top=profile.nodes.map(n=>({name:n.callFrame.functionName,line:n.callFrame.lineNumber,n:n.hitCount})).sort((a,b)=>b.n-a.n).slice(0,45)
    writeFileSync(dir+'/profile.json',JSON.stringify(top,null,2))
  }
}finally{await browser.close()}
