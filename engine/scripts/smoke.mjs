import {enterWorld,launch,wakeControls} from './chrome.mjs'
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
    if(await enterWorld(page,mobile))log('enter-without-portrait')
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
    // The world moves at the top of the flight. Wait for the camera and
    // controls to land as well before trying to open the phone.
    await page.waitForFunction(()=>window.wushan.data().state.actor.p[2]>518&&
      !document.body.hasAttribute('data-flight')&&!window.wushan.metrics().transit?.active)
    await action('phone');await action('start:sport.practice')
    await page.waitForFunction(()=>window.wushan.data().state.actor.held==='sport.ball')
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({mobile,result:'OK',metrics:await page.evaluate(()=>window.wushan.metrics())}))
    await page.close()
  }
}finally{await browser.close()}
