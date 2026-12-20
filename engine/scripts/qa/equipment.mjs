// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const mobile=process.env.MOBILE==='1'
const dir=(process.env.QA_OUT||'local/device')+'/'+(mobile?'touch':'desktop')
const url=process.env.WUSHAN_URL||'http://127.0.0.1:4197/'
mkdirSync(dir,{recursive:true})
const browser=await launch()
const vp=mobile?{width:390,height:844}:{width:1472,height:828}
const ctx=await browser.newContext({viewport:vp,deviceScaleFactor:mobile?1.7:1,locale:'zh-CN',hasTouch:mobile,isMobile:mobile})
const p=await ctx.newPage(),errors=[],checks=[]
p.setDefaultTimeout(20000)
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,250));console.error(m.text().slice(0,200))}})
const click=async k=>{
  const button=p.locator('[data-action="'+k+'"]:visible').first()
  if(mobile){await wakeControls(p,true);await button.tap()}
  else await button.click()
}
const wait=async(fn,arg,t=18000)=>p.waitForFunction(fn,arg,{timeout:t})
const expose=async label=>{
  await cleanShot(p,dir+'/'+label+'.png')
  const snapshot=await p.evaluate(()=>{
    const w=window.wushan,a=w.actor(),now=w.data().state
    return {at:now.tick,hour:now.hour,place:w.overlay(),held:now.actor.held,device:a.device,model:a.appearance,
      tools:w.equipment().map(q=>({id:q.id,uses:q.uses,remaining:q.remaining,lift:q.lift,zoom:q.zoom,position:q.p})),
      fps:w.metrics().timing?.fps,eye:!document.querySelector('#lens').hidden}
  })
  checks.push({label,...snapshot});console.log(label,snapshot.held,snapshot.device?.lift,snapshot.tools.map(t=>[t.id,t.uses,t.remaining].join(':')).join(' '))
}
const app=async(first=false)=>{
  if(mobile){await wakeControls(p,true);await click('phone')}else await p.keyboard.press('p')
  await wait(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  if(first)await expose('00-home')
  await click('gear')
  await wait(()=>!!document.querySelector('[data-kit="kit.toy"]')?.width)
}
const equip=async id=>{
  await click('equip:'+id)
  await wait(id=>window.wushan.data().state.actor.held===id&&document.querySelector('#modal').hidden,id)
  await p.waitForTimeout(455)
}
const play=async(k,code)=>mobile?click(k):p.keyboard.press(code)
const aim=async on=>mobile?click('aim'):on?p.keyboard.down('q'):p.keyboard.up('q')
try{
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:105000})
  await wait(()=>!!window.wushan?.equipment&&!document.getElementById('boot'),undefined,96000)
  await p.waitForTimeout(650)
  await app(true)
  await expose('01-catalog')
  await equip('kit.toy')
  await expose('02-held')
  await aim(true)
  await wait(()=>window.wushan.actor().device?.lift>.96)
  await expose('03-aim')
  if(!mobile){
    await p.keyboard.press('c')
    await expose('04-eye')
    await p.mouse.click(vp.width*.52,vp.height*.41)
  }else await click('activate')
  await wait(()=>window.wushan.equipment().find(e=>e.id==='kit.toy').uses===1)
  await expose('05-launch')
  for(let i=2;i<=6;i++){
    await play('activate','Enter')
    await wait(i=>window.wushan.equipment().find(e=>e.id==='kit.toy').uses===i,i,4500)
    await p.waitForTimeout(235)
  }
  await expose('06-empty')
  await play('device-alt','r')
  await wait(()=>window.wushan.equipment().find(e=>e.id==='kit.toy').contents.length===6)
  await aim(false)
  if(!mobile)await p.keyboard.press('c')
  await play('drop','g')
  await wait(()=>!window.wushan.data().state.actor.held)
  await app()
  await equip('kit.camera')
  await expose('07-camera')
  if(!mobile){
    // Re-frame the façade after the mouse shot. The cursor moved while aiming.
    await p.keyboard.down('ArrowUp')
    try{await wait(()=>window.wushan.data().state.actor.pitch>-.04,undefined,4200)}
    finally{await p.keyboard.up('ArrowUp')}
  }
  await aim(true)
  await wait(()=>!document.querySelector('#lens').hidden)
  await expose('08-view')
  await play('device-alt','r')
  await wait(()=>window.wushan.equipment().find(e=>e.id==='kit.camera').zoom===2)
  await expose('09-zoom')
  await play('activate','Enter')
  await wait(()=>window.wushan.equipment().find(e=>e.id==='kit.camera').uses===1)
  await p.waitForTimeout(220)
  await aim(false)
  if(!mobile)await p.keyboard.press('c')
  await expose('10-lcd')
  await app()
  await wait(()=>document.querySelector('.contact-print img')?.naturalWidth>0)
  await expose('11-album')
  const link=p.locator('.contact-print a').first()
  const dl=p.waitForEvent('download')
  if(mobile)await link.tap();else await link.click()
  const download=await dl
  assert.match(download.suggestedFilename(),/\.png$/)
  await download.saveAs(dir+'/12-photo.png')
  const result=await p.evaluate(()=>window.wushan.events(0).events.filter(e=>/^(?:camera\.|toy\.|device\.|command.rejected)/.test(e.type)))
  assert.equal(result.filter(e=>e.type==='toy.launched').length,6)
  assert.equal(new Set(result.filter(e=>e.type==='toy.launched').map(e=>e.target)).size,6)
  assert.equal(result.filter(e=>e.type==='camera.captured').length,1)
  assert.equal(result.filter(e=>e.type==='command.rejected').length,0)
  writeFileSync(dir+'/events.json',JSON.stringify(result,null,2))
  await p.reload({waitUntil:'domcontentloaded'})
  await wait(()=>!!window.wushan?.equipment&&!document.getElementById('boot'),undefined,96000)
  await app()
  await wait(()=>document.querySelector('.contact-print img')?.naturalWidth>0)
  await expose('13-reopened')
  assert.deepEqual(errors,[])
}catch(e){
  await cleanShot(p,dir+'/failure.png').catch(()=>{})
  console.error('debug',JSON.stringify(await p.evaluate(()=>({boot:document.getElementById('boot')?.textContent,state:window.wushan?.actor().device,events:window.wushan?.events(0).events.filter(e=>/^(?:command.rejected|device\.)/.test(e.type)).slice(-3)})).catch(()=>{})))
  throw e
}finally{writeFileSync(dir+'/checks.json',JSON.stringify({checks,errors},null,2));await browser.close()}
