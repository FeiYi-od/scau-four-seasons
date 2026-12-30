// SPDX-License-Identifier: MIT
// node --import tsx scripts/qa/convoy.mjs with a local modular build.
// A real driver and a separate touch client, no world or room internals patched.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld,wakeControls,cleanShot,rejectedDraw} from '../chrome.mjs'
import {startServer} from '../rooms/server.ts'

const base=new URL(process.env.BASE||'http://127.0.0.1:4391/play.html')
assert.equal(base.protocol,'http:')
assert.ok(['127.0.0.1','localhost'].includes(base.hostname),'local build required')
const out=process.env.QA_OUT
if(out)mkdirSync(out,{recursive:true})
const host='127.0.0.1',port=46353,app='campus.convoy'
const faults=[],requests=[]
let browser,invite,a,b
async function shot(p,name){if(out)await cleanShot(p,join(out,name+'.jpg'))}
async function open(touch=false){
  const viewport=touch?{width:884,height:412}:{width:1280,height:720}
  const p=await browser.newPage({viewport,locale:'zh-CN',hasTouch:touch,isMobile:touch})
  p.setDefaultTimeout(60000)
  p.on('pageerror',e=>faults.push(e.message))
  p.on('request',r=>{if(r.url().includes('/mod-convoy.'))requests.push(p)})
  p.on('console',m=>{const err=rejectedDraw(m.text());if(err)faults.push(err)})
  if(!touch)p.on('websocket',s=>s.on('framereceived',({payload})=>{
    if(!invite&&typeof payload==='string'&&s.url()==='ws://'+host+':'+port+'/room'){
      const m=JSON.parse(payload)
      if(m.type==='welcome')invite=m.invite
    }
  }))
  await p.goto(base.href+'#clean.start',{waitUntil:'domcontentloaded'})
  await enterWorld(p,touch)
  await p.waitForFunction(()=>!!window.wushan?.mods&&!!wushan.room())
  p.setDefaultTimeout(14000)
  assert.equal((await info(p)).installed,false)
  assert.equal(requests.includes(p),false)
  return p
}
const info=p=>p.evaluate(id=>wushan.mods.status().apps.find(row=>row.id===id),app)
const edit=(p,action)=>p.evaluate(([action,id])=>wushan.mods[action](id),[action,app])
const click=(p,key)=>p.locator('[data-wl="'+key+'"]:visible').first()[p===b?'tap':'click']()
async function setup(p){
  await p.keyboard.press('F2')
  await click(p,'settings')
  if(await p.locator('[data-wl=custom]:visible').count())await click(p,'custom')
  await p.locator('#wl-address').fill('ws://'+host+':'+port+'/room')
  await click(p,'save-address')
}
async function joinRoom(p){
  await click(p,'enter')
  await p.locator('#wl-code').fill(invite)
  await click(p,'join')
}
async function closePanel(p){
  await click(p,'back')
  await p.waitForFunction(()=>!wushan.room().visible)
  await p.evaluate(()=>document.activeElement?.blur())
}
async function leave(p){
  await p.keyboard.press('F2')
  await click(p,'leave')
  await click(p,'exit-room')
  await p.waitForFunction(()=>wushan.room().state==='offline'&&!wushan.room().visible&&!wushan.actor().passenger)
  assert.equal((await info(p)).session.shared,false)
}
async function approach(p){
  await p.evaluate(()=>wushan.command({type:'visit',p:[106.5,.114,472.35],yaw:Math.PI,pitch:-.18}))
  await p.waitForFunction(id=>wushan.mods.status().apps.find(x=>x.id===id).session.nearby==='clean.bin0',app)
}
async function seat(p,inside){
  if(p===b){
    await wakeControls(p,true)
    const label=inside?'钻进垃圾桶':'钻出垃圾桶'
    await p.locator('#touch-buttons button[aria-label="'+label+'"]:visible').tap()
  }else await p.keyboard.press('e')
  await p.waitForFunction(wanted=>wushan.actor().passenger===wanted,inside?'clean.bin0':undefined)
}
async function describe(p){
  if(!p||p.isClosed())return
  console.error(await p.evaluate(()=>{
    const room=wushan.room(),app=wushan.mods.status().apps.find(x=>x.id==='campus.convoy')
    const {mode,passenger,focus}=wushan.actor(),s=wushan.data().state
    return {mode,passenger,focus:focus?.id,p:s.actor.p,riding:s.actor.riding,session:app.session,
      room:room.state,members:room.frame?.actors.length,panel:document.querySelector('#wl-panel')?.dataset.page,
      warning:document.querySelector('#wl-error:not([hidden])')?.textContent,
      overlay:wushan.overlay(),touch:[...document.querySelectorAll('#touch-buttons button')].map(e=>e.ariaLabel)}
  }).catch(e=>e.message))
}

