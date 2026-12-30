// SPDX-License-Identifier: MIT
// Test real button ownership on the minified campus. A working shortcut on
// the original controller alone is not sufficient after a control transfer.
import assert from 'node:assert/strict'
import {wakeControls} from '../../scripts/chrome.mjs'

export async function radio(page){
  const k=page.keyboard,tx=page.locator('#status [data-radio="tx"]')
  const ptt=page.locator('#touch-buttons [data-hold="ptt"]')
  const check=async active=>{
    await tx.waitFor({state:active?'visible':'hidden',timeout:3000})
    assert.equal(await ptt.getAttribute('aria-pressed',{timeout:3000}),String(active))
  }
  await k.press('e')
  await page.waitForFunction(()=>{
    const a=wushan.data().state.actor
    return a.riding==='fleet.zijing'&&!a.transition
  },null,{timeout:16000})
  assert(!await page.evaluate(()=>wushanNext.snapshot().ride),'only the scheduled bus owns the driver')
  await wakeControls(page,true)
  await check(false)
  await k.down('k')
  await check(true)
  await k.up('k')
  await check(false)
  const cdp=await page.context().newCDPSession(page)
  for(const type of ['touchEnd','touchCancel']){
    const box=await ptt.boundingBox()
    assert(box)
    const finger={x:box.x+box.width/2,y:box.y+box.height/2,id:3}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]})
    await check(true)
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[]})
    await check(false)
  }
  await cdp.detach()
  await k.down('k')
  try{
    await check(true)
    await k.press('e')
    await tx.waitFor({state:'hidden',timeout:3000})
  }finally{await k.up('k')}
  await page.waitForFunction(()=>{
    const a=wushan.data().state.actor
    return !a.riding&&!a.transition
  },null,{timeout:13000})
  assert.equal(await ptt.count(),0)
  return ['driver','keyboard','touchEnd','touchCancel','releaseOnExit']
}

export async function hands(page,touch){
  const swings=()=>page.evaluate(()=>wushan.events(0).events
    .filter(e=>e.type==='melee.swing').map(e=>e.data.kind))
  const waitIdle=()=>page.waitForFunction(()=>!wushan.data().state.melee,null,{timeout:5000})
  const waitCount=n=>page.waitForFunction(n=>
    wushan.events(0).events.filter(e=>e.type==='melee.swing').length>=n,n,{timeout:4500})
  const x=touch?500:640,y=touch?170:350
  if(touch){
    await page.locator('#hud.resting').waitFor({state:'attached',timeout:8000})
    const f=await page.evaluate(()=>wushanNext.stats().frames)
    await page.touchscreen.tap(x,y)
    await page.waitForFunction(f=>!document.querySelector('#hud.resting')&&wushanNext.stats().frames>f+6,f)
    assert.deepEqual(await swings(),[],'waking the controls threw a punch')
    await page.touchscreen.tap(x,y)
  }else{
    if(await page.evaluate(()=>!!document.pointerLockElement))await page.keyboard.press('l')
    await page.waitForFunction(()=>!document.pointerLockElement)
    const f=await page.evaluate(()=>wushanNext.stats().frames)
    await page.mouse.click(x,y)
    await page.waitForFunction(f=>wushanNext.stats().frames>f+6,f)
    assert.deepEqual(await swings(),[],'capturing the mouse threw a punch')
    await page.mouse.click(x,y)
  }
  await waitCount(1)
  await waitIdle()
  if(touch){
    const cdp=await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:9}]})
    await page.waitForTimeout(420)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await cdp.detach()
  }else await page.mouse.click(x,y,{button:'right',delay:50})
  await waitCount(2)
  await waitIdle()
  const result=await swings()
  assert.deepEqual(result,['punch','kick'])
  return result
}
