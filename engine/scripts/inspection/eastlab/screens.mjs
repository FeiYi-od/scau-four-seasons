// SPDX-License-Identifier: MIT
import {launch,cleanShot} from '../../chrome.mjs'
import {resolve} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const study=resolve(process.argv[2]),map=process.argv[3]??'eastlab'
const out=study+'/checks/'+map
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const label=mobile?'mobile':'desktop'
    const context=await browser.newContext({offline:true,viewport:mobile?{width:844,height:390}:{width:1320,height:792},
      isMobile:mobile,hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block'})
    const page=await context.newPage(),errors=[],samples=[]
    page.setDefaultTimeout(75000)
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,250))})
    const url=pathToFileURL(study+'/dist/worlds/'+map+'/五山引擎.html')
    url.searchParams.set('capture','')
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.profile)
    const lab=mobile?['east.south','east.room']:['east.south','east.landing','east.corridor','east.door','east.room','east.roof']
    const shop=[map==='campus'?'campus.ts13':'ts13.approach','ts13.entry','ts13.aisle']
    const anchors=map==='campus'?[...lab,...shop]:map==='ts13'?shop:lab
    for(const id of anchors){
      const sample=await page.evaluate(async id=>{
        const w=window.wushan
        w.command({type:'travel',id})
        w.renderSteps(50)
        await w.warm()
        w.renderSteps(6)
        await w.warm()
        w.renderSteps(2)
        const {draws,triangles}=w.metrics()
        const {p,grounded}=w.data().state.actor
        const {version,hits}=w.pick(.5,.5)
        return {id,version,draws,triangles,p,grounded,hit:hits[0],errors:w.events(0).events.filter(e=>e.type==='command.rejected')}
      },id)
      console.log(label,id,sample.draws,sample.triangles,sample.p,sample.errors)
      samples.push(sample)
      await cleanShot(page,out+'/'+label+'-'+id+'.png')
      const image=await page.screenshot()
      const variation=await page.evaluate(async bytes=>{
        const img=await createImageBitmap(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type:'image/png'}))
        const canvas=document.createElement('canvas')
        canvas.width=80;canvas.height=48
        const ctx=canvas.getContext('2d')
        ctx.drawImage(img,img.width*.15,img.height*.12,img.width*.7,img.height*.66,0,0,80,48)
        const pixels=ctx.getImageData(0,0,80,48).data.filter((_,i)=>i%4===1)
        const mean=pixels.reduce((s,v)=>s+v,0)/pixels.length
        return Math.sqrt(pixels.reduce((s,v)=>s+(v-mean)**2,0)/pixels.length)
      },image.toString('base64'))
      sample.contrast=variation
      assert(variation>6,'Occluded frame at '+id+' · '+variation)
      writeFileSync(out+'/'+label+'.json',JSON.stringify({samples,errors},null,2))
      assert.ok(sample.grounded&&sample.draws&&sample.triangles&&!sample.errors.length)
    }
    assert.deepEqual(errors,[])
    await context.close()
  }
}finally{await browser.close()}
