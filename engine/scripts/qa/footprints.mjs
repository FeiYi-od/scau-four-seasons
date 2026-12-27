// SPDX-License-Identifier: MIT
// Clean browser contexts, normal clock and normal input. This deliberately
// avoids debug poses, fixture receipts and the non-persistent capture route.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,enterWorld,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/play.html')
url.hash='here_-12620_3550_90_1_915'
assert(!url.searchParams.has('capture')&&!url.searchParams.has('debug'))
const out=process.env.QA_OUT??'local/footprints'
mkdirSync(out,{recursive:true})
const browser=await launch()
const lake='campus.west-lake'
async function run(width,height,touch){
  let target=lake
  const p=await browser.newPage({viewport:{width,height},locale:'zh-CN',timezoneId:'Asia/Shanghai',
    isMobile:touch,hasTouch:touch,deviceScaleFactor:1})
  const errors=[],requests=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.url().includes('/prints.'))requests.push(r.status())})
  p.setDefaultTimeout(25000)
  p.setDefaultNavigationTimeout(90000)
  const click=async action=>{
    const el=p.locator('#modal [data-action="'+action+'"]:visible').first()
    await (touch?el.tap():el.click())
  }
  async function shot(name){
    if(!await p.evaluate(()=>!!document.pointerLockElement))await p.mouse.move(-10,-10)
    await p.evaluate(()=>document.activeElement?.blur())
    await p.waitForTimeout(390)
    await p.screenshot({path:out+'/'+width+'-'+name+'.png'})
  }
  const enter=async()=>{
    await p.waitForFunction(()=>!!window.wushan?.footprints,null,{timeout:90000})
    const registered=await p.evaluate(()=>{
      const m=JSON.parse(document.getElementById('wushan-build').textContent)
      return !!(m.prints&&m.files[m.prints])
    })
    assert.ok(registered,'The built-in album must ship with the web and standalone manifests')
    await enterWorld(p,touch)
    await p.waitForFunction(()=>wushan.data().state.tick>18)
  }
  const receipt=key=>p.evaluate(id=>window.wushan.footprints().find(m=>m.id===id),key)
  const unlock=async key=>p.waitForFunction(id=>window.wushan.footprints().some(m=>m.id===id&&m.at),key)
  const phone=async()=>{
    if(touch)await wakeControls(p,true)
    if(touch)await p.locator('#quick [data-action="phone"]').tap()
    else await p.keyboard.press('p')
    await p.waitForSelector('[data-page=home]')
    await p.waitForTimeout(550)
  }
  const visit=async()=>{
    await phone()
    await click('footprints')
    await p.waitForSelector('.stamp-landscape[src]')
    await p.waitForFunction(()=>Array.from(document.querySelectorAll('.stamp-art')).every(n=>n.complete&&n.naturalWidth))
  }
  const show=async()=>{
    await click('stamp-tab:earned')
    await p.locator('li button',{hasText:(await receipt(target)).title}).first().click()
    await p.waitForSelector('.stamp-showcase.personal .stamp-memory')
    const meta=await p.locator('.stamp-memory').evaluate(img=>[img.naturalWidth,img.naturalHeight])
    assert.equal(meta[0],meta[1]*2);assert(meta[0]<=768)
    return meta
  }
  try{
    await p.goto(url.href,{waitUntil:'domcontentloaded'})
    await enter()
    assert.equal(await receipt(target),undefined)
    // The full HUD retains model identification, unlock art and sound.
    // The complementary silent ride is checked in immersion.mjs.
    await phone();await click('settings');await click('interface')
    await p.keyboard.press('p')
    await p.waitForFunction(()=>!document.getElementById('hud').classList.contains('immersive'))
    await phone()
    await click('garage')
    if(await p.locator('[data-action="unit:fleet.blue"]').count())await click('unit:fleet.blue')
    await click('summon:fleet.blue')
    await p.waitForFunction(()=>!wushan.overlay())
    await p.waitForTimeout(580)
    await p.keyboard.press('e')
    await unlock('campus.two-wheels')
    await p.waitForSelector('#stamp-note.normal:not([hidden])')
    await p.waitForSelector('#vehicle-title:not([hidden])')
    assert.equal(await p.locator('#vehicle-title strong').textContent(),'小蓝')
    await shot('01-ride')
    const fitted=await p.evaluate(()=>!!window.wushanNext)
    await p.keyboard.down('w')
    try{
      if(fitted){
        // At this spot the fitted bike rolls up to the bank and stops.
        // A dry rider must not receive the lake award. The classic
        // controller still enters the lake on the very same route.
        await p.waitForFunction(()=>wushan.data().state.vehicles['fleet.blue'].speed>1)
        await p.waitForFunction(()=>{
          const s=wushan.data().state
          return s.actor.water||Math.abs(s.vehicles['fleet.blue'].speed)<.05
        })
        if(!await p.evaluate(()=>!!wushan.data().state.actor.water)){
          assert.equal(await receipt(lake),undefined)
          assert.equal(await p.evaluate(()=>wushan.data().state.actor.riding),'fleet.blue')
          target='campus.two-wheels'
        }
      }
      if(target===lake)await unlock(lake)
    }finally{await p.keyboard.up('w')}
    if(target===lake)await p.waitForSelector('#stamp-note.rare:not([hidden])')
    const first=await receipt(target)
    assert.ok(first.at)
    await shot(target===lake?'02-lake':'02-bank')
    await p.waitForSelector('#stamp-note',{state:'hidden'})
    await visit()
    await shot('03-book')
    const dimensions=await show()
    await shot('04-moment')
    await click('stamp-return')
    await click('stamp-tab:locked')
    const hidden=p.locator('li.unrevealed button[data-action^="stamp-open:"]').first()
    await (touch?hidden.tap():hidden.click())
    assert.equal(await p.locator('.stamp-detail .stamp-route').count(),0)
    assert.equal(await p.locator('.stamp-detail [data-print=secret]').count(),1)
    await shot('05-secret')
    await click('stamp-return')
    await click('stamp-frames')
    assert.equal(await p.locator('[data-action=stamp-frames]').getAttribute('aria-checked'),'false')
    await p.reload({waitUntil:'domcontentloaded'})
    await enter()
    assert.deepEqual(await receipt(target),first)
    assert.equal(await p.locator('#stamp-note:not([hidden])').count(),0)
    await visit()
    assert.equal(await p.locator('[data-action=stamp-frames]').getAttribute('aria-checked'),'false')
    await show()
    await click('stamp-erase')
    await p.waitForSelector('.stamp-erase.confirm')
    await click('stamp-erase')
    await p.waitForSelector('.stamp-memory',{state:'detached'})
    assert.deepEqual(await receipt(target),first)
    await shot('06-erased')
    assert.deepEqual(errors,[])
    if(url.protocol==='file:')assert.deepEqual(requests,[])
    else assert.ok(requests.length&&requests.every(status=>status===200||status===304))
    const summary={width,height,touch,dimensions,first,requests,errors}
    console.log('PASS',JSON.stringify(summary))
    writeFileSync(out+'/'+width+'.json',JSON.stringify(summary,null,2))
  }catch(err){
    console.error({width,errors,requests,state:await p.evaluate(()=>({overlay:window.wushan?.overlay(),
      earned:window.wushan?.footprints().filter(m=>m.at),stamp:document.querySelector('#stamp-note')?.textContent}))})
    await shot('error');throw err
  }finally{await p.close()}
}
try{
  if(process.env.SCREEN!=='mobile')await run(1440,850,false)
  if(process.env.SCREEN!=='desktop')await run(390,844,true)
}finally{await browser.close()}
