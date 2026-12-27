// SPDX-License-Identifier: MIT
// Real controls and the public Mod API. No injection of preferences or actor state.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,cleanShot,wakeControls,settleCapture} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/quiet-apps'
mkdirSync(out,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||process.env.BASE)
url.searchParams.set('capture','1')
url.searchParams.set('flight','1')
url.searchParams.set('map','campus')
url.hash='district.qilin40.entry'
const browser=await launch()
async function check(touch){
  const label=touch?'touch':'desktop'
  const page=await browser.newPage({isMobile:touch,hasTouch:touch,locale:'zh-CN',viewport:touch?{width:390,height:844}:{width:1440,height:840}})
  page.setDefaultTimeout(16000)
  const errors=[],proof=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,250))})
  const shot=async name=>{
    await cleanShot(page,join(out,label+'-'+name+'.png'))
    proof.push({name,...await page.evaluate(()=>({
      guide:!document.querySelector('#hud').classList.contains('immersive'),
      goal:document.querySelector('#goal').textContent,
      activity:wushan.data().state.challenge?.id||null,
      page:document.querySelector('#handset')?.dataset.page,
      map:document.querySelector('#radar').getClientRects().length>0
    }))})
  }
  const press=async selector=>{
    const b=page.locator(selector+':visible').first()
    if(touch)await b.tap()
    else await b.click()
  }
  const app=(id,scope='#modal:not(.stowing)')=>press(scope+' [data-action="'+id+'"]')
  const action=id=>press('#outing-bag [data-bag="'+id+'"]')
  const step=(n=12)=>page.evaluate(n=>{wushan.renderSteps(n)},n)
  const closed=async()=>{
    await page.waitForFunction(()=>document.querySelector('#modal').hidden)
    await step()
  }
  const home=async()=>{
    if(touch){await wakeControls(page,true);await app('phone','#play')}
    else await page.keyboard.press('p')
    await page.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
    await page.locator('#handset[data-page="home"]').waitFor()
  }
  const settings=async(...ids)=>{
    await home();await app('settings')
    for(const id of ids)await app(id)
    await page.keyboard.press('p');await closed()
  }
  const quiet=async()=>{
    await step()
    assert.equal(await page.locator('#hud.immersive').count(),1)
    assert.equal(await page.locator('#goal>*,#keys kbd,#messages.show,#status .tow.aboard').count(),0)
  }
  const activity=()=>page.evaluate(()=>wushan.data().state.challenge?.id??null)
  const start=async()=>{
    await home();await app('activities');await app('start:air.twins');await closed()
    assert.equal(await activity(),'air.twins')
  }
  const card=async()=>{
    await home();await app('activities')
    const current=page.locator('#handset .activity-now')
    await current.waitFor()
    assert.match(await current.innerText(),/继续双腕试飞/)
    assert.match(await current.innerText(),/双手挂住，松索落地/)
    assert.equal(await current.locator('button').count(),2)
    assert.equal(await page.locator('#handset [data-action="start:air.twins"]').count(),0)
  }
  const load=async()=>{
    await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:90000})
    await step(26);await page.evaluate(()=>wushan.warm())
  }
  try{
    await page.goto(url.href,{waitUntil:'domcontentloaded'});await load()
    await page.evaluate(()=>wushan.mods.install('campus.tether'))
    await start();await quiet();await shot('aim')
    await card();await shot('activities')
    if(touch)assert.equal(await page.locator('#stick').evaluate(el=>getComputedStyle(el).opacity),'0')
    await app('dismiss','.activity-now');await closed()
    assert.equal(await activity(),'air.twins')
    await settings('interface')
    await page.locator('#goal button[data-action=cancel]').waitFor()
    assert.match(await page.locator('#goal').innerText(),/双手挂住，松索落地/)
    await shot('complete-hud')
    await settings('interface','minimap');await quiet()
    await page.locator('#radar').waitFor({state:'hidden'})
    await shot('clear')
    const keys=await page.locator('#quick button:visible').evaluateAll(nodes=>nodes.map(node=>{
      const box=node.getBoundingClientRect()
      return {action:node.dataset.action,left:box.x,width:box.width,right:box.right}
    }))
    console.log('Map off',keys)
    for(let k=0;k<keys.length;k++){
      assert(keys[k].width>=44&&keys[k].left>=0&&keys[k].right<=page.viewportSize().width)
      if(k)assert(keys[k].left+.1>=keys[k-1].right,'quick controls overlap')
    }
    await card();await app('cancel','.activity-now');await closed()
    assert.equal(await activity(),null)
    await start();await page.keyboard.press('x');await step()
    assert.equal(await activity(),null)
    await quiet()
    await page.reload({waitUntil:'domcontentloaded'});await load()
    await quiet()
    await page.locator('#radar').waitFor({state:'hidden'})
    await page.evaluate(()=>wushan.mods.install('wushan.breakout'))
    const breakout=async()=>{
      await page.evaluate(()=>wushan.mods.launch('wushan.breakout'))
      await action('start');await step(60);await settleCapture(page)
      await page.locator('.wo-flight[data-phase=flight]').waitFor()
    }
    await breakout()
    const map=page.locator('.wo-mini')
    assert.equal(await map.locator('.wo-map').count(),0)
    assert.equal(await map.locator('svg').count(),1)
    const box=await map.boundingBox()
    assert(box.width>=44&&box.height>=44)
    await shot('flight')
    await action('map')
    await page.waitForFunction(()=>wushan.mods.status().apps.find(a=>a.id==='wushan.breakout')?.session?.screen==='map')
    await shot('route')
    await action('back')
    await action('pause')
    await page.locator('.wo-help').waitFor()
    assert.match(await page.locator('.wo-help').innerText(),/滑翔/)
    await action('back')
    await page.evaluate(()=>wushan.mods.stop())
    await step();await settleCapture(page)
    assert.equal(await page.evaluate(()=>wushan.mods.status().running),null)
    await settings('minimap','interface')
    await breakout()
    await page.locator('.wo-mini .wo-map').waitFor()
    assert.equal(await page.locator('.wo-hud.immersive').count(),0)
    await page.locator('.wo-phase strong:visible').waitFor()
    await shot('flight-guide')
    await page.evaluate(()=>wushan.mods.stop())
    await step();await settleCapture(page);await settings('interface')
    await quiet()
    await page.locator('#radar').waitFor()
    assert.deepEqual(errors,[])
    console.log(label,'phone goals, two ways out, saved HUD, on-demand and guided map passed')
  }catch(error){
    await shot('failure').catch(()=>{})
    console.error(label,errors,await activity().catch(()=>null))
    throw error
  }finally{
    writeFileSync(join(out,label+'.json'),JSON.stringify({proof,errors},null,2))
    await page.close()
  }
}
try{if(!process.argv.includes('--touch'))await check(false);await check(true)}finally{await browser.close()}
