// SPDX-License-Identifier: MIT
// Real, simultaneous fingers in a single browser input session. The only
// synthetic event is a deliberate duplicate click to exercise deduplication.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const item=JSON.parse(readFileSync('content/vehicles/street-parked.json','utf8')).units.find(u=>u.asset==='wagon')
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,locale:'zh-CN'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const cdp=await page.context().newCDPSession(page)
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await page.evaluate(async({approach,yaw})=>{
    const w=window.wushan
    w.debug({type:'debug.pose',p:approach,yaw:yaw-1.31,pitch:-.14})
    for(let i=0;i<4;i++){w.renderSteps(15);await w.warm()}
  },item)
  await page.locator('#touch-buttons [data-action=use]').tap()
  const step=n=>page.evaluate(n=>{
    const w=window.wushan
    while(n>0){w.renderSteps(Math.min(n,6));n-=6}
    const a=w.data().state.actor
    const requests=w.events(0,{type:'command.requested'}).events.filter(e=>e.data?.cmd==='bell').length
    return {id:a.riding,brake:a.motion.brake,right:a.motion.right,view:w.actor().camera.view,requests,
      count:w.events(0,{type:'vehicle.bell'}).events.length,
      pressed:document.querySelector('#stick').classList.contains('pressed')}
  },n)
  assert.equal((await step(212)).id,item.id)
  const point=async(id,selector)=>{
    const {x,y,width,height}=await page.locator(selector).boundingBox({timeout:5000})
    return {x:x+width/2,y:y+height/2,id}
  }
  const input=(type,...pts)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:pts})
  const bell='#touch-buttons [data-action=bell]',brake='#touch-buttons [data-hold=brake]'
  const horn=await point(2,bell),pedal=await point(2,brake),stick=await point(1,'#stick')
  const camera=await point(2,'#quick [data-action=camera]')
  const begin=async()=>{
    await input('Start',stick)
    await input('Move',{...stick,x:stick.x+24})
    await page.waitForFunction(()=>{
      const knob=document.querySelector('#stick.pressed i')
      return knob&&new DOMMatrixReadOnly(knob.style.transform).m41>15
    },null,{timeout:3000})
    assert((await step(2)).right>.4)
  }
  await begin()
  // A held brake owns its pointer, even when dragged over the horn.
  await input('Start',pedal)
  await input('Move',{...horn})
  const held=await step(48)
  assert(held.brake&&held.pressed&&held.right>.4&&!held.count)
  await input('End',horn)
  const released=await step(3)
  assert(!released.brake&&released.pressed&&!released.count)
  // A tap action must cancel if the thumb leaves the button, even if
  // the browser delivers the pointerup to its original captured target.
  await input('Start',horn)
  const aside={id:2,x:425,y:216}
  await input('Move',aside)
  await input('End',aside)
  assert.equal((await step(2)).count,0)
  await input('Start',horn)
  await input('Cancel')
  const cancelled=await step(3)
  assert(!cancelled.pressed&&!cancelled.brake&&!cancelled.right&&!cancelled.count)
  await begin()
  // Force a stolen capture midway through the gesture. The next move
  // flushes the browser's pending capture changes.
  await page.evaluate(selector=>{
    const b=document.querySelector(selector)
    b.addEventListener('gotpointercapture',e=>{b.releasePointerCapture(e.pointerId)},{once:true})
  },bell)
  await input('Start',horn)
  await input('Move',{...horn,x:horn.x+8})
  await input('Move',{...horn,x:horn.x-8})
  await input('End',horn)
  assert.equal((await step(2)).count,0)
  await input('Start',horn)
  assert.equal((await step(32)).count,0)
  await input('End',horn)
  await page.evaluate(selector=>{
    document.querySelector(selector).dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}))
  },bell)
  // The world independently suppresses bell sounds for 25 ticks. Count
  // requests too, so that cooldown cannot hide a double tap delivery.
  const once=await step(26)
  assert.equal(once.requests,1)
  assert.equal(once.count,1)
  await input('Start',horn);await input('End',horn)
  assert.equal((await step(2)).count,2)
  for(const view of ['first','third']){
    await input('Start',camera);await input('End',camera)
    const frame=await step(4)
    assert(frame.pressed&&frame.right>.4)
    assert.equal(frame.view,view)
  }
  await input('End')
  const end=await step(3)
  assert(!end.pressed&&!end.brake&&!end.right)
  assert.equal(end.requests,2)
  assert.equal(end.count,2)
  assert.deepEqual(errors,[])
  console.log('PASS dual touch',end)
}finally{await browser.close()}
