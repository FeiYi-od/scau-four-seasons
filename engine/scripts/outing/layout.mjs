// SPDX-License-Identifier: MIT
// Check that touch users can inspect the solo lobby, map and inventory, then
// leave again. Playing a round itself requires a keyboard and a mouse.
import {launch,enterWorld,settleCapture,cleanShot} from '../chrome.mjs'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||process.env.BASE||'http://127.0.0.1:4391/play.html')
url.searchParams.set('capture','1')
url.hash='arena'
const out=process.env.QA_OUT,id='wushan.breakout',errors=[]
if(out)mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844},locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  const tap=(key)=>page.locator('#outing-bag button[data-bag="'+key+'"]:visible').last().tap()
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await enterWorld(page,true)
  await settleCapture(page)
  await page.evaluate(id=>wushan.mods.install(id),id)
  for(const [width,height] of [[390,844],[844,390],[360,740],[740,360]]){
    await page.setViewportSize({width,height})
    await page.evaluate(id=>{wushan.renderSteps(0);wushan.mods.launch(id)},id)
    await page.waitForSelector('.wo-lobby .wo-chart image',{state:'attached'})
    for(const key of ['lobby','brief','storage','shop','help']){
      if(key!=='lobby')await tap(key)
      const panel=page.locator('#outing-bag .bag-panel')
      await panel.waitFor({state:'visible'})
      if(out)await cleanShot(page,join(out,key+'-'+width+'.png'))
      const state=await panel.evaluate(p=>{
        const {screen}=wushan.mods.status().apps.find(a=>a.id==='wushan.breakout').session
        return {screen,width:innerWidth,height:innerHeight,overflow:[p,...p.querySelectorAll('.wo-lobby,.wo-sheet,.bag-content,.wo-stops')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>[b.className,b.scrollWidth-b.clientWidth])}
      })
      console.log(state)
      assert.equal(state.screen,key)
      assert.equal(state.width,width)
      if(key==='lobby'){
        const start=await page.locator('button[data-bag="start"]').boundingBox()
        assert.ok(start&&start.y+start.height<=height,'start button clipped')
      }
      if(key==='help'){
        const ink=await page.locator('.wo-help kbd').first().evaluate(k=>getComputedStyle(k).color)
        assert.notEqual(ink,'rgb(255, 255, 255)','low contrast key labels')
      }
      if(state.overflow.length)errors.push(width+' '+key+' '+JSON.stringify(state.overflow))
      if(key!=='lobby')await tap('back')
    }
    await tap('campus')
    assert.equal(await page.locator('#outing-bag').count(),0)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
