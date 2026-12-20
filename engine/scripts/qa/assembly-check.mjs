// SPDX-License-Identifier: MIT
// Run after the export. Reopen the actual file with the network disabled.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {register} from 'tsx/esm/api'
import {cleanShot,launch} from '../chrome.mjs'
register()
const {assemble,inspect,play}=await import('./assembly.ts')
const {ready}=await import('../../src/kernel/physics.ts')
await ready()
const out=resolve(process.env.QA_OUT||'local/section')
const url=pathToFileURL(out+'/section.html').href
const errors=[],results=[],startup=[]
const sha256=createHash('sha256').update(readFileSync(out+'/section.html')).digest('hex')
const browser=await launch()
mkdirSync(out+'/views',{recursive:true})
try{
  for(const touch of [false,true]){
    const tag=touch?'phone':'desktop'
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,reducedMotion:touch?'reduce':'no-preference',
      viewport:touch?{width:390,height:844}:{width:1320,height:820},serviceWorkers:'block'})
    page.on('pageerror',error=>errors.push(String(error)))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    page.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))errors.push(r.url())})
    await page.context().setOffline(true)
    const read=id=>page.locator('#'+id).innerText()
    const click=selector=>touch?page.tap(selector):page.click(selector)
    const seek=x=>page.locator('#seek').evaluate((s,k)=>{
      s.value=Math.round(+s.max*k);s.dispatchEvent(new Event('input'))
    },x)
    const shot=name=>cleanShot(page,out+'/views/'+tag+'-'+name+'.png')
    for(const reduced of [false,false,true,touch]){
      await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
      await page.goto(url)
      await page.waitForFunction(()=>document.getElementById('loading').hidden||
        document.getElementById('loading').textContent.includes('失败'))
      assert(await page.locator('#loading').isHidden(),await read('loading'))
      assert.equal(await page.locator('#play').getAttribute('aria-label'),reduced?'播放':'暂停')
      if(reduced)await click('#play')
      await page.waitForFunction(()=>document.getElementById('seek').valueAsNumber>6)
      await click('#play')
      assert.equal(await page.locator('#play').getAttribute('aria-label'),'播放')
      const tick=Number(await page.locator('#seek').inputValue())
      await click('#seek')
      const ratio=await page.locator('#seek').evaluate(s=>s.valueAsNumber/+s.max)
      assert(Math.abs(ratio-.5)<.05&&tick>6)
      startup.push({tag,reduced,tick,ratio})
    }
    await click('#grade')
    assert(Math.abs(Number(await page.locator('#grade').inputValue()))<=1)
    await click('#storey')
    assert(Math.abs(Number(await page.locator('#storey').inputValue())-3.45)<.04)
    if(!touch){
      await click('[data-route=drive]')
      await page.waitForFunction(()=>document.getElementById('play').getAttribute('aria-label')==='播放')
      assert.match(await read('part'),/首层门厅/)
    }
    const cases=touch?[[12,3.24],[-23,2.7]]:[[12,3.24],[-12,2.72],[0,3],[21,4.05],[23,4.2],[-23,2.7]]
    for(const [grade,storey] of cases){
      for(const [id,n] of [['grade',grade],['storey',storey]]){
        await page.locator('#'+id).evaluate((s,value)=>{
          s.value=value;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'))
        },n)
      }
      const a=assemble(grade/100,storey)
      const checks=inspect(a).checks
      for(const action of ['walk','drive','down','edge','gap']){
        const route=action==='gap'?'edge':action
        if(action==='gap'){
          a.pack.entities=a.pack.entities.filter(e=>e.id!=='guard.end')
          await seek(.46)
          const frame=await page.locator('#seek').inputValue()
          await click('#wall')
          assert.equal(await page.locator('#seek').inputValue(),frame)
        }else await click('[data-route='+route+']')
        const status=await read('report'),trial=play(a,route)
        if(action==='gap'){
          assert(trial.air>20&&status.includes((trial.start[1]-trial.min).toFixed(2)+' m'),status)
        }else if(action==='edge')assert.equal(status,'端墙已拦挡')
        else assert.equal(status,checks+' 处检查通过')
        if(grade===12){
          await seek({walk:.78,drive:.52,down:.42,edge:.71,gap:.46}[action])
          if(action==='gap')assert.match(await read('part'),/离地/)
          if(!touch&&action==='drive')await click('#zoom')
          await shot(action)
        }
        await seek(1)
        const y=parseFloat(await read('height'))
        assert(Math.abs(y-trial.end[1])<.006,JSON.stringify({tag,grade,storey,action,y,end:trial.end}))
        assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1&&
          !document.querySelector('canvas').getContext('webgl2').getError()))
        results.push({tag,grade,storey,action,status,y,expected:trial.end[1]})
      }
      await click('#wall')
      assert.equal(await read('report'),'端墙已拦挡')
    }
    await page.close()
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/verified.json',JSON.stringify({sha256,chromium:browser.version(),startup,results,errors},null,2)+'\n')
  console.log('Offline replay passed',results.length,'independent route comparisons',out)
}finally{await browser.close()}
