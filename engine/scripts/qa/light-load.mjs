// SPDX-License-Identifier: MIT
// Measure the transition frame itself, separating GL program linkage,
// shadow attachments and readback from the following steady frames.
// Each trial opens a fresh Chromium process. Set WUSHAN_URL to a campus
// build. Options include RUNS=3 MOBILE=1 SITE=arena.point.court BIKE=fleet.yellow.
// BASELINE=1 records the original link storm without suppressing GL errors.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/light-load',baseline=process.env.BASELINE==='1'
const mobile=process.env.MOBILE==='1',runs=Number(process.env.RUNS||3)
const density=Number(process.env.DPR||(mobile?2:1))
const map=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
const id=process.env.BIKE||'fleet.blue',site=process.env.SITE||'arena.point.north'
assert(Number.isSafeInteger(runs)&&runs>0)
assert(Number.isFinite(density)&&density>0)
map.searchParams.set('capture','')
const trials=[]
mkdirSync(out,{recursive:true})
for(let trial=0;trial<runs;trial++){
  const browser=await launch(),errors=[]
  try{
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1344,height:790},
      isMobile:mobile,hasTouch:mobile,deviceScaleFactor:density})
    page.setDefaultTimeout(90000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{
      if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,1200))
    })
    await page.addInitScript(()=>{
      const api=WebGL2RenderingContext.prototype
      const reset=()=>({links:0,linkMs:0,compileMs:0,waitMs:0,targets:0,images:0,draws:0,types:{},waits:{}})
      let row=reset()
      window.glSummary=()=>{const last=row;row=reset();return last}
      for(const [method,field] of Object.entries({
        drawElements:'draws',drawArrays:'draws',drawElementsInstanced:'draws',drawArraysInstanced:'draws',
        createFramebuffer:'targets',texStorage2D:'images',texImage2D:'images'})){
        const call=api[method]
        api[method]=function(...args){row[field]++;return call.apply(this,args)}
      }
      for(const [method,field] of Object.entries({compileShader:'compileMs',linkProgram:'linkMs',
        getProgramParameter:'waitMs',getProgramInfoLog:'waitMs',getShaderInfoLog:'waitMs',
        getShaderParameter:'waitMs',getActiveUniform:'waitMs',getUniformLocation:'waitMs',
        useProgram:'waitMs',getActiveAttrib:'waitMs',getAttribLocation:'waitMs',getError:'waitMs'})){
        const call=api[method]
        api[method]=function(...args){
          const start=performance.now(),r=call.apply(this,args)
          const ms=performance.now()-start
          row[field]+=ms
          if(ms>.7)row.waits[method]=(row.waits[method]||0)+ms
          if(field==='linkMs')row.links++
          return r
        }
      }
      const create=api.createShader,source=api.shaderSource,vertices=new WeakSet()
      api.createShader=function(type){
        const shader=create.call(this,type)
        if(type===this.VERTEX_SHADER&&shader)vertices.add(shader)
        return shader
      }
      api.shaderSource=function(shader,code){
        const name=code.match(/#define SHADER_TYPE (\w+)/)?.[1]||'other'
        if(vertices.has(shader))row.types[name]=(row.types[name]||0)+1
        return source.call(this,shader,code)
      }
    })
    await page.goto(map.href)
    await page.waitForFunction(()=>!!window.wushan?.profile)
    await page.mouse.move(-8,-8)
    const metrics=await page.evaluate(async({id,site})=>{
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      document.activeElement?.blur()
      const rows=[],pixel=new Uint8Array(4)
      const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
      const capture=(key,cmd,frames=1)=>{
        if(cmd)w.command(cmd)
        const start=performance.now()
        let metrics
        for(let i=0;i<frames;i++)metrics=w.renderSteps(1).metrics
        const cpu=performance.now()-start
        sync()
        const total=performance.now()-start
        rows.push({key,frames,cpu,total,beam:metrics.beam?.id||null,...window.glSummary()})
      }
      const send=(cmd,n=1)=>{w.command(cmd);w.renderSteps(n)}
      async function settle(){
        for(let i=0;i<2;i++){await w.warm();w.renderSteps(0)}
        sync();window.glSummary()
      }
      const hour=value=>({type:'time',hour:value})
      sync()
      const start={ready:performance.now(),...window.glSummary()}
      send({type:'cycle',pace:'paused'})
      send({type:'weather',mode:'clear',seconds:.1},20)
      send(hour(12));send({type:'travel',id:site},60)
      await settle()
      capture('street-on',hour(21))
      send({type:'summon',id},12)
      send({type:'ride',id})
      const transfer=w.data().state.actor.transition
      w.renderSteps(transfer.duration-transfer.index-1)
      await settle()
      capture('first-mount')
      for(let i=0;i<10;i++)w.renderSteps(8)
      await settle()
      const pose=w.renderSteps(0).camera
      sync();window.glSummary()
      // Holding camera, position and material visibility constant isolates
      // changes in the active light layout from changing the view.
      for(const [key,h] of [['repeat-off',12],['repeat-on',21],['off',12],['on',21]]){
        capture(key,hour(h))
        for(let i=0;i<16;i++)capture(key+'-hold',null)
        // Amortise readback over complete bursts as a second measurement.
        // Each burst includes 10 Hz shadow refreshes while the lamp is on.
        for(let i=0;i<3;i++)capture(key+'-batch',null,16)
      }
      send({type:'dismount'})
      const leave=w.data().state.actor.transition
      w.renderSteps(leave.duration-leave.index-1)
      await settle();capture('park')
      send({type:'ride',id})
      const back=w.data().state.actor.transition
      w.renderSteps(back.duration-back.index-1)
      await settle();capture('remount')
      const info=gl.getExtension('WEBGL_debug_renderer_info')
      return {start,rows,pose,software:w.metrics().software,
        buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
        renderer:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
        rejected:w.events(0).events.filter(e=>e.type==='command.rejected')}
    },{id,site})
    const rows=metrics.rows.filter(r=>!/-hold$|-batch$/.test(r.key))
    console.log(trial,'start',Math.round(metrics.start.ready),metrics.start.links,
      rows.map(r=>r.key+'='+r.total.toFixed(1)+'ms/'+r.links).join(' '))
    trials.push({...metrics,errors})
    const times=key=>trials.flatMap(t=>key==='start'?[t.start.ready]:
      t.rows.filter(r=>r.key===key).map(r=>r.total/r.frames)).sort((a,b)=>a-b)
    const summaryMs=Object.fromEntries(['start','street-on','first-mount','off-hold','on-hold','off-batch','on-batch','remount'].map(k=>{
      const values=times(k)
      return [k,{samples:values.length,median:(values[(values.length-1)>>1]+values[values.length>>1])/2,
        p95:values[Math.ceil(values.length*.95)-1]}]
    }))
    writeFileSync(join(out,'report.json'),JSON.stringify({mobile,density,id,site,baseline,summaryMs,trials},null,2)+'\n')
    assert.deepEqual(errors,[])
    assert.deepEqual(metrics.rejected,[])
    for(const row of rows)assert.equal(row.beam,['first-mount','repeat-on','on','remount'].includes(row.key)?id:null,row.key)
    if(!baseline)for(const row of metrics.rows){
      // A single independent street glare program is allowed at first dusk.
      assert(row.links<=(row.key==='street-on'?1:0),'unexpected shader links at '+row.key+': '+row.links)
      assert.equal(row.targets,row.key==='first-mount'&&!metrics.software?1:0,'unexpected framebuffer at '+row.key)
    }
  }finally{await browser.close()}
}
