// SPDX-License-Identifier: MIT
// Based on yc5991's ride-smoke and smoke scripts (PR #55, cb355389).
// The capture clock advances the real simulation, including walking, boarding
// and extraction. No world edits, route teleports or save imports are needed.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {cleanShot,enterWorld,launch,rejectedDraw,settleCapture} from '../chrome.mjs'

const url=new URL(process.argv[2]||process.env.BASE||'http://127.0.0.1:4391/play.html')
url.searchParams.set('capture','1')
url.searchParams.set('flight','1')
if(!url.searchParams.has('movement'))url.searchParams.set('movement','1')
url.hash='arena'
const out=process.env.QA_OUT,id='wushan.breakout',hz=90
if(out)mkdirSync(out,{recursive:true})
const browser=await launch()
const page=await browser.newPage({viewport:{width:1366,height:850},deviceScaleFactor:1,locale:'zh-CN'})
const errors=[],packages=[]
page.on('request',r=>{
  const name=new URL(r.url()).pathname.match(/\/campus\/mod-([\w-]+)\.[a-f0-9]{12}\.gz$/)?.[1]
  if(name)packages.push(name)
})
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
page.on('console',m=>{const fault=rejectedDraw(m.text());if(fault)errors.push(fault)})
page.setDefaultTimeout(35000)
const press=k=>page.keyboard.press(k)
const click=k=>page.locator('button[data-bag="'+k+'"]:visible').first().click()
const phone=k=>page.locator('button[data-action="'+k+'"]:visible').first().click()
const shot=async name=>{if(out)await cleanShot(page,join(out,name+'.jpg'))}
const session=()=>page.evaluate(id=>wushan.mods.status().apps.find(a=>a.id===id)?.session,id)
async function advance(n,warm=false){
  await page.evaluate(n=>{
    while(n>0){const ticks=Math.min(n,720);wushan.renderSteps(ticks);n-=ticks}
  },n)
  if(warm)await settleCapture(page)
  return (await session()).match
}

async function open(fromPhone=false){
  if(fromPhone)await phone('mods-launch:'+id)
  else await page.evaluate(id=>wushan.mods.launch(id),id)
  await page.locator('.wo-lobby:visible').first().waitFor()
  if(fromPhone)await page.locator('.wo-lobby .wo-map image').first().waitFor({state:'attached'})
  const s=await session()
  assert.equal(s.screen,'lobby')
  assert.equal(s.drops.length,11)
  return s.profile
}

async function land(place,seed){
  await click('brief')
  await click('drop:'+place)
  await click('back')
  assert.equal((await session()).drop.key,place)
  // Reuse the author's reproducible round seed in this fresh browser profile.
  // Limit the fixture to the next game start, then restore the browser API.
  await page.evaluate(seed=>{
    const original=crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues=a=>{
      if(!(a instanceof Uint32Array)||a.length!==1)return original(a)
      delete crypto.getRandomValues
      a[0]=seed
      return a
    }
  },seed)
  await click('start')
  const {match,screen}=await session()
  assert.equal(screen,'play')
  assert.equal(match.bots.length,23)
  assert.equal(match.phase,'flight')
  if(out&&place==='south'){
    await advance(hz,true)
    await shot('overflight')
  }
  const elapsed=Math.round((await session()).match.clock*hz)
  await advance(Math.floor(match.line.release*hz)-8-elapsed)
  await press('Space')
  const air=await advance(594,true)
  assert.equal(air.phase,'glide')
  const open=await advance(146,true)
  assert.equal(open.descent.inflation,1)
  await page.locator('#outing-bag .wo-flight[data-phase="glide"][aria-label="滑翔中"]:not(.opening)').waitFor()
  assert.equal(await page.locator('.wo-hud.immersive').count(),1)
  assert.equal(await page.locator('.wo-hud :is(kbd,.wo-director,.wo-phase strong):visible').count(),0)
  await shot(place+'-glide')
  await advance(1148,true)
  // The avatar eases out of its canopy pose over a few displayed frames.
  // Finish on the original tick without skipping that presentation path.
  await page.evaluate(()=>{for(let i=0;i<6;i++)wushan.renderSteps(6)})
  const landed=(await session()).match
  assert.equal(landed.phase,'play')
  assert.ok(landed.armed)
  assert.ok(Math.hypot(...landed.player.p.map((x,i)=>x-landed.drop.p[i]))<1.5,'missed landing')
  await shot(place+'-landed')
  return landed
}

async function ride(){
  const landed=await land('south',2748282824)
  await press('g')
  let m=await advance(145)
  assert.ok(!m.armed&&m.holstered)
  await press('f')
  const pin=(await session()).destination
  assert.equal(pin,'fleet.cloud')
  await press('m')
  await click('near')
  await shot('vehicle-map')
  await press('m')
  const [tx,,tz]=await page.evaluate(id=>wushan.data().objects[id].p,pin)
  await page.keyboard.down('w')
  for(let i=0;i<27&&!m.prompt?.ride;i++){
    const [x,,z]=m.player.p
    await page.evaluate(yaw=>wushan.command({type:'look',yaw,pitch:-.16}),Math.atan2(x-tx,z-tz))
    m=await advance(15)
  }
  await page.keyboard.up('w')
  m=await advance(16)
  assert.equal(m.prompt?.ride,pin)
  await press('e')
  m=await advance(340,true)
  assert.equal(m.vehicle?.id,pin)
  assert.equal((await session()).destination,undefined)
  const origin=m.player.p
  await page.keyboard.down('w')
  m=await advance(175)
  await page.keyboard.up('w')
  assert.ok(m.vehicle.speedKmh>0&&Math.hypot(origin[0]-m.player.p[0],origin[2]-m.player.p[2])>1)
  console.log('South landing, driving',pin,m.vehicle.speedKmh,'km/h')
  await shot('driving')
  await page.keyboard.down('Space')
  m=await advance(240)
  await page.keyboard.up('Space')
  assert.equal(m.vehicle.speedKmh,0)
  await press('e')
  m=await advance(365)
  assert.ok(!m.vehicle&&!m.armed&&m.holstered)
  await press('g')
  m=await advance(110)
  assert.ok(m.armed&&!m.holstered)
  assert.equal(m.clip,landed.clip)
  await press('Escape')
  await click('quit')
  await click('abandon')
  assert.equal((await session()).report.end,'quit')
}

