// SPDX-License-Identifier: MIT
// OLD_BASE and BASE must address two separately built campus players.
// Exercise the real file picker and local save slot. No authored commands,
// state edits, or IndexedDB transfers between the two browser profiles.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld,settleCapture} from '../chrome.mjs'

const old=new URL(process.env.OLD_BASE||'http://127.0.0.1:4390/play.html')
const current=new URL(process.env.BASE||'http://127.0.0.1:4392/play.html')
const dir=process.env.QA_OUT||join(process.env.WUSHAN_SCRATCH||'local','mod-legacy')
mkdirSync(dir,{recursive:true})
const file=join(dir,'legacy.json'),mod='campus.tether',key='wushan.appearance.1'
const errors=[],requests=[]
const browser=await launch()
const options={viewport:{width:1440,height:840},locale:'zh-CN',reducedMotion:'reduce'}
const context=async storageState=>{
  const ctx=await browser.newContext({...options,storageState})
  const p=await ctx.newPage()
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(r.url().includes('/mod-tether.'))requests.push(r.url())})
  return p
}
async function open(p,base,capture=false){
  const url=new URL(base)
  url.hash='district.qilin40.entry'
  url.searchParams.set('movement','1')
  if(capture)url.searchParams.set('capture','')
  else url.searchParams.delete('capture')
  // Re-visiting the same hash can be a same-document navigation.
  if(p.url()===url.href)await p.reload({timeout:90000})
  else await p.goto(url.href,{timeout:90000})
  await p.waitForFunction(()=>!!window.wushan?.actor,null,{timeout:90000})
  await enterWorld(p,false)
  if(capture){await settleCapture(p);await step(p,32)}
  else await p.waitForFunction(()=>wushan.data().state.tick>15)
}
async function phone(p){
  await p.keyboard.press('p')
  await p.waitForFunction(()=>!document.querySelector('#modal').hidden&&document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
}
const button=(p,id)=>p.locator('#modal:not(.stowing) [data-action="'+id+'"]:visible').first()
const click=(p,id)=>button(p,id).click()
const closed=p=>p.waitForFunction(()=>document.querySelector('#modal').hidden)
const step=(p,n)=>p.evaluate(n=>{wushan.renderSteps(n)},n)
const prefs=p=>p.evaluate(k=>localStorage.getItem(k),key)
const slot=p=>p.evaluate(()=>localStorage.getItem('wushan.save.campus'))
const app=p=>p.evaluate(id=>wushan.mods.status().apps.find(a=>a.id===id),mod)
const state=p=>p.evaluate(()=>{
  const w=window.wushan,s=w.data().state,a=w.actor()
  return {outfit:s.appearance,worn:a.appearance.reel,permission:a.permissions.tether,position:s.actor.p,
    challenge:s.challenge?.id??null,height:s.flags['air.dual.height'],range:s.flags['air.max.range']}
})
async function save(p){
  await phone(p);await click(p,'saves');await click(p,'save')
  await button(p,'restore').waitFor()
  return JSON.parse(await slot(p)).save
}
async function importFile(p){
  await phone(p);await click(p,'saves')
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),click(p,'import')])
  await picker.setFiles(file)
  await closed(p)
}
async function restore(p){
  await phone(p);await click(p,'saves');await click(p,'restore');await closed(p)
}
async function outing(p){
  await phone(p);await click(p,'activities');await click(p,'start:air.twins');await closed(p)
  await step(p,32);await settleCapture(p)
  assert.equal((await state(p)).challenge,'air.twins')
}
async function legacy(){
  const p=await context()
  try{
    await open(p,old)
    assert.equal(await p.evaluate(()=>!!window.wushan.mods),false,'OLD_BASE must predate the app space')
    await phone(p);await click(p,'library');await click(p,'powers')
    for(const id of ['weave-kit','hood:visor','wear']){
      await p.waitForSelector('.wear:enabled')
      await click(p,id)
    }
    await closed(p)
    await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.maskStyle==='visor',key)
    const preference=await prefs(p),appearance=JSON.parse(preference)
    assert(appearance.reel&&appearance.mask&&appearance.outfit==='weave')
    assert.deepEqual((await save(p)).state.appearance,appearance)
    // Use the old engine's manual clock only for reproducible hand timing.
    // Reload the actual saved outfit, then aim and launch with mouse inputs.
    await open(p,old,true)
    await restore(p);await step(p,24)
    assert.deepEqual((await state(p)).outfit,appearance)
    await outing(p)
    let x=720,y=420
    await p.mouse.move(x,y);await p.keyboard.press('l')
    await p.waitForFunction(()=>!!document.pointerLockElement)
    const aim=async(yaw,pitch)=>{
      const a=await p.evaluate(()=>{const {yaw,pitch}=wushan.data().state.actor;return {yaw,pitch}})
      x+=Math.round((a.yaw-yaw)/.00345);y+=Math.round((a.pitch-pitch)/.0026)
      await p.mouse.move(x,y);await step(p,2)
    }
    await aim(-.96373,.9612)
    await p.mouse.down({button:'left'});await step(p,3)
    await aim(-2.00908,.9612)
    await p.mouse.down({button:'right'});await step(p,2)
    await aim(-1.506,.655);await step(p,50)
    assert(await p.evaluate(()=>!!wushan.data().state.actor.flight?.launch?.paired))
    await p.mouse.up({button:'left'});await step(p,15)
    await p.mouse.up({button:'right'});await step(p,345)
    const scored=await state(p)
    assert(scored.height>0&&scored.range>0&&!scored.challenge)
    await outing(p)
    const saved=await save(p)
    const [download]=await Promise.all([p.waitForEvent('download'),click(p,'export')])
    await download.saveAs(file)
    const exported=JSON.parse(readFileSync(file,'utf8'))
    assert.deepEqual(exported,saved)
    assert.equal(exported.state.challenge.id,'air.twins')
    assert.equal(exported.state.flags['air.dual.height'],scored.height)
    assert.equal(await prefs(p),preference)
    console.log('Legacy slot and export',saved.version,scored.height,scored.range)
    return {saved,preference}
  }finally{await p.context().close()}
}
async function migrate({saved,preference}){
  // Seed just the unmodified wardrobe preference. The new context has no
  // save slot, installed applications, browser cache or code from the old one.
  const p=await context({cookies:[],origins:[{origin:current.origin,localStorage:[{name:key,value:preference}]}]})
  const inspect=async(active,challenge)=>{
    const actual=await state(p)
    assert.deepEqual(actual.outfit,saved.state.appearance)
    assert.equal(actual.worn,active)
    assert.equal(actual.permission.ok,active)
    if(!active)assert.equal(actual.permission.reason,'tether-disabled')
    assert.equal(actual.challenge,challenge)
    assert.equal(actual.height,saved.state.flags['air.dual.height'])
    assert.equal(actual.range,saved.state.flags['air.max.range'])
    assert(Math.hypot(...actual.position.map((x,i)=>x-saved.state.actor.p[i]))<.1)
    assert.equal(await prefs(p),preference)
    return actual
  }
  try{
    await open(p,current)
    assert.equal(await slot(p),null)
    assert.equal((await app(p)).installed,false)
    const fresh=await state(p)
    assert.deepEqual(fresh.outfit,JSON.parse(preference))
    assert.equal(fresh.worn,false)
    assert.equal(fresh.height,undefined)
    await importFile(p)
    const imported=await inspect(false,null)
    assert.equal(await slot(p),null)
    const local=await save(p)
    assert.deepEqual(local.state.appearance,saved.state.appearance)
    const before=await slot(p)
    await open(p,current)
    assert.equal((await state(p)).height,undefined)
    await restore(p)
    await inspect(false,null)
    assert.equal(requests.length,0)
    await phone(p);await click(p,'mods');await click(p,'mods-install:'+mod)
    await button(p,'mods-launch:'+mod).waitFor()
    const row=await app(p)
    assert(row.active&&row.session.equipped)
    assert.equal(requests.length,1)
    await p.keyboard.press('p');await closed(p)
    await inspect(true,null)
    await importFile(p)
    const active=await inspect(true,'air.twins')
    await p.evaluate(id=>wushan.mods.disable(id),mod)
    await inspect(false,null)
    await p.evaluate(id=>wushan.mods.enable(id),mod)
    await inspect(true,null)
    await p.evaluate(id=>wushan.mods.uninstall(id),mod)
    await inspect(false,null)
    assert.equal((await app(p)).installed,false)
    assert.equal(await slot(p),before)
    assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),saved)
    assert.equal(requests.length,1)
    assert.deepEqual(errors,[])
    return {from:saved.version,to:local.version,imported,active,downloads:requests.length,slotUnchanged:true,preferenceUnchanged:true}
  }finally{await p.context().close()}
}
try{
  const result=await migrate(await legacy())
  writeFileSync(join(dir,'result.json'),JSON.stringify(result,null,2)+'\n')
  console.log('PASS legacy',result)
}finally{await browser.close()}
