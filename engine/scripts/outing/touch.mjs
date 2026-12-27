// SPDX-License-Identifier: MIT
// Exercise real tap targets, including the transition out of the flight HUD.
// Requires a local build of the campus. Screenshots go to QA_OUT if provided.
import {launch,enterWorld,settleCapture,cleanShot,rejectedDraw,wakeControls} from '../chrome.mjs'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||process.env.BASE||'http://127.0.0.1:4391/play.html')
const out=process.env.QA_OUT,id='wushan.breakout'
if(out)mkdirSync(out,{recursive:true})
url.searchParams.set('capture','1')
url.searchParams.set('flight','1')
url.hash='arena'
const browser=await launch(),errors=[]
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'})
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
page.on('console',e=>{const fault=rejectedDraw(e.text());if(fault)errors.push(fault)})
page.setDefaultTimeout(90000)
const state=()=>page.evaluate(id=>wushan.mods.status().apps.find(a=>a.id===id).session,id)
const tap=async key=>{
  const item=page.locator('#outing-bag button[data-bag="'+key+'"]:visible').last()
  await item.tap({timeout:9000})
}
async function step(n){
  await page.evaluate(n=>{
    while(n>0){wushan.renderSteps(Math.min(540,n));n-=540}
    wushan.renderSteps(0)
  },n)
  return (await state()).match
}
async function check(name,width,keys){
  await settleCapture(page)
  if(out)await cleanShot(page,join(out,name+'-'+width+'.png'))
  for(const key of keys){
    const visible=await page.locator('#outing-bag button[data-bag="'+key+'"]:visible').last().evaluate(b=>{
      const r=b.getBoundingClientRect(),el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return b.contains(el)&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
    })
    assert.ok(visible,name+' '+width+' '+key+' not reachable')
  }
  console.log(width,name,keys.join(' / '))
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
  await enterWorld(page,true)
  await settleCapture(page)
  await page.evaluate(id=>wushan.mods.install(id),id)
  for(const [width,height] of [[390,844],[740,360]]){
    await page.setViewportSize({width,height})
    await page.evaluate(id=>{wushan.renderSteps(0);wushan.mods.launch(id)},id)
    await page.waitForSelector('.wo-lobby .wo-chart image',{state:'attached'})
    await tap('brief')
    await tap('drop:south')
    await tap('back')
    assert.equal((await state()).drop.key,'south')
    await tap('start')
    let m=await step(90)
    assert.equal(m.phase,'flight')
    await check('boarding',width,['pause','map','jump'])
    await tap('pause')
    assert.equal((await state()).screen,'pause')
    await tap('back')
    assert.equal((await state()).screen,'play')
    await step(Math.floor(m.line.release*90)-96)
    await tap('jump')
    m=await step(260)
    assert.equal(m.phase,'fall')
    await check('fall',width,['pause','map','jump'])
    await tap('jump')
    m=await step(185)
    assert.equal(m.phase,'glide')
    assert.equal(m.descent.inflation,1)
    await check('glide',width,['pause','map'])
    await tap('map')
    assert.equal((await state()).screen,'map')
    await tap('back')
    assert.equal((await state()).screen,'play')
    for(let i=0;i<10&&m.phase==='glide';i++){
      m=await step(540)
    }
    assert.equal(m.phase,'play')
    await page.evaluate(()=>{for(let i=0;i<9;i++)wushan.renderSteps(6)})
    await wakeControls(page,true)
    await check('landed',width,['pause','map','pack','vehicle','heal','armor'])
    const loaded=(await state()).match
    const shoot=page.locator('#touch-buttons [data-action=activate]')
    await shoot.tap({timeout:6000})
    assert.equal((await step(36)).clip,loaded.clip-1,'tap did not fire')
    await wakeControls(page,true)
    const stick=await page.locator('#stick').boundingBox()
    assert.ok(stick)
    const cdp=await page.context().newCDPSession(page)
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    const point={id:1,x:stick.x+stick.width/2,y:stick.y+stick.height/2}
    await touch('touchStart',point)
    await touch('touchMove',{...point,y:point.y-stick.height*.36})
    const moved=await step(46)
    await touch('touchEnd')
    await cdp.detach()
    const distance=Math.hypot(moved.player.p[0]-loaded.player.p[0],moved.player.p[2]-loaded.player.p[2])
    assert.ok(distance>.1,'touch stick did not move')
    console.log(width,'fired, walked',distance.toFixed(2))
    await tap('pack')
    assert.equal((await state()).screen,'pack')
    await tap('back')
    await tap('pause')
    await tap('quit')
    await tap('abandon')
    assert.equal((await state()).screen,'report')
    await check('report',width,['campus','lobby'])
    await tap('campus')
    assert.equal(await page.locator('#outing-bag').count(),0)
  }
  assert.deepEqual(errors,[])
}catch(e){
  console.error('screen',await state().then(s=>s.screen).catch(()=>null))
  if(out)await cleanShot(page,join(out,'failure.png')).catch(()=>{})
  throw e
}finally{await browser.close()}
