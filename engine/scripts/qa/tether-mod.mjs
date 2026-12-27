// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/play.html node scripts/qa/tether-mod.mjs
// Check visible controls before clicking them. Playwright scrolls clipped
// buttons into view on tap, which would otherwise hide a layout regression.
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/play.html')
url.hash='district.qilin40.entry'
url.searchParams.set('map','campus')
url.searchParams.set('movement','1')
url.searchParams.set('capture','')
const out=process.env.QA_OUT
if(out)mkdirSync(out,{recursive:true})
const chrome=await launch()
const id='campus.tether'
async function run(mobile){
  const sizes=mobile?[[390,844],[320,568],[568,320],[844,390]]:[[1440,840]]
  const [width,height]=sizes[0]
  const p=await chrome.newPage({viewport:{width,height},locale:'zh-CN',isMobile:mobile,hasTouch:mobile})
  const status=()=>p.evaluate(id=>wushan.mods.status().apps.find(a=>a.id===id),id)
  const step=n=>p.evaluate(n=>{wushan.renderSteps(n)},n)
  const act=async(name,scope='#modal:not(.stowing)')=>{
    const button=p.locator(scope+' [data-action="'+name+'"]:visible').first()
    if(mobile)await button.tap()
    else await button.click()
  }
  const phone=async()=>{
    if(mobile){await wakeControls(p,true);await act('phone','#play')}
    else await p.keyboard.press('p')
    await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  }
  const ready=()=>p.waitForSelector('#handset[data-page=powers] .wear:enabled')
  const issues=[],downloads=[],clipped=[]
  p.on('pageerror',e=>issues.push(e.message))
  p.on('request',r=>{if(r.url().includes('/mod-tether.'))downloads.push(r.url())})
  p.setDefaultTimeout(15000)
  const check=async(enabled)=>{
    await ready()
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(320)
      await step(0)
      const {keys,edge,hidden,overflow}=await p.evaluate(()=>{
        const body=document.querySelector('#handset .phone-body')
        const box=body.getBoundingClientRect(),buttons=[...body.querySelectorAll('.dresser button')]
        const hidden=buttons.filter(b=>{
          const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
          return hit?.closest('button')!==b||r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1
        })
        return {keys:buttons.map(b=>b.dataset.action),edge:Math.round(box.bottom-buttons.at(-1).getBoundingClientRect().bottom),
          hidden:hidden.map(b=>b.dataset.action),overflow:body.scrollWidth-body.clientWidth}
      })
      for(const key of [enabled?'equip-line':'mods-detail:'+id,'weave-kit','wear','equip-mask'])assert(keys.includes(key),key)
      console.log({enabled,width,height,edge,hidden,overflow})
      if(hidden.length||overflow>1)clipped.push({enabled,width,height,edge,hidden,overflow})
      if(out)await cleanShot(p,join(out,width+'x'+height+(enabled?'-installed':'-initial')+'.png'))
    }
  }
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:100000})
    await step(25);await p.evaluate(()=>wushan.warm())
    assert.equal((await status()).installed,false)
    await phone();await act('library');await act('powers')
    await check(false)
    assert.equal(downloads.length,0)
    await act('mods-detail:'+id);await act('mods-install:'+id)
    await p.waitForSelector('[data-action="mods-launch:'+id+'"]:enabled')
    assert.equal((await status()).active,true)
    assert.equal(downloads.length,1)
    await act('phone-back');await ready();await act('weave-kit')
    await check(true)
    await act('wear')
    await p.waitForFunction(()=>document.querySelector('#modal').hidden)
    await step(35)
    assert((await status()).session.equipped)
    if(mobile)assert.equal(await p.locator('[data-hold^="tether"]:visible').count(),2)
    const outfit=await p.evaluate(()=>wushan.data().state.appearance)
    await p.evaluate(id=>wushan.mods.disable(id),id)
    await step(12)
    assert.equal((await status()).active,false)
    assert.equal(await p.evaluate(()=>wushan.actor().appearance.reel),false)
    assert.deepEqual(await p.evaluate(()=>wushan.data().state.appearance),outfit)
    assert.equal(await p.locator('[data-hold^="tether"]:visible').count(),0)
    await p.evaluate(id=>wushan.mods.enable(id),id)
    await step(12)
    assert((await status()).session.equipped)
    assert.equal(downloads.length,1)
    await p.evaluate(id=>wushan.mods.uninstall(id),id)
    assert.equal((await status()).installed,false)
    assert.deepEqual(issues,[])
    assert.deepEqual(clipped,[])
    console.log('PASS',mobile?'touch':'desktop',downloads.length)
  }finally{await p.close()}
}
try{await run(true);await run(false)}finally{await chrome.close()}
