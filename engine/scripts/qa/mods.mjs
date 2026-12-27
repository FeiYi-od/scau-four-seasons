// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,enterWorld,wakeControls,cleanShot,rejectedDraw} from '../chrome.mjs'

const browser=await launch(),root=process.env.QA_OUT??'local/mods-qa'
const url=process.env.BASE??'http://127.0.0.1:4187/play.html'
const failures=[],checks=[]
mkdirSync(root,{recursive:true})
const name='campus.convoy'
async function check(touch){
  const prefix=touch?'touch':'desktop'
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1440,height:900},
    hasTouch:touch,isMobile:touch,locale:'zh-CN'})
  const requests=[]
  page.setDefaultTimeout(90000)
  page.on('request',r=>{if(r.url().includes('campus/mod-'))requests.push(r.url().split('/').at(-1))})
  page.on('pageerror',e=>{console.error(e.message);failures.push(e.message)})
  page.on('console',msg=>{const issue=rejectedDraw(msg.text());if(issue)failures.push(issue)})
  const status=()=>page.evaluate(()=>wushan.mods.status())
  const match=async id=>(await status()).apps.find(row=>row.id===id)
  const settle=()=>page.waitForFunction(()=>!wushan.mods.status().job)
  const press=async action=>{
    const target=page.locator('button[data-action="'+action+'"]:visible').first()
    if(touch)await target.tap({timeout:9500})
    else await target.click({timeout:9500})
    await settle()
  }
  async function shot(part){
    console.log(prefix,part)
    await cleanShot(page,root+'/'+prefix+'-'+part+'.png')
    const info=await page.evaluate(()=>{
      const body=document.querySelector('#handset .phone-body')
      const bounds=document.querySelector('#handset').getBoundingClientRect()
      const inner=body.scrollWidth-body.clientWidth
      return {width:innerWidth,height:innerHeight,overflow:inner,bounds:bounds.toJSON(),page:wushan.overlay()}
    })
    checks.push({part,prefix,...info})
    assert.ok(info.overflow<3,JSON.stringify(info))
    assert.ok(info.bounds.left>=-1&&info.bounds.right<=info.width+1&&info.bounds.top>=-1&&info.bounds.bottom<=info.height+1,JSON.stringify(info))
  }
  try{
    await page.goto(url+'#clean.start',{waitUntil:'domcontentloaded'})
    await enterWorld(page,touch)
    await page.waitForFunction(()=>!!wushan.mods)
    const initial=await status()
    assert.equal(initial.storageBytes,0)
    assert.ok(initial.apps.every(a=>!a.installed&&!a.active))
    if(touch){await wakeControls(page,true);await press('phone')}else await page.keyboard.press('p')
    await page.locator('#handset[data-page=home]').waitFor()
    await page.waitForTimeout(790)
    await shot('home')
    const grid=await page.evaluate(()=>[...document.querySelectorAll('.launcher-grid .app-tile')].map(b=>{
      const r=b.getBoundingClientRect(),a=b.querySelector('span').getBoundingClientRect()
      return {id:b.dataset.action,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b,
        overflow:a.width-r.width}
    }))
    assert(grid.some(b=>b.id==='github')&&grid.some(b=>b.id==='mods')&&grid.every(b=>b.hit&&b.overflow<=1),JSON.stringify(grid))
    await press('github')
    await page.locator('#handset[data-page=github]').waitFor()
    assert.equal(await page.locator('.project-app a').first().getAttribute('href'),'https://github.com/KevinYoung-Kw/scau-wushan')
    await shot('github')
    await press('home')
    await press('mods');await shot('discover')
    assert.equal(requests.length,0)
    await press('mods-detail:'+name);await shot('detail')
    if(!touch){
      await page.route('**/campus/mod-convoy.*.gz',async route=>{
        const response=await route.fetch(),bytes=await response.body()
        bytes[31]^=1
        await route.fulfill({response,body:bytes})
      },{times:1})
      await press('mods-install:'+name)
      assert.match((await status()).error,/校验/)
      assert.equal((await status()).storageBytes,0)
    }
    await press('mods-install:'+name)
    assert.ok((await match(name)).active,(await status()).error)
    await shot('enabled')
    await press('mods-disable:'+name)
    assert.equal((await match(name)).active,false)
    await press('mods-enable:'+name)
    assert.equal((await match(name)).active,true)
    await press('phone-back')
    await press('mods-mine')
    await shot('installed')
    const loaded=requests.length
    await page.reload({waitUntil:'domcontentloaded'});await enterWorld(page,touch)
    assert.equal((await match(name)).active,true)
    assert.equal(requests.length,loaded)
    if(touch){
      await page.setViewportSize({width:844,height:390})
      await wakeControls(page,true);await press('phone')
    }else await page.keyboard.press('p')
    await press('mods');await shot(touch?'landscape':'restored')
    await press('mods-detail:'+name)
    await press('mods-remove:'+name);await shot('remove')
    assert.equal(await page.locator('#handset .phone-body').evaluate(b=>b.scrollTop),0)
    await press('mods-keep')
    assert.ok((await match(name)).active)
    await press('mods-remove:'+name)
    await press('mods-uninstall:'+name)
    assert.equal((await status()).storageBytes,0)
    if(!touch){
      await page.evaluate(async()=>{
        const api=wushan.mods
        await api.install('wushan.breakout');await api.install('campus.bag')
        await api.disable('campus.bag');await api.uninstall('wushan.breakout')
      })
      assert.equal(requests.filter(x=>x.startsWith('mod-inventory.')).length,1)
      assert.equal((await match('campus.bag')).shared[0].installed,true)
      await page.evaluate(()=>wushan.mods.uninstall('campus.bag'))
      assert.equal((await status()).storageBytes,0)
    }
    await page.reload({waitUntil:'domcontentloaded'});await enterWorld(page,touch)
    assert.deepEqual(await status(),initial)
    checks.push({prefix,requests})
  }catch(error){
    await cleanShot(page,root+'/'+prefix+'-failure.png').catch(()=>{})
    console.error(await status().catch(()=>null))
    throw error
  }finally{await page.close()}
}
try{
  if(!process.env.DIRECT_ONLY){await check(false);await check(true)}
  for(const [width,height] of [[320,568],[568,320]]){
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:'zh-CN'})
    const p=await ctx.newPage(),requests=[]
    p.on('pageerror',e=>failures.push(e.message))
    p.on('request',r=>{if(r.url().includes('/campus/mod-'))requests.push(r.url())})
    p.setDefaultTimeout(90000)
    try{
      await p.goto(url+'#apps',{waitUntil:'domcontentloaded'})
      await enterWorld(p,true)
      await p.locator('#handset[data-page=mods]').waitFor()
      await p.waitForTimeout(680)
      await cleanShot(p,root+'/direct-'+width+'.png')
      assert.deepEqual(requests,[])
      await p.locator('.phone-head button[data-action=home]').tap()
      await p.locator('#handset[data-page=home]').waitFor()
      await p.waitForTimeout(420)
      const state=await p.evaluate(()=>{
        const body=document.querySelector('#handset .phone-body')
        const tiles=[...body.querySelectorAll('.app-tile')]
        const names=tiles.map(b=>b.dataset.action)
        const missed=tiles.filter(b=>{
          const r=b.getBoundingClientRect()
          return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==b
        }).map(b=>b.dataset.action)
        return {names,missed,excess:body.scrollWidth-body.clientWidth}
      })
      await cleanShot(p,root+'/home-'+width+'.png')
      checks.push({width,height,...state})
      assert.ok(state.names.includes('github')&&state.names.includes('mods')&&!state.missed.length&&state.excess<2,JSON.stringify(state))
    }finally{await ctx.close()}
  }
  assert.deepEqual(failures,[])
  writeFileSync(root+'/checks.json',JSON.stringify({ok:true,checks,failures},null,2))
}finally{await browser.close()}
