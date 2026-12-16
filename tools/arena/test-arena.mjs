// SPDX-License-Identifier: MIT
// Optional smoke test for the gym inside the built campus page.
//   node tools/arena/test-arena.mjs [page] [outDir]
// The default page is the offline single-file build. Install playwright-core
// next to this tool first (npm i --no-save --prefix tools/arena playwright-core)
// and set WS_BROWSER to the Chromium channel you have. Only load a build you trust.
import {createRequire} from 'node:module'
import {resolve,join,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const here=dirname(fileURLToPath(import.meta.url))
const root=resolve(here,'../..')
const [page=resolve(root,'web/source/web/dist/offline/index.html'),dir=resolve(root,'web/checks/arena')]=process.argv.slice(2)
const {chromium}=createRequire(resolve(here,'package.json'))('playwright-core')
const browser=await chromium.launch({channel:process.env.WS_BROWSER||'msedge',headless:true})
try{
  const p=await browser.newPage({viewport:{width:1280,height:760},offline:true})
  p.setDefaultTimeout(90000)
  const errors=[]
  p.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
  p.on('console',entry=>{if(entry.type()==='error')console.error(entry.text().slice(0,230))})
  await mkdir(dir,{recursive:true})
  const shot=name=>p.screenshot({path:join(dir,name+'.png')})
  const position=()=>p.evaluate(()=>window.__wushan.visit.position)
  const click=slug=>p.locator(`#sheet [data-action="${slug}"]`).click()
  // Arrive the way a rider does: from the shared spot on the north approach.
  // Get off, face the door, and walk in. There is no button and no key.
  await p.goto(pathToFileURL(resolve(page)).href+'#here_1434_-4895_180_1_570',{waitUntil:'domcontentloaded'})
  await p.locator('#go').click()
  await p.waitForSelector('#rate:visible')
  await p.keyboard.press('f')
  await p.waitForTimeout(900)
  // Getting off leaves the walker beside the bike, facing along it.
  await p.keyboard.down('ArrowLeft')
  await p.waitForTimeout(900)
  await p.keyboard.up('ArrowLeft')
  await shot('01-gate')
  await p.keyboard.down('Shift')
  await p.keyboard.down('w')
  await p.waitForFunction(()=>window.__wushan?.mode==='visit'&&window.__wushan.active)
  await p.keyboard.up('w')
  await p.keyboard.up('Shift')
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
    await p.waitForFunction(()=>parseFloat(document.getElementById('gym').shadowRoot.querySelector('#meter b').style.left)>53)
    await p.keyboard.up('j')
    await p.waitForFunction(()=>document.getElementById('gym').shadowRoot.querySelector('#trainClock').textContent.includes('2 / 10'))
    console.log('投篮',await p.locator('#trainScore').textContent())
  }
  await shot('04-game')
  await p.keyboard.press('Escape')
  await click('exit')
  await p.waitForFunction(()=>window.__wushan.mode==='visit')
  assert.deepEqual(await position(),court)
  // The west wing: down the pool stair, into both pools and back to the door.
  const follow=async slug=>{
    await p.keyboard.press('m')
    await click('route:'+slug)
    await p.keyboard.down('Space')
    await p.waitForFunction(()=>!window.__wushan.visit.target)
    await p.keyboard.up('Space')
  }
  await follow('pool')
  assert.equal(await p.evaluate(()=>window.__wushan.visit.room),'pool')
  await shot('05-pool')
  await follow('short')
  assert.equal(await p.evaluate(()=>window.__wushan.visit.room),'short')
  await shot('06-short')
  await follow('door')
  await p.waitForFunction(()=>window.__wushan.visit.atExit)
  await shot('07-door')
  // Walk on through the door. The campus takes the page back.
  await p.keyboard.down('w')
  await p.waitForFunction(()=>document.getElementById('gym').hidden)
  await p.keyboard.up('w')
  await p.waitForTimeout(500)
  await shot('08-outside')
  // The door still works from the other side: turn round (77°/s) and walk back in.
  await p.keyboard.down('ArrowLeft')
  await p.waitForTimeout(2400)
  await p.keyboard.up('ArrowLeft')
  await p.keyboard.down('w')
  await p.waitForFunction(()=>window.__wushan?.mode==='visit'&&window.__wushan.active)
  await p.keyboard.up('w')
  await shot('09-again')
  assert.deepEqual(errors,[])
  console.log('OK 步行入馆 → 竞赛馆 → 篮球 → 返回场边 → 泳馆 → 步行出馆',start,court)
}finally{
  await browser.close()
}
