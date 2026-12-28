// SPDX-License-Identifier: MIT
// Run against a loopback site with a local room service. Optional QA_BASE
// points to the pre-change build. No live room, private profile or real save.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {enterWorld,launch,cleanShot} from '../chrome.mjs'

const local=address=>{
  const url=new URL(address)
  assert.ok(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))
  return url
}
const url=local(process.env.QA_URL??'http://127.0.0.1:4432/play.html')
const base=local(process.env.QA_BASE??url)
const out=resolve(process.env.QA_OUT??'local/qa-switch')
mkdirSync(out,{recursive:true})
const browser=await launch()
const p=await browser.newPage({locale:'zh-CN',viewport:{width:1280,height:750},acceptDownloads:true})
const errors=[],network=[],checks=[]
const check=name=>{console.log(name);checks.push(name)}
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
p.on('websocket',s=>network.push(s.url()))
const snapshot=()=>p.evaluate(()=>wushan.room())
const save=()=>p.evaluate(()=>localStorage.getItem('wushan.save.'+wushan.data().map))
const phone=k=>p.locator('#handset [data-action="'+k+'"]:visible').first().click()
const button=k=>p.locator('[data-wl="'+k+'"]:visible').first().click()
const page=k=>p.waitForFunction(k=>wushan.overlay()===k,k)
const press=k=>p.keyboard.press(k)
const app=async k=>{await press('p');await page('home');await phone(k);await page(k)}
const panel=key=>p.locator('#wl-panel[data-page="'+key+'"]:visible').waitFor()
const play=async target=>{
  p.setDefaultTimeout(90000)
  await p.goto(target.href)
  await enterWorld(p,false)
  p.setDefaultTimeout(16000)
}
const launchMeal=async()=>{
  await panel('games')
  const dining=p.locator('[data-wl=shelf-dining]')
  if(await dining.isEnabled())await dining.click()
  await button('info-parcel')
  await button('solo-start')
  await p.waitForFunction(()=>wushan.room().frame?.parcel?.offerUntil,null,{timeout:38000})
  await button('party-signal')
  await p.waitForFunction(()=>wushan.room().frame?.parcel?.accepted)
}
const released=async()=>{
  await p.waitForFunction(()=>{
    const r=wushan.room()
    return !r.solo&&!r.visible&&!r.frame&&!r.match&&!r.id&&r.state==='offline'&&
      !document.body.classList.contains('wl-busy')&&document.querySelector('#wl-strip').hidden
  })
}
try{
  await play(base)
  await app('saves')
  const download=p.waitForEvent('download')
  await phone('export')
  const raw=readFileSync(await (await download).path())
  const source=JSON.parse(raw.toString())
  assert.equal(source.map,'campus')
  check('baseline export')
  await play(url)
  await app('saves')
  await phone('save')
  const before=await save()
  assert.ok(before)
  await press('p');await page(null)
  await press('F2');await panel('home')
  await button('solo')
  await launchMeal()
  const x=await snapshot()
  assert.equal(x.state,'offline')
  assert.equal(x.id,'')
  assert.ok(x.frame.actors.find(a=>a.bot))
  assert.equal(x.frame.parcel.holder,x.solo.id)
  check('F2 solo, in-person pass, no online seat')
  await app('activities')
  await p.waitForTimeout(300)
  assert.equal(await p.locator('#handset [data-action=room]').count(),0)
  const resume=await p.locator('#near-0 [data-action=dismiss]').innerText()
  assert.ok(resume.includes('继续游戏')&&resume.includes('顺路捎个饭'))
  const frozen=(await snapshot()).frame.tick
  await delay(400)
  assert.equal((await snapshot()).frame.tick,frozen)
  await cleanShot(p,out+'/resume.jpg')
  await phone('solo')
  await panel('rules')
  await button('resume-party')
  await p.waitForFunction(t=>wushan.room().frame.tick>t,frozen)
  assert.equal(await save(),before)
  check('on-foot pause, activity guide and resume')
  await app('saves')
  const chooser=p.waitForEvent('filechooser')
  await phone('import')
  await (await chooser).setFiles({name:'校园进度.json',mimeType:'application/json',buffer:raw})
  await page(null)
  await released()
  const restored=await p.evaluate(()=>wushan.data().state.actor.p)
  assert.ok(Math.hypot(...restored.map((n,i)=>n-source.state.actor.p[i]))<.55)
  assert.equal(await save(),before)
  assert.deepEqual(network,[])
  check('import through phone, local stage released and saved slot unchanged')
  await press('F2');await panel('home');await button('create')
  await p.waitForFunction(()=>wushan.room().state==='online'&&wushan.room().frame?.actors.length===1)
  const seat=(await snapshot()).id
  assert.ok(seat)
  await button('back')
  await app('activities')
  assert.equal(await p.locator('#handset [data-action=solo]').count(),0)
  await cleanShot(p,out+'/member.jpg')
  await phone('room-games')
  await panel('games')
  assert.equal((await snapshot()).id,seat)
  assert.ok(!((await snapshot()).solo))
  await button('back')
  await panel('room')
  await button('leave')
  await button('exit-room')
  await released()
  check('online shelf keeps the same seat, explicit room exit')
  const count=network.length
  assert.ok(count>0&&network.every(address=>new URL(address).host===url.host))
  await app('activities')
  await phone('solo')
  await launchMeal()
  await press('Escape')
  await panel('rules')
  await button('party-drop')
  await released()
  assert.equal(network.length,count)
  assert.equal(await save(),before)
  const old=await p.evaluate(()=>wushan.data().state.actor.p)
  await p.keyboard.down('w')
  await delay(620)
  await p.keyboard.up('w')
  const pos=await p.evaluate(()=>wushan.data().state.actor.p)
  assert.ok(Math.hypot(old[0]-pos[0],old[2]-pos[2])>.38)
  check('solo again after room, no further connection, manual exit and free walk')
  assert.deepEqual(errors,[])
}catch(e){
  const r=await snapshot()
  console.error({state:r.state,solo:r.solo?.kind,visible:r.visible,tick:r.frame?.tick,overlay:await p.evaluate(()=>wushan.overlay())})
  await cleanShot(p,out+'/failure.jpg')
  throw e
}finally{
  writeFileSync(out+'/results.json',JSON.stringify({checks,errors,connections:network.length},null,2))
  await browser.close()
}
