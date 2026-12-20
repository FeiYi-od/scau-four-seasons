// SPDX-License-Identifier: MIT
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await launch()
const mobile=process.env.MOBILE==='1',label=mobile?'mobile':'desktop'
const out=process.env.QA_OUT||'local/render'
mkdirSync(out,{recursive:true})
const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:760},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
const errors=[],samples=[]
p.setDefaultTimeout(120000)
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
let bytes=0
p.on('response',r=>{bytes+=+(r.headers()['content-length']||0)})
const start=Date.now()
try{
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.searchParams.set('capture','')
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.profile)
  const init=Date.now()-start,initialBytes=bytes
  const gpu=await p.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info')
    return {userAgent:navigator.userAgent,device:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
  })
  console.log(label,init,initialBytes,gpu)
  const probes=process.argv.length>2?process.argv.slice(2):['plaza','north','lobby','court','campus.js.sixth','campus.hs.lobby','campus.xy.lake','campus.east-bank','campus.south-link']
  for(const name of probes){
    const began=Date.now()
    const sample=await p.evaluate(async([name,count])=>{
      const w=window.wushan,id=name.includes('.')?name:'arena.point.'+name
      if(name!=='plaza')w.command({type:'travel',id})
      w.renderSteps(22)
      await w.warm();w.renderSteps(5)
      const cold=w.profile(),runs=[]
      for(let j=0;j<count;j++)runs.push(w.profile().total)
      const actor=w.data().state.actor
      return {id,actor,...cold,runs,fail:w.events(0).events.filter(e=>e.type==='command.rejected')}
    },[name,+(process.env.SAMPLES||2)])
    const run={...sample,bytes,took:Date.now()-began}
    const m=sample.metrics
    samples.push(run)
    console.log(name,m.triangles,m.draws,m.scale,sample.runs.map(x=>+x.toFixed(1)),run.took)
    assert(!run.fail.length&&m.campus?.errors.length===0)
    if(process.env.SHOTS)await p.screenshot({path:out+'/'+label+'-'+name+'.jpg',quality:93})
    writeFileSync(out+'/'+label+'.json',JSON.stringify({gpu,init,initialBytes,samples,errors},null,2))
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
