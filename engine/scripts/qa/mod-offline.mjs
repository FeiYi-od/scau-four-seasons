// SPDX-License-Identifier: MIT
// Use a clean browser profile and real file choosers. Disconnect before
// opening the HTML. No server, app registry or hosted package is needed.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,statSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {launch,enterWorld,rejectedDraw} from '../chrome.mjs'

const base=new URL(process.env.BASE??pathToFileURL(resolve('dist/worlds/campus/五山引擎.html')).href)
assert.equal(base.protocol,'file:','BASE must point to the standalone file')
const apps=resolve(process.env.APPS_DIR??join(dirname(fileURLToPath(base)),'apps'))
const out=process.env.QA_OUT??process.env.WUSHAN_SCRATCH
const bag='campus.bag',outing='wushan.breakout',convoy='campus.convoy',tether='campus.tether'
const file=id=>join(apps,id+'.wsmod')
const report={ok:false,checks:[],requests:[],errors:[]}
const browser=await launch()
try{
  const ctx=await browser.newContext({viewport:{width:1320,height:800},locale:'zh-CN',reducedMotion:'reduce',serviceWorkers:'block',offline:true})
  const page=await ctx.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',msg=>{const error=rejectedDraw(msg.text());if(error)report.errors.push(error)})
  page.on('websocket',s=>report.requests.push(s.url()))
  ctx.on('request',req=>{
    const url=req.url()
    if(/^(?:https?|wss?|ftp):/i.test(url))report.requests.push(url)
    if(url.startsWith('file:')&&!req.isNavigationRequest())report.requests.push('file:'+url.split('/').pop())
  })
  const status=()=>page.evaluate(()=>wushan.mods.status())
  const row=(state,id)=>state.apps.find(a=>a.id===id)
  const control=action=>page.locator('#handset button[data-action="'+action+'"]:visible').first()
  const press=action=>control(action).click()
  const open=async()=>{
    await page.keyboard.press('p')
    await press('mods')
    await page.locator('#handset .mod-list').waitFor()
  }
  async function boot(){
    await page.waitForFunction(()=>window.wushan?.mods&&!document.querySelector('#boot'),null,{timeout:150000})
    await enterWorld(page,false)
    assert(await page.evaluate(()=>!!window.__packed&&!navigator.onLine))
    assert.deepEqual(report.requests,[])
    await open()
    return status()
  }
  async function choose(id,selection,expectedError){
    const target=control('mods-install:'+id)
    assert.equal((await target.innerText()).trim(),'导入')
    const [dialog]=await Promise.all([page.waitForEvent('filechooser'),target.click()])
    assert.equal(await dialog.element().getAttribute('accept'),'.wsmod')
    await dialog.setFiles(selection)
    if(expectedError){
      await page.locator('.mod-feedback p').filter({hasText:expectedError}).waitFor()
      const state=await status()
      assert.match(state.error,expectedError)
      assert.equal(state.storageBytes,0)
      assert(state.apps.every(a=>!a.installed&&!a.active))
      report.checks.push({rejected:state.error})
    }else{
      await control('mods-launch:'+id).waitFor()
      const state=await status()
      assert.equal(state.error,'')
      assert(row(state,id).active)
      report.checks.push({installed:id,storageBytes:state.storageBytes})
    }
  }
  async function remove(id){
    await press('mods-detail:'+id)
    await press('mods-remove:'+id)
    await press('mods-uninstall:'+id)
    await control('mods-install:'+id).waitFor()
    const state=await status()
    assert(!row(state,id).installed&&!row(state,id).active)
    assert.equal(state.error,'')
    report.checks.push({removed:id,storageBytes:state.storageBytes})
    await press('phone-back')
    return state
  }

  base.hash='arena'
  await page.goto(base.href,{waitUntil:'domcontentloaded',timeout:150000})
  const initial=await boot()
  assert.equal(initial.storageBytes,0)
  assert(initial.apps.every(a=>!a.installed&&!a.active))
  const ids=initial.apps.map(row=>row.id).filter(id=>id!==bag)
  for(const id of [bag,...ids])assert.equal(statSync(file(id)).size,row(initial,id).downloadBytes)
  await press('mods-detail:'+bag)
  await choose(bag,file(tether),/campus\.bag\.wsmod/)
  // Exercise the approved digest independently of the extension and length.
  const damaged=readFileSync(file(bag))
  damaged[damaged.length-16]^=1
  await choose(bag,{name:bag+'.wsmod',mimeType:'application/octet-stream',buffer:damaged},/校验/)
  await choose(bag,file(bag))
  const first=await status(),shared=row(first,bag).shared
  assert.equal(shared.length,1)
  assert(shared[0].installed&&shared[0].id==='wushan.inventory')
  assert.equal(first.storageBytes,statSync(file(bag)).size)
  assert.equal(row(first,outing).downloadBytes,row(first,outing).bytes)
  await press('mods-launch:'+bag)
  await page.locator('#campus-bag .bag-window').waitFor()
  assert.equal(row(await status(),bag).session.everyday.stashes.length,19)
  await page.locator('#campus-bag [data-bag="close"]').click()
  await open()
  for(const id of ids)await choose(id,file(id))
  const all=await status()
  assert.equal(all.storageBytes,ids.reduce((sum,id)=>sum+row(all,id).bytes,first.storageBytes))
  assert.equal(await page.locator('style[data-owner="wushan.inventory"]').count(),1)
  await press('mods-detail:'+bag)
  await press('mods-disable:'+bag)
  await control('mods-enable:'+bag).waitFor()
  assert.equal(await page.locator('#campus-bag').count(),0)
  await page.reload({waitUntil:'domcontentloaded',timeout:150000})
  const restored=await boot()
  assert.equal(restored.storageBytes,all.storageBytes)
  assert(row(restored,bag).installed&&!row(restored,bag).enabled&&!row(restored,bag).active)
  assert(ids.every(id=>row(restored,id).active))
  report.checks.push({restored:true,sharedBytes:shared[0].bytes})
  for(const id of ids)if(id!==outing)await remove(id)
  const last=await remove(outing)
  assert.equal(last.storageBytes,first.storageBytes)
  assert(row(last,bag).shared[0].installed)
  await press('mods-enable:'+bag)
  await control('mods-launch:'+bag).waitFor()
  assert(row(await status(),bag).active)
  const empty=await remove(bag)
  assert.equal(empty.storageBytes,0)
  assert(empty.apps.every(a=>!a.installed&&!a.active))
  assert.equal(await page.locator('#campus-bag,style[data-owner="wushan.inventory"],style[data-owner="campus.bag"]').count(),0)
  await ctx.close()
  assert.deepEqual(report.requests,[])
  assert.deepEqual(report.errors,[])
  report.ok=true
  console.log(JSON.stringify(report))
}catch(error){
  report.errors.push(String(error))
  console.error(JSON.stringify(report))
  throw error
}finally{
  await browser.close()
  if(out){
    mkdirSync(out,{recursive:true})
    writeFileSync(join(out,'mod-offline.json'),JSON.stringify(report,null,2))
  }
}
