// SPDX-License-Identifier: MIT
// QA_URL=http://127.0.0.1:4432/play.html QA_OUT=... node --import tsx scripts/qa/nearby.mjs
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {launch,enterWorld,cleanShot,wakeControls} from '../chrome.mjs'
import {visibleSheet} from './room-party.mjs'

const url=new URL(process.env.QA_URL??'http://127.0.0.1:4432/play.html')
assert.ok(url.protocol==='file:'||url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))
const out=resolve(process.env.QA_OUT??'local/qa-nearby')
mkdirSync(out,{recursive:true})
const browser=await launch()
const sizes=[],errors=[],network=[]
async function test(mobile){
  const screens=mobile?[[390,844],[320,568],[568,320],[844,390]]:[[1380,812],[1024,640]]
  const [[width,height]]=screens
  const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  p.on('websocket',s=>network.push(s.url()))
  const tap=async selector=>{
    const el=p.locator(selector+':visible').first()
    if(mobile)await el.tap()
    else await el.click()
  }
  const choose=k=>tap('#handset [data-action="'+k+'"]')
  const tab=i=>choose('activity-tab:'+i)
  const overlay=k=>p.waitForFunction(k=>wushan.overlay()===k,k)
  const focused=k=>p.waitForFunction(k=>document.activeElement.dataset.action===k,k)
  const snap=async name=>{
    if(!process.env.QA_SKIP_SHOTS)await cleanShot(p,out+'/'+name+'.jpg')
  }
  try{
    p.setDefaultTimeout(85000)
    await p.goto(url.href)
    await enterWorld(p,mobile)
    p.setDefaultTimeout(10500)
    if(mobile){await wakeControls(p,true);await tap('#quick [data-action=phone]')}
    else await p.keyboard.press('p')
    await choose('activities')
    await overlay('activities')
    await focused('solo')
    const names=await p.locator('#handset .phone-body [data-action]').evaluateAll(els=>els.map(e=>e.dataset.action))
    for(const key of ['solo','room','missions','travel:liuyi.kickoff','travel:sport.bird.4','start:story.downstairs',
      'start:errand.lunch','start:errand.reflection','start:freight.relay','start:town.round','start:outing.loop','start:roam.rest',
      'mark:kit.rack','mark:kit.camera','mark:liuyi.ball','mark:errand.supper'])assert.ok(names.includes(key),key)
    assert.equal(names.filter(k=>k==='select:arena.point.court').length,2)
    assert.ok(names.length>=28)
    for(const [width,height] of screens){
      await p.setViewportSize({width,height})
      for(const i of [0,1,2,3]){
        await tab(i)
        await p.waitForTimeout(330)
        const layout=await p.evaluate(i=>{
          const q=document.querySelector('#handset'),s=q.querySelector('.phone-body')
          const current=s.children[i],r=q.getBoundingClientRect()
          const hit=[...q.querySelectorAll('.activity-head button'),...current.querySelectorAll('button:enabled')].slice(0,8)
          const faults=hit.filter(b=>{
            const t=b.getBoundingClientRect()
            return t.width<39||t.height<39||!b.contains(document.elementFromPoint(t.x+t.width/2,t.y+t.height/2))||
              b.scrollWidth>b.clientWidth+1||t.x<-.5||t.y<-.5||t.right>innerWidth+.5||t.bottom>innerHeight+.5
          }).map(b=>b.dataset.action)
          const tab=q.querySelector('.wl-tabs [aria-pressed=true]')
          return {page:wushan.overlay(),at:s.dataset.section,tab:tab?.dataset.action,faults,scroll:s.scrollWidth-s.clientWidth,
            fits:r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5,
            first:current.querySelector('button:enabled')?.classList.contains('current')}
        },i)
        console.log(width,height,i,JSON.stringify(layout))
        assert.deepEqual(layout,{page:'activities',at:String(i),tab:'activity-tab:'+i,faults:[],scroll:0,fits:true,first:true})
        sizes.push({width,height,...layout})
        if(i<2||width===390)await snap(width+'-'+i)
      }
      await tab(0)
      await choose('solo')
      await p.locator('#wl-panel[data-page=games]').waitFor()
      await p.waitForTimeout(270)
      await visibleSheet(p)
      await snap(width+'-solo')
      await tap('[data-wl=back]')
      await overlay('activities')
      await focused('solo')
      await choose('room')
      await p.locator('#wl-panel[data-page=home]').waitFor()
      await p.waitForTimeout(270)
      await visibleSheet(p)
      await snap(width+'-room')
      if(mobile)await tap('[data-wl=back]')
      else await p.keyboard.press('Escape')
      await overlay('activities')
      await focused('room')
    }
    if(!mobile){
      await p.keyboard.press('ArrowRight')
      await focused('missions')
      await p.keyboard.press('Enter')
    }else await choose('missions')
    await overlay('missions')
    await choose('phone-back')
    await overlay('activities')
    await choose('phone-back')
    await overlay('home')
    await choose('missions')
    await choose('activities')
    await overlay('activities')
    await choose('solo')
    await tap('[data-wl=back]')
    await overlay('activities')
    await choose('phone-back')
    await overlay('missions')
    await choose('home')
    await overlay('home')
    assert.equal(await p.locator('#handset [data-action=github]').count()>0,true)
    assert.deepEqual(errors,[])
    assert.deepEqual(network,[])
  }catch(e){
    console.error(await p.evaluate(()=>[wushan.overlay(),document.activeElement.dataset.action,document.body.className]))
    await snap('failure')
    throw e
  }finally{await p.close()}
}
try{
  await test(true)
  await test(false)
  assert.equal(sizes.length,24)
}finally{
  writeFileSync(out+'/results.json',JSON.stringify({sizes,errors,network},null,2))
  await browser.close()
}