async function extract(){
  await click('storage')
  await click('select:water')
  await click('equip:water')
  await click('back')
  const m=await land('center',1234)
  assert.equal(m.bag.water,1)
  const exit=m.portals.find(e=>e.code==='A')
  await press('b')
  assert.equal((await session()).screen,'pack')
  await press('b')
  await press('m')
  await click('pin:A')
  assert.equal((await session()).destination,'A')
  await press('m')
  const ready=await advance(Math.ceil((exit.opens-m.elapsed)*hz)+2)
  assert.equal(ready.prompt?.exit?.code,'A')
  await press('e')
  const leaving=await advance(hz)
  assert.ok(leaving.progress>0&&leaving.progress<1)
  await advance(exit.seconds*hz)
  const {report,profile}=await session()
  assert.equal(report.end,'extract')
  assert.equal(report.finds.water,1)
  assert.equal(profile.escaped,1)
  assert.equal(profile.locker.water,2)
  assert.equal(profile.active,undefined)
  console.log('Extracted at',report.exit,report.seconds,'s')
  await shot('extracted')
  return profile
}

const campus=()=>page.evaluate(()=>{
  const {state,seq,objects}=wushan.data()
  return {state,seq,record:wushan.record(),positions:['kit.wave','freight.crate','fleet.cloud'].map(k=>objects[k].p)}
})
async function back(home,uninstall=false){
  if(uninstall){
    await page.evaluate(id=>wushan.mods.uninstall(id),id)
    const empty=await page.evaluate(()=>wushan.mods.status())
    assert.equal(empty.storageBytes,0,'orphaned inventory dependency')
    assert.ok(empty.apps.every(a=>!a.installed&&!a.active))
    assert.equal(await page.locator('style[data-owner]').count(),0)
  }else await click('campus')
  await page.locator('#outing-bag').waitFor({state:'detached'})
  const now=await campus()
  assert.deepEqual(now.record,home.record)
  assert.deepEqual(now.state,home.state)
  assert.equal(now.seq,home.seq)
  assert.deepEqual(now.positions,home.positions)
  assert.ok(!(await session()))
  assert.equal(await page.evaluate(()=>wushan.mods.status().running),null)
  assert.equal(await page.locator('body.campus-extra').count(),0)
}

try{
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
  await enterWorld(page,false)
  await settleCapture(page)
  await page.evaluate(()=>wushan.renderSteps(36))
  if(url.searchParams.get('movement')==='1')assert.ok(await page.evaluate(()=>!!window.wushanNext?.snapshot))
  assert.deepEqual(packages,[],'cold start requested optional data')
  await press('p')
  await phone('mods')
  await phone('mods-detail:'+id)
  assert.deepEqual(packages,[],'viewing details downloaded a package')
  await phone('mods-install:'+id)
  await page.locator('[data-action="mods-launch:'+id+'"]:visible').first().waitFor()
  assert.deepEqual([...packages].sort(),['breakout','inventory'])
  const home=await campus()
  assert.equal((await open(true)).runs,0)
  await shot('lobby')
  await ride()
  await back(home)
  assert.equal((await open()).latest.end,'quit')
  const profile=await extract()
  await back(home)
  assert.deepEqual(await open(),profile)
  assert.equal(packages.length,2,'reopening unexpectedly fetched another package')
  // A management action mid-flight must restore the world and release
  // the shared dependency. Reinstalling does not wipe the player's locker.
  await click('start')
  assert.equal((await advance(45)).phase,'flight')
  await back(home,true)
  await page.evaluate(id=>wushan.mods.install(id),id)
  const restored=await open()
  assert.equal(restored.latest.end,'quit')
  assert.equal(restored.runs,profile.runs+1)
  assert.equal(restored.escaped,profile.escaped)
  assert.equal(restored.credits,profile.credits)
  assert.deepEqual(restored.locker,profile.locker)
  assert.equal(restored.active,undefined)
  await back(home,true)
  const distance=await page.evaluate(()=>{
    const p=wushan.data().state.actor.p
    wushan.renderSteps(12)
    return Math.hypot(...wushan.data().state.actor.p.map((v,i)=>v-p[i]))
  })
  assert.ok(distance<.7,'campus controller jumped after resume')
  await page.keyboard.down('w')
  const walked=await page.evaluate(()=>{
    const p=wushan.data().state.actor.p
    wushan.renderSteps(48)
    return Math.hypot(...wushan.data().state.actor.p.map((v,i)=>v-p[i]))
  })
  await page.keyboard.up('w')
  assert.ok(walked>.15,'campus controls did not resume')
  assert.deepEqual([...packages].sort(),['breakout','breakout','inventory','inventory'])
  assert.deepEqual(errors,[])
  console.log('Campus state, props, replay, controls and separate inventory restored')
}catch(e){
  const s=await session().catch(()=>undefined),m=s?.match
  console.error('Last session',s?.screen,s?.drop?.key,m?.phase,m?.player?.p,m?.elapsed,m?.prompt?.op,m?.vehicle,s?.report?.end)
  await shot('failure').catch(()=>{})
  throw e
}finally{await browser.close()}