const server=await startServer({host,port,origins:[base.origin]})
console.log('loopback room',port,'pid',process.pid)
try{
  browser=await launch()
  a=await open()
  await edit(a,'install')
  assert.equal(requests.length,1)
  await approach(a)
  await seat(a,true)
  const view=await a.evaluate(()=>wushan.actor().camera.view)
  await a.keyboard.press('c')
  await a.waitForFunction(view=>wushan.actor().camera.view!==view,view)
  await edit(a,'disable')
  assert.equal((await info(a)).session,null)
  assert.ok(!await a.evaluate(()=>wushan.actor().passenger))
  await edit(a,'enable')
  await a.reload({waitUntil:'domcontentloaded',timeout:60000})
  await enterWorld(a,false)
  await a.waitForFunction(id=>wushan.mods?.status().apps.find(x=>x.id===id).active,app)
  assert.equal(requests.length,1)
  await edit(a,'launch')
  await a.waitForFunction(()=>wushan.actor().focus?.id==='clean.mint')
  console.log('solo entry, view switch, hot disable and local reload passed')

  b=await open(true)
  await setup(a)
  await click(a,'create')
  await a.waitForFunction(()=>wushan.room().frame?.actors.length===1&&wushan.room().sharedBins)
  assert.ok(invite)
  await closePanel(a)
  await setup(b)
  await joinRoom(b)
  await b.waitForFunction(()=>wushan.room().state==='failed')
  assert.match(await b.locator('#wl-error').innerText(),/启用清运列车/)
  assert.equal(requests.includes(b),false)
  await click(b,'back')
  await closePanel(b)
  console.log('uninstalled client rejected without download')

  await edit(b,'install')
  await approach(b)
  await seat(b,true)
  await seat(b,false)
  await setup(b)
  await joinRoom(b)
  await b.waitForFunction(()=>wushan.room().frame?.actors.length===2&&wushan.room().sharedBins)
  await closePanel(b)
  await assert.rejects(edit(b,'disable'),/请先离开房间/)
  await approach(b)
  await seat(b,true)
  await b.waitForFunction(()=>wushan.room().passenger?.id==='clean.bin0')
  const rider=await b.evaluate(()=>wushan.room().id)
  const driver=await a.evaluate(()=>wushan.room().id)
  await a.waitForFunction(id=>wushan.room().frame.bins?.some(x=>x.rider===id),rider)
  await a.keyboard.press('e')
  await a.waitForFunction(()=>wushan.actor().mode==='ride'&&wushan.data().state.actor.riding==='clean.mint')
  await a.keyboard.press('t')
  await a.waitForFunction(id=>wushan.mods.status().apps.find(x=>x.id===id).session.enabled,app)
  await a.keyboard.down('w')
  await a.waitForFunction(id=>wushan.mods.status().apps.find(x=>x.id===id).session.train.length>=3,app)
  await a.keyboard.up('w')
  await a.keyboard.down('Space')
  await a.waitForFunction(()=>Math.abs(wushan.data().state.vehicles['clean.mint'].speed)<.1)
  await a.keyboard.up('Space')
  await b.waitForFunction(([r,d])=>{
    const room=wushan.room()
    return room.passenger?.p[0]>107&&room.frame?.bins?.some(x=>x.rider===r&&x.driver===d)
  },[rider,driver])
  const x=await a.evaluate(()=>wushan.data().objects['clean.bin0'].p[0])
  await b.waitForFunction(x=>Math.abs(wushan.room().passenger?.p[0]-x)<.5,x)
  const count=(await info(a)).session.train.length
  // Automatic ride guidance shows the order above the controls. Switch
  // through the actual phone before checking the immersive radar variant.
  await b.locator('#status .tow.aboard b').filter({hasText:'第 1 / '+count+' 位'}).waitFor()
  assert.equal(await b.locator('#radar').getAttribute('data-tally'),null)
  await b.keyboard.press('p')
  await b.locator('#handset [data-action="settings"]:visible').first().tap()
  await b.locator('#handset [data-action="interface"]:visible').first().tap()
  await b.keyboard.press('p')
  await b.waitForFunction(()=>!wushan.overlay()&&document.querySelector('#hud.immersive'))
  const checkOrder=async total=>{
    await b.waitForFunction(([id,n])=>wushan.mods.status().apps.find(x=>x.id===id).session.place?.total===n,[app,total])
    const {place}= (await info(b)).session
    assert.deepEqual(place,{position:1,total})
    await b.waitForFunction(n=>document.querySelector('#radar')?.dataset.tally==='1 / '+n,total,{timeout:2600})
    assert.equal(await b.locator('#status .tow,#goal>*,#keys kbd').count(),0)
    const radar=await b.locator('#radar').boundingBox()
    const exit=await b.locator('#touch-buttons button[aria-label="钻出垃圾桶"]:visible').boundingBox()
    assert(radar&&exit&&(exit.x>=radar.x+radar.width||exit.y>=radar.y+radar.height))
    assert.equal(await b.locator('#radar').getAttribute('data-tally'),'1 / '+total)
  }
  await checkOrder(count)
  await shot(a,'driver')
  await shot(b,'passenger')
  await b.setViewportSize({width:390,height:844})
  await b.waitForTimeout(360)
  await checkOrder(count)
  await shot(b,'train-portrait')
  for(const [width,height] of [[320,568],[568,320],[390,844]]){
    await b.setViewportSize({width,height})
    await b.waitForTimeout(350)
    await checkOrder(count)
  }
  await a.keyboard.press('y')
  await a.waitForFunction(([id,len])=>wushan.mods.status().apps.find(x=>x.id===id).session.train.length===len-1,[app,count])
  assert.equal((await info(b)).session.passenger,'clean.bin0')
  await checkOrder(count-1)
  await shot(b,'released')
  console.log('shared tow, passenger, release',count,'bins at',x.toFixed(2))
  await leave(b)
  await a.waitForFunction(()=>wushan.room().frame?.actors.length===1&&!wushan.room().frame.bins?.some(x=>x.rider))
  await leave(a)
  await edit(a,'uninstall')
  assert.equal((await info(a)).installed,false)
  const data=await a.evaluate(()=>wushan.data().state)
  assert.equal(data.collection.train.length,0)
  assert.equal(data.actor.riding,'clean.mint')
  await b.setViewportSize({width:412,height:884})
  await approach(b)
  await seat(b,true)
  await shot(b,'portrait')
  await edit(b,'uninstall')
  assert.ok(!await b.evaluate(()=>wushan.actor().passenger))
  assert.equal(requests.length,2)
  assert.deepEqual(faults,[])
  console.log('room exit, portrait touch and clean uninstall passed')
}catch(e){
  await Promise.all([a,b].map(describe))
  console.error(faults)
  throw e
}finally{
  try{await browser?.close()}finally{await server.close()}
}
