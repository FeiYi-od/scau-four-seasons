// SPDX-License-Identifier: MIT
// Use a touch-capable browser with a keyboard to exercise both hold sources.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {launch,enterWorld,settleCapture,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.hash='shuttle.taishan9'
url.searchParams.set('capture','')
const out=process.env.QA_OUT||'local/shuttle-radio'
mkdirSync(out,{recursive:true})
const browser=await launch()
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,locale:'zh-CN'})
const errors=[],key=page.keyboard,id='fleet.zijing'
page.on('pageerror',e=>errors.push(e.message))
const tx=page.locator('#status [data-radio="tx"]')
const ptt=page.locator('#touch-buttons [data-hold="ptt"]')
async function step(ticks=9){
  return page.evaluate(ticks=>{
    wushan.renderSteps(ticks)
    return wushan.data().state.actor
  },ticks)
}
async function check(active,driver=true){
  await step()
  assert.equal(await tx.isVisible(),active,'transmit status')
  if(driver)assert.equal(await ptt.getAttribute('aria-pressed',{timeout:3000}),String(active))
  else assert.equal(await ptt.count(),0,'radio outside driver seat')
}
async function denied(){
  await key.down('k')
  await check(false,false)
  await key.up('k')
}
try{
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await enterWorld(page,true)
  await settleCapture(page)
  await step(24)
  await denied()
  await key.press('e')
  const driver=await step(290)
  assert.equal(driver.riding,id)
  assert(!driver.transition)
  await settleCapture(page)
  await wakeControls(page,true)
  await check(false)
  if(await page.evaluate(()=>!!wushan.data().state.collection)){
    assert(await page.locator('#touch-buttons [data-action=toggleTow]').isVisible())
  }
  await page.setViewportSize({width:1600,height:900})
  await key.press('c')
  await step(20)
  const look=(yaw,pitch)=>page.evaluate(({yaw,pitch})=>{
    wushan.command({type:'look',yaw,pitch})
    wushan.renderSteps(12)
  },{yaw,pitch})
  await look(driver.yaw-.76,-.84)
  await key.down('k')
  await check(true)
  await page.screenshot({animations:'disabled',path:out+'/keyboard-tx.png'})
  await key.up('k')
  await check(false)

  await page.screenshot({animations:'disabled',path:out+'/keyboard-off.png'})
  await page.setViewportSize({width:844,height:390})
  await look(driver.yaw,-.18)
  await key.press('c')
  await step(20)
  // CDP sends a real pointer stream, including the browser's cancellation path.
  const cdp=await page.context().newCDPSession(page)
  for(const type of ['touchEnd','touchCancel']){
    await wakeControls(page,true)
    const box=await ptt.boundingBox()
    assert(box,'missing touch button')
    const touchPoints=[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
    await step(36)
    await check(true)
    if(type==='touchEnd')await page.screenshot({animations:'disabled',path:out+'/touch-tx.png'})
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[]})
    await check(false)
  }
  await page.screenshot({animations:'disabled',path:out+'/released.png'})

  // Opening the phone or losing focus ends a held call, even without keyup.
  await key.down('k')
  await check(true)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  await check(false)
  await key.up('k')
  await key.down('k')
  await check(true)
  await key.press('p')
  await step()
  assert(await page.locator('#modal [data-action=garage]').isVisible())
  await key.press('p')
  await check(false)
  await key.up('k')

  // Leave with K held. The transmission must stop before the key comes up.
  await key.down('k')
  await check(true)
  await key.press('e')
  const exit=await step(3)
  assert.equal(exit.transition?.kind,'dismount')
  await check(false,false)
  await key.up('k')
  const walking=await step(240)
  assert(!walking.riding&&!walking.transition)
  await denied()
  await page.evaluate(()=>wushan.command({type:'travel',id:'shuttle.taishan9'}))
  await step(24)
  await key.press('f')
  const passenger=await step(290)
  assert.equal(passenger.seated?.host,id)
  await denied()
  assert.deepEqual(errors,[])
  console.log('PASS shuttle radio: keyboard, touch, cancel, blur, phone, dismount, pedestrian, passenger')
}finally{
  await browser.close()
}
