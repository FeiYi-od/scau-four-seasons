// SPDX-License-Identifier: MIT
// GPU readback timings compare identical moving views, not game frame rates.
// Generate the normal input recording with npm run test:freedom first.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await launch()
const out=process.env.QA_OUT||'local/presentation'
mkdirSync(out,{recursive:true})
const recording=JSON.parse(readFileSync((process.env.PLAY_DIR||'local/freedom')+'/fleet.blue.play.json','utf8'))
const p=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
const errors=[]
p.setDefaultTimeout(120000)
p.on('pageerror',e=>errors.push(e.message))
p.on('console',c=>{if(c.type()==='error')errors.push(c.text().slice(0,300))})
try{
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.searchParams.set('capture','')
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.shading)
  const sizes=[]
  for(const [width,height] of [[1279,719],[3000,1964],[821,1081],[1280,720]]){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
    const size=await p.evaluate(()=>{
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      const {metrics:m}=w.renderSteps(1)
      gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
      return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,enabled:m.contactShading,glError:gl.getError()}
    })
    assert.equal(size.glError,0)
    assert(size.width*size.height<=2950000&&size.width>0&&size.height>0)
    assert(Math.abs(size.width/size.height-width/height)<.004)
    sizes.push(size)
  }
  const data=await p.evaluate(async recording=>{
    const w=window.wushan
    w.review(recording)
    w.renderSteps(378);await w.warm()
    const samples=[]
    for(let j=-5;j<72;j++){
      w.renderSteps(8)
      const pair={}
      for(const enabled of (j%2?[true,false]:[false,true])){
        w.shading(enabled)
        const {total,cpu,metrics:m}=w.profile()
        pair[enabled?'on':'off']={total,cpu,draws:m.draws,triangles:m.triangles,active:m.contactShading}
      }
      if(j>=0)samples.push(pair)
    }
    const gl=document.querySelector('canvas').getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info')
    return {gpu:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),glError:gl.getError(),samples}
  },recording)
  for(const mode of ['on','off']){
    const image=await p.evaluate(enable=>{
      window.wushan.shading(enable)
      return window.wushan.renderSteps(0,true).image
    },mode==='on')
    writeFileSync(out+'/'+mode+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    const times=data.samples.map(row=>row[mode].total).sort((a,b)=>a-b)
    console.log(mode,'p50 / p95',...[.5,.95].map(q=>+times[Math.floor(times.length*q)].toFixed(1)),'ms')
  }
  writeFileSync(out+'/results.json',JSON.stringify({...data,sizes,errors},null,2))
  assert.equal(data.glError,0)
  assert.deepEqual(errors,[])
  for(const {on,off} of data.samples){
    assert(!off.active)
    // Both levels resolve the same linear target. Active shading adds
    // the contact, highlight and blur passes ahead of the shared display.
    if(on.active){assert.equal(on.draws,off.draws+3);assert.equal(on.triangles,off.triangles+3)}
  }
  console.log(data.gpu,sizes)
}finally{await browser.close()}
