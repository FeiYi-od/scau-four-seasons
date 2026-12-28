// SPDX-License-Identifier: MIT
// BASE=http://127.0.0.1:4396/play.html QA_OUT=... node scripts/qa/phone-links.mjs
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {launch,cleanShot,rejectedDraw} from '../chrome.mjs'

const url=new URL(process.env.BASE??'http://127.0.0.1:4396/play.html')
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.protocol==='http:')
const root=process.env.QA_OUT??'local/phone-links'
const browser=await launch()
const faults=[],checks=[]
mkdirSync(root,{recursive:true})
async function check(hash,name,mobile){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:850},locale:'zh-CN',
    deviceScaleFactor:1,hasTouch:mobile,isMobile:mobile})
  const downloads=[]
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{const issue=rejectedDraw(m.text());if(issue)faults.push(issue)})
  page.on('request',r=>{if(r.url().includes('/campus/mod-'))downloads.push(r.url().split('/').pop())})
  const cmd=async(action,scope='#handset')=>{
    const target=page.locator(scope+' [data-action="'+action+'"]:visible').first()
    if(mobile)await target.tap({timeout:8000})
    else await target.click({timeout:8000})
  }
  const shown=async n=>{
    await page.locator('#modal:not([inert]):not([hidden]) #handset[data-page="'+n+'"]').waitFor({timeout:15000})
    await page.waitForTimeout(330)
  }
  const shot=n=>cleanShot(page,join(root,n+'.png'))
  const body=page.locator('#handset .phone-body')
  const github=async from=>{
    const pos=await body.evaluate(el=>el.scrollTop)
    const target=page.locator('.phone-head .mod-contribute')
    const box=await target.boundingBox()
    assert(box?.width>=43&&box?.height>=37)
    await cmd('github','.phone-head')
    await shown('github')
    const items=await page.locator('.project-app a').evaluateAll(list=>list.map(a=>a.href))
    assert.equal(items.length,5)
    assert.equal(items[0],'https://github.com/KevinYoung-Kw/scau-wushan')
    assert(items.every(url=>url.startsWith(items[0])))
    await cmd('phone-back','.phone-head')
    await shown(from)
    assert.equal(await body.evaluate(el=>el.scrollTop),pos)
  }
  try{
    url.hash=hash
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.wushan?.mods&&!document.querySelector('#boot'))
    await shown(name)
    assert.deepEqual(downloads,[])
    const status=await page.evaluate(()=>wushan.mods.status())
    assert.equal(status.running,null)
    assert.equal(status.storageBytes,0)
    if(name==='modInfo'){
      const id=hash.slice(5)
      assert.equal(await page.locator('.mod-info header b').innerText(),status.apps.find(a=>a.id===id).title)
      await shot('detail-'+id)
      await github(name)
      await cmd('phone-back','.phone-head')
      await shown('mods')
      await shot('discovery')
      await github('mods')
      await cmd('mods-mine')
      await shown('mods')
      await github('mods')
      assert.equal(await page.locator('[data-action="mods-mine"]').getAttribute('aria-pressed'),'true')
      await cmd('mods-all')
      await page.setViewportSize({width:568,height:320})
      await page.waitForTimeout(430)
      await body.evaluate(el=>{el.scrollTop=el.scrollHeight})
      const scroll=await body.evaluate(el=>el.scrollTop)
      assert(scroll>35)
      await github('mods')
      await cmd('mods-detail:campus.bag')
      await shown('modInfo')
      await shot('compact-detail')
      await cmd('phone-back','.phone-head')
      await shown('mods')
      assert.equal(await body.evaluate(el=>el.scrollTop),scroll)
      assert.deepEqual(downloads,[])
      await cmd('mods-install:'+id)
      await page.waitForFunction(key=>wushan.mods.status().apps.find(a=>a.id===key)?.active,id)
      assert.equal(downloads.length,1+status.apps.find(a=>a.id===id).shared.length)
    }else if(name==='home'){
      await shot('phone-link')
      await cmd('github','.springboard')
      await shown('github')
      await cmd('home','.phone-head')
      await shown('home')
    }else{
      if(name==='missions'||name==='saves'){
        assert.equal(await page.locator('#modal.field').count(),1)
        assert.equal(await page.evaluate(()=>localStorage.getItem('wushan.save.campus')),null)
        assert.equal(await page.evaluate(()=>wushan.missions().items.length),0)
      }
      await cmd('home','.phone-head')
      await shown('home')
    }
    checks.push({hash,name,mobile,downloads})
  }catch(e){
    await shot('failure')
    throw e
  }finally{await page.close()}
}
try{
  await check('apps/wushan.breakout','modInfo',true)
  await check('phone','home',false)
  await check('wallpapers','wallpapers',true)
  await check('github','github',false)
  await check('missions','missions',true)
  await check('saves','saves',false)
  await check('apps/campus.bag:launch','mods',true)
  assert.deepEqual(faults,[])
  console.log('手机入口、应用详情、GitHub 返回、按需下载通过',checks.length)
}finally{
  writeFileSync(join(root,'checks.json'),JSON.stringify({checks,faults},null,2))
  await browser.close()
}
