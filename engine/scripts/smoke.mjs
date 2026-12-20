import {launch,wakeControls} from './chrome.mjs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const browser=await launch()
const href=process.env.WUSHAN_URL||pathToFileURL(resolve('dist/五山引擎.html')).href
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:820},hasTouch:mobile,isMobile:mobile})
    const errors=[]
    const t=Date.now()
    const log=(...args)=>console.log(mobile?'touch':'desktop',Date.now()-t,...args)
    page.setDefaultTimeout(90000)
    page.on('pageerror',e=>{log('pageerror',String(e));errors.push(String(e))})
    page.on('console',e=>{if(e.type()==='error')log('error',e.text().slice(0,400))})
    const action=async name=>{
      const map=page.locator('#world-map'),phone=page.locator('#modal:not(.stowing)')
      const owner=await map.isVisible()?map:await phone.isVisible()?phone:page.locator('#play')
      if(name==='phone')await wakeControls(page,mobile)
      const element=owner.locator('button[data-action="'+name+'"]:visible').first()
      if(mobile)await element.tap();else await element.click()
      log('action',name)
    }
    await page.goto(href)
    // The first-visit portrait studio pauses the world and its renderer.
    // Follow a player's skip button before waiting for a moving world.
    await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'))
    const skip=page.locator('.admission button[data-id=skip]')
    if(await skip.isVisible()){
      if(mobile)await skip.tap();else await skip.click()
      await page.waitForSelector('.admission',{state:'detached'})
      log('enter-without-portrait')
    }
    await page.waitForFunction(()=>window.wushan?.metrics().frame>=3)
    log('ready')
    await action('phone');await action('garage');await action('summon:fleet.blue')
    await page.waitForFunction(()=>window.wushan.data().state.actor.destination==='fleet.blue')
    if(mobile)await page.locator('#touch-buttons [data-action=use]').tap()
    else await page.keyboard.press('e')
    await page.waitForFunction(()=>window.wushan.data().state.actor.riding==='fleet.blue')
    if(mobile)await page.locator('#touch-buttons [data-action=use]').tap()
    else await page.keyboard.press('e')
    await page.waitForFunction(()=>!window.wushan.data().state.actor.riding)
    log('parked')
    if(mobile)await page.locator('#radar').tap();else await page.keyboard.press('m')
    await page.locator('#world-map').waitFor({state:'visible'})
    if(!await page.locator('#place-search').isVisible())await action('directory')
    await page.locator('#place-search').fill('北门大厅')
    await action('select:arena.point.lobby');await action('travel:arena.point.lobby')
    await page.waitForFunction(()=>window.wushan.data().state.actor.p[2]>518)
    await action('phone');await action('start:sport.practice')
    await page.waitForFunction(()=>window.wushan.data().state.actor.held==='sport.ball')
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({mobile,result:'OK',metrics:await page.evaluate(()=>window.wushan.metrics())}))
    await page.close()
  }
}finally{await browser.close()}
