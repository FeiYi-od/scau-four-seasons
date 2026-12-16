// SPDX-License-Identifier: MIT
// Optional smoke test. Only load a build you trust, never an unreviewed HTML attachment.
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const [page='arena/dist/Wushan-Web.html',dir='arena/dist/review',dependencies='arena']=process.argv.slice(2)
const {chromium}=createRequire(resolve(dependencies,'package.json'))('playwright-core')
const browser=await chromium.launch({channel:process.env.WS_BROWSER||'msedge',headless:true})
try{
  const p=await browser.newPage({viewport:{width:1280,height:760},offline:true})
  p.setDefaultTimeout(60000)
  const errors=[]
  p.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
  p.on('console',entry=>{if(entry.type()==='error')console.error(entry.text().slice(0,230))})
  await mkdir(dir,{recursive:true})
  const shot=name=>p.screenshot({path:join(dir,name+'.png')})
  const position=()=>p.evaluate(()=>window.__wushan.visit.position)
  const click=slug=>p.locator(`#sheet [data-action="${slug}"]`).click()
  await p.goto(pathToFileURL(resolve(page)).href,{waitUntil:'domcontentloaded'})
  const gate=p.frameLocator('#ride iframe').locator('#enter-gym')
  await gate.waitFor({state:'visible'})
  await shot('01-gate')
  await p.keyboard.press('e')
  await p.waitForFunction(()=>window.__wushan?.mode==='visit')
  const start=await position()
  await shot('02-lobby')
  await p.keyboard.press('m')
  await click('route:main')
  assert.deepEqual(await position(),start,'选择目的地不能改变位置')
  await p.keyboard.down('Space')
  await p.waitForFunction(()=>!window.__wushan.visit.target)
  await p.keyboard.up('Space')
  assert.equal(await p.evaluate(()=>window.__wushan.visit.room),'main')
  const court=await position()
  assert.ok(Math.abs(court[1]-start[1])>20)
  await shot('03-court')
  await p.keyboard.press('e')
  await click('start')
  await p.waitForFunction(()=>window.__session?.state?.tick>=3)
  if(await p.locator('[data-train="J"]').isVisible()){
    await p.keyboard.down('j')
    await p.waitForFunction(()=>parseFloat(document.querySelector('#meter b').style.left)>53)
    await p.keyboard.up('j')
    await p.waitForFunction(()=>document.querySelector('#trainClock').textContent.includes('2 / 10'))
    console.log('投篮',await p.locator('#trainScore').textContent())
  }
  await shot('04-game')
  await p.keyboard.press('Escape')
  await click('exit')
  await p.waitForFunction(()=>window.__wushan.mode==='visit')
  assert.deepEqual(await position(),court)
  assert.deepEqual(errors,[])
  console.log('OK 北门 → 竞赛馆 → 篮球 → 返回场边',start,court)
}finally{
  await browser.close()
}
