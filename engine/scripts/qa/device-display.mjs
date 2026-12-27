// SPDX-License-Identifier: MIT
// Real controls, both with a capture clock (inspect the tiny screen) and
// with the live loop (walkable pages keep moving, a save panel can settle).
import {launch,cleanShot,enterWorld,wakeControls,rejectedDraw} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const root=process.env.QA_OUT||'local/device-display'
const url=process.env.WUSHAN_URL||'http://127.0.0.1:4187/'
const browser=await launch(),report=[]
mkdirSync(root,{recursive:true})
async function check(live,touch){
  const label=live?'realtime':touch?'touch':'desktop',errors=[]
  const u=new URL(url)
  if(!live)u.searchParams.set('capture','')
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:840},locale:'zh-CN',isMobile:touch,hasTouch:touch})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    const issue=rejectedDraw(m.text())
    if(issue&&!errors.includes(issue))errors.push(issue)
  })
  const wait=ms=>page.waitForTimeout(ms)
  const act=async(name,area='#modal')=>{
    const b=page.locator(area+' [data-action="'+name+'"]:visible').first()
    if(touch)await b.tap()
    else await b.click()
  }
  let last=''
  const shot=async name=>{
    await wait(225)
    if(!live)await page.waitForFunction(()=>!window.wushan.devicePending())
    const info=await page.evaluate(capture=>{
      const w=window.wushan
      if(capture)w.renderSteps(1)
      return {page:w.overlay(),frame:w.metrics().frame,game:w.data().state.tick,
        image:capture?w.deviceImage():null}
    },!live)
    const {image,...stats}=info
    if(!live){
      assert(image&&image.length>4000,name+' missing handset surface or too little detail')
      assert.notEqual(image,last,name+' screen unchanged')
      last=image
      writeFileSync(root+'/'+label+'-'+name+'-glass.png',Buffer.from(image.split(',')[1],'base64'))
    }
    console.log(label,name,JSON.stringify(stats))
    if(!live||name==='02-blue'||name==='04-yellow')await cleanShot(page,root+'/'+label+'-'+name+'.png')
    report.push({label,name,...stats})
    return stats
  }
  try{
    await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:120000})
    await page.waitForFunction(()=>!!window.wushan,null,{timeout:90000})
    if(live)await enterWorld(page,touch)
    if(!live)await page.evaluate(()=>wushan.renderSteps(28))
    await wakeControls(page,touch)
    if(touch)await act('phone','#quick')
    else await page.keyboard.press('p')
    await page.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
    const home=await shot('01-home')
    assert.equal(home.page,'home')
    await act('garage')
    if(live)await page.waitForFunction(before=>wushan.metrics().frame>before,home.frame)
    const blue=await shot('02-blue')
    assert(blue.game>home.game)
    if(!touch){
      const c=page.locator('.bike-preview')
      await c.press('ArrowRight')
      if(live)await page.waitForFunction(before=>wushan.metrics().frame>before,blue.frame)
      const spun=await shot('03-rotated')
      assert(spun.game>blue.game)
    }
    await act('unit:fleet.yellow')
    const yellow=await shot('04-yellow')
    assert(yellow.game>blue.game)
    if(live)assert(yellow.frame>blue.frame)
    await act('rides')
    await page.waitForFunction(()=>document.querySelector('.fleet-result canvas[data-ready]'))
    await shot('05-list')
    const input=page.locator('#ride-search')
    await input.fill('小黄 002')
    await page.waitForFunction(()=>document.querySelectorAll('.fleet-result').length===1)
    await shot('06-one')
    await act('unit:fleet.stock.002')
    await shot('07-number')
    await act('phone-back')
    await act('phone-back')
    await act('home')
    await act('weather')
    await shot('08-weather')
    await act('home')
    await act('closet')
    await page.waitForFunction(()=>document.querySelector('.model-stage')?.width>100)
    const closet=await shot('09-closet')
    assert(closet.game>yellow.game)
    if(live){
      await act('home')
      await act('saves')
      await wait(950)
      const stats=()=>page.evaluate(()=>[wushan.metrics().frame,wushan.data().state.tick])
      const stable=await stats()
      await wait(360)
      assert.deepEqual(await stats(),stable,'the settled save panel continued drawing')
    }
    await act('dismiss','#handset')
    await page.waitForFunction(()=>!window.wushan.overlay())
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
try{
  if(!process.env.LIVE_ONLY){
    await check(false,false)
    await check(false,true)
  }
  await check(true,false)
  writeFileSync(root+'/display.json',JSON.stringify(report,null,2)+'\n')
}finally{await browser.close()}
