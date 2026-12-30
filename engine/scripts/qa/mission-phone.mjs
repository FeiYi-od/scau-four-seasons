// SPDX-License-Identifier: MIT
// Play the public entry and choose/stop/restart a route. The existing mark
// is the only injected setup. Neither tracking nor inspection moves bodies.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {cleanShot,launch,settleCapture,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/worlds/campus/')
url.searchParams.set('capture','')
url.searchParams.set('manualPhone','')
url.hash='supper'
const dir=process.env.QA_OUT||'local/mission-phone',mobile=!!process.env.MOBILE
const sizes=mobile?[[390,844],[844,390],[320,568],[568,320]]:[[1488,837],[1130,660]]
const b=await launch(),shots=[],errors=[],id='errand.lunch',mark='district.qilin37.entry'
mkdirSync(dir,{recursive:true})
try{
  const page=await b.newPage({viewport:{width:sizes[0][0],height:sizes[0][1]},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.setDefaultTimeout(11000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,190)+' '+msg.location().url.slice(0,180))})
  const step=(n=8)=>page.evaluate(n=>window.wushan.renderSteps(n).tick,n)
  async function wait(n=10){for(let i=0;i<n;i++)await step(8)}
  const command=async cmd=>{await page.evaluate(c=>window.wushan.command(c),cmd);await step(4)}
  const state=()=>page.evaluate(()=>{
    const w=window.wushan,s=w.data().state,a=s.actor,m=w.missions()
    const q=document.querySelector('#handset'),o=q.getBoundingClientRect(),p=document.querySelector('.phone-body')
    const r=document.querySelector('#stick')?.getBoundingClientRect()
    const overlap=!!(r&&r.width&&o.width&&r.right>o.left&&r.left<o.right&&r.top<o.bottom&&r.bottom>o.top)
    return {tick:s.tick,items:m.items.map(i=>[i.id,i.stage,i.goal]),target:m.target,tracked:m.tracking,personal:m.personal,
      chosen:a.destination,held:a.held,at:a.p,overlay:w.overlay(),width:o.width,height:o.height,
      field:!!q.closest('#modal.field'),onscreen:o.left>=0&&o.top>=0&&o.right<=innerWidth+1&&o.bottom<=innerHeight+1,
      overlap,overflow:p?p.scrollWidth-p.clientWidth:0,guide:document.querySelector('#guide')?.innerText}
  })
  const shot=async name=>{
    await settleCapture(page)
    const s=await state()
    console.log(name,JSON.stringify(s))
    await cleanShot(page,dir+'/'+name+'.png')
    shots.push({name,...s})
    if(s.overlay&&s.overlay!=='map'){
      assert.ok(!s.overlap,'game stick covers phone')
      assert.ok(s.overflow<=1,'overflow '+s.overflow)
    }
    return s
  }
  const click=async(sel,root='#handset')=>{
    const el=page.locator(root+' [data-action="'+sel+'"]:visible').first()
    await el.scrollIntoViewIfNeeded()
    if(mobile)await el.tap()
    else await el.click()
    await step()
  }
  const phone=async()=>{
    if(mobile){await wakeControls(page,true);await click('phone','#quick')}
    else await page.keyboard.press('p')
    await wait()
  }
  await page.addInitScript(()=>{
    window.heard=[]
    window.addEventListener('wushan:subtitle',e=>window.heard.push(e.detail))
  })
  await page.goto(url.href,{timeout:90000})
  await page.waitForFunction(()=>!!window.wushan?.renderSteps,null,{timeout:95000})
  await wait()
  await command({type:'mark',id:mark})
  await shot('01-invite')
  assert.equal((await state()).items.length,0)
  const first=await page.evaluate(()=>wushan.subtitle())
  assert.equal(first.speakerId,'town.ning')
  assert.equal(first.text,await page.locator('#community .exchange p').innerText())
  await click('accept','#community .exchange')
  await wait()
  const accepted=await shot('02-in-hand')
  assert.equal(accepted.chosen,mark);assert.equal(accepted.held,'errand.supper')
  assert.deepEqual(accepted.items.map(r=>r[0]),[id]);assert(!accepted.tracked)
  await phone()
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});await page.waitForTimeout(110);await step(18)
    const home=await shot(width+'-home')
    await click('missions','.launcher-grid')
    await wait(3)
    const tasks=await shot(width+'-tasks')
    assert.equal(tasks.overlay,'missions');assert.equal(home.overlay,'home')
    assert(!home.field&&tasks.field&&tasks.onscreen)
    assert(tasks.width>0&&tasks.height>0&&tasks.height<height*.94)
    assert(tasks.width<=width-24&&tasks.width<=(width>height?width*.55:width))
    assert.equal(await page.locator('#handset .current').innerText(),tasks.items[0][2])
    await click('home')
  }
  await page.setViewportSize({width:sizes[0][0],height:sizes[0][1]})
  await page.waitForTimeout(150)
  await click('missions','.suggest')
  await click('track:'+id)
  await wait()
  const active=await shot('03-tracking')
  assert.equal(active.target,'town.he');assert.equal(active.tracked,id);assert.equal(active.chosen,mark)
  assert(Math.hypot(active.at[0]-accepted.at[0],active.at[2]-accepted.at[2])<.06)
  assert(await page.locator('#guide.mission-route').count())
  await phone()
  await click('missions','.launcher-grid')
  await shot('04-tracked')
  await click('select:town.he')
  await wait()
  const map=await shot('05-route')
  assert.equal(map.overlay,'map')
  assert.equal(await page.locator('#world-map .map-task').count(),1)
  await click('untrack','#world-map')
  await wait()
  const personal=await shot('06-normal')
  assert.equal(personal.target,mark);assert(!personal.tracked);assert.equal(personal.items.length,1)
  await phone();await click('missions','.launcher-grid');await click('track:'+id)
  await wait()
  // Explicit fast travel is a different button, never a side effect of Track.
  await phone();await click('activities','.launcher-grid');await click('start:'+id)
  await wait(12)
  assert.equal((await state()).chosen,mark)
  await shot('07-gym')
  await command({type:'use'})
  await step(100)
  const delivered=await shot('08-delivered')
  assert.equal(delivered.items.length,0)
  assert.equal(delivered.target,mark)
  assert(!delivered.tracked)
  await step(205)
  await phone();await click('missions','.launcher-grid')
  assert.equal((await shot('09-journal')).items.length,0)
  const lead=await page.evaluate(()=>wushan.missions().leads[0])
  assert.equal(lead?.at,'story.alley')
  assert.equal(await page.evaluate(()=>wushan.subtitle()),null)
  await click('select:'+lead.at)
  await wait()
  const peek=await shot('10-lead')
  assert.equal(peek.overlay,'map')
  assert.equal(peek.personal,mark)
  assert.equal(peek.target,mark)
  assert.equal(peek.tracked,null)
  assert(Math.hypot(peek.at[0]-delivered.at[0],peek.at[2]-delivered.at[2])<.06)
  const heard=await page.evaluate(()=>window.heard.filter(Boolean))
  writeFileSync(dir+'/subtitles.json',JSON.stringify(heard,null,2))
  assert.equal(heard.filter(v=>v.clip===first.clip).length,1)
  assert(heard.some(v=>v.speakerId==='town.he'&&v.channel==='errand'))
  assert(heard.every(v=>v.text&&!v.text.includes('按 E')&&!v.text.includes('跟踪任务')))
  assert.deepEqual(errors,[])
}finally{
  writeFileSync(dir+'/report.json',JSON.stringify({shots,errors},null,2))
  await b.close()
}
