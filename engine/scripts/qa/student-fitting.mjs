// SPDX-License-Identifier: MIT
// Inspect the live student's portrait in the wardrobe and the Tab action.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'

const dir=process.env.QA_OUT||'local/qa/student-fitting',mobile=!!process.env.MOBILE
const home=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
const b=await launch(),errors=[]
const size=mobile?[390,844]:[1440,900]
mkdirSync(dir,{recursive:true})
try{
  const page=await b.newPage({viewport:{width:size[0],height:size[1]},isMobile:mobile,hasTouch:mobile,
    deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true})
  page.setDefaultTimeout(21000)
  page.on('pageerror',e=>errors.push(String(e.stack||e.message).slice(0,440)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,148))})
  const visit=async url=>{
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:96000})
    await page.waitForFunction(()=>!!window.wushan?.actor&&!document.querySelector('#boot'),null,{timeout:115000})
  }
  const wait=async()=>page.evaluate(()=>new Promise(r=>{let n=0;function draw(){if(++n<6)requestAnimationFrame(draw);else r(1)}draw()}))
  const click=async(s,scope='.admission',attr='id')=>{
    const el=page.locator(scope+' button[data-'+attr+'="'+s+'"]:visible').first()
    await el.scrollIntoViewIfNeeded()
    if(mobile)await el.tap()
    else await el.click()
  }
  const action=s=>click(s,'#modal:not(.stowing)','action')
  const who=()=>page.evaluate(()=>wushan.actor())
  const ready=()=>page.waitForSelector('#handset button.wear:enabled')
  const photo=async name=>{
    await wait()
    await cleanShot(page,dir+'/'+name+'.png')
  }
  await visit(home)
  await page.waitForSelector('.ad-ready')
  await click('male');await click('face-oak')
  await click('mode-2');await click('cut-ivy')
  await click('mode-3');await click('kit-mist')
  await click('shoot');await page.waitForSelector('.ad-check:visible')
  await click('confirm');await page.waitForSelector('.admission',{state:'detached'})
  await wait()
  const initial=await who()
  assert.equal(initial.portrait.style,'ivy')
  assert.equal(initial.portrait.attire,'mist')
  if(!mobile){
    await page.keyboard.press('Tab')
    await page.waitForFunction(()=>wushan.actor().appearance.outfit==='sprig')
    await page.keyboard.press('Shift+Tab')
    await page.waitForFunction(()=>wushan.actor().appearance.outfit==='mist')
    assert.deepEqual((await who()).portrait,initial.portrait)
  }
  if(mobile){await wakeControls(page,true);await click('phone','#play','action')}
  else await page.keyboard.press('p')
  await page.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000'&&!document.querySelector('#modal').hidden)
  await action('closet');await ready();await photo('closet')
  await action('fit-body');await photo('hood')
  await action('outfit:pine');await ready();await photo('tee')
  assert.deepEqual((await who()).portrait,initial.portrait)
  await action('wear')
  await page.waitForFunction(()=>document.querySelector('#modal').hidden&&wushan.actor().appearance.outfit==='pine')
  assert.deepEqual((await who()).portrait,{...initial.portrait,attire:'pine'})
  await photo('applied')
  assert.deepEqual(errors,[])
  console.log(mobile?'touch':'desktop','student portrait + jacket/tee + identity retention OK')
}finally{await b.close()}
