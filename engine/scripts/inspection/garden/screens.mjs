// SPDX-License-Identifier: MIT
import {launch,cleanShot} from '../../chrome.mjs'
import {resolve} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const study=resolve(process.argv[2]),out=study+'/checks/garden'
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  for(const mobile of process.argv.includes('--draft')?[false]:[false,true]){
    const label=mobile?'mobile':'desktop'
    const context=await browser.newContext({offline:true,viewport:mobile?{width:844,height:390}:{width:1320,height:792},
      isMobile:mobile,hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block'})
    const page=await context.newPage(),errors=[],samples=[]
    page.setDefaultTimeout(85000)
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,250))})
    const url=pathToFileURL(study+'/dist/worlds/campus/五山引擎.html')
    url.searchParams.set('capture','')
    const ids=mobile?['garden.gate','garden.stairs','garden.guide']:['garden.stairs','garden.gate','garden.guide','garden.hall']
    url.hash=ids[0]
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.profile)
    for(const id of ids){
      const sample=await page.evaluate(async ({id,initial})=>{
        const w=window.wushan
        if(!initial)w.command({type:'travel',id})
        w.renderSteps(50)
        await w.warm()
        w.renderSteps(6)
        await w.warm()
        w.renderSteps(2)
        const {draws,triangles}=w.metrics()
        const {p,grounded}=w.data().state.actor
        const {version,hits}=w.pick(.5,.5)
        return {id,version,draws,triangles,p,grounded,hit:hits[0],errors:w.events(0).events.filter(e=>e.type==='command.rejected')}
      },{id,initial:id===ids[0]})
      console.log(label,id,sample.draws,sample.triangles,sample.p,sample.grounded,sample.errors.length)
      samples.push(sample)
      await cleanShot(page,out+'/'+label+'-'+id+'.png')
    }
    await context.close()
    writeFileSync(out+'/'+label+'.json',JSON.stringify({errors,samples},null,2))
    assert.equal(errors.length,0)
    assert.ok(samples.every(s=>s.grounded&&s.p[2]<472&&s.p[2]>425&&s.errors.length===0))
  }
}finally{await browser.close()}
