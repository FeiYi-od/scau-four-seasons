// SPDX-License-Identifier: MIT
// Smoke test for the sports-only gym client inside the built campus page.
//   node tools/arena/test-arena.mjs [page] [outDir]
// The default page is the offline single-file build. Run `npm ci --prefix
// tools/arena --ignore-scripts` once to install playwright-core. WS_BROWSER
// picks the Chromium-channel browser (default msedge); WS_CHROMIUM overrides
// it with an explicit executable. Set WS_HEADLESS=0 for a headed GPU run
// (required where headless Chromium has no WebGL 2, e.g. WSL); extra launch
// flags can be appended via WS_BROWSER_ARGS. Only load a build you trust.
import {createRequire} from 'node:module'
import {resolve,join,dirname} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const here=dirname(fileURLToPath(import.meta.url))
const root=resolve(here,'../..')
const [page=resolve(root,'web/source/web/dist/offline/index.html'),dir=resolve(root,'web/checks/arena')]=process.argv.slice(2)
const {chromium}=createRequire(resolve(here,'package.json'))('playwright-core')
const headless=process.env.WS_HEADLESS!=='0'
const extraArgs=(process.env.WS_BROWSER_ARGS||'').split(/\s+/).filter(Boolean)
const launch={
  ...(process.env.WS_CHROMIUM?{executablePath:process.env.WS_CHROMIUM}:{channel:process.env.WS_BROWSER||'msedge'}),
  headless,
}
if(!headless){
  launch.args=['--enable-gpu','--ignore-gpu-blocklist','--enable-webgl',...extraArgs]
}else if(extraArgs.length){
  launch.args=extraArgs
}
const browser=await chromium.launch(launch)
try{
  const p=await browser.newPage({viewport:{width:1280,height:760},offline:true})
  // Software GL can take ~50 s to the first visible ride panel; leave room for
  // slower machines while still failing on a real hang.
  p.setDefaultTimeout(180000)
  const errors=[]
  p.on('pageerror',error=>{errors.push(error.message);console.error(error.message)})
  p.on('console',entry=>{if(entry.type()==='error')console.error(entry.text().slice(0,230))})
  await mkdir(dir,{recursive:true})
  const shot=name=>p.screenshot({path:join(dir,name+'.png')})
  const state=()=>p.evaluate(()=>({
    view:window.__arena.view,eye:window.__arena.eye,yaw:window.__arena.yaw,pitch:window.__arena.pitch,
    active:window.__arena.active,room:window.__arena.room,
    open:window.__arena.open,available:window.arenaSports.available,
    gymHidden:document.getElementById('gym').hidden,
    wushan:window.__wushan?{active:window.__wushan.active,mode:window.__wushan.mode}:null,
  }))
  const click=slug=>p.locator(`#sheet [data-action="${slug}"]`).click()
  // Turn on foot with the campus arrow keys (77°/s), steering by the read-only
  // yaw handle until the walker roughly faces the requested campus bearing.
  async function face(yaw){
    for(let i=0;i<40;i++){
      const current=await p.evaluate(()=>window.__arena.yaw)
      const delta=((yaw-current)%360+540)%360-180
      if(Math.abs(delta)<1.5)return
      const key=delta>0?'ArrowRight':'ArrowLeft'
      await p.keyboard.down(key)
      await p.waitForTimeout(Math.max(30,Math.min(900,Math.abs(delta)/77*1000)))
      await p.keyboard.up(key)
      await p.waitForTimeout(40)
    }
  }
  // Walk there on foot, like a visitor: face the target, hold Shift+W, repeat.
  async function walkTo(x,y,{until=null,radius=.6,slow=false}={}){
    for(let i=0;i<90;i++){
      const s=await state()
      if(until&&await until(s))return s
      const dx=x-s.eye[0],dy=y-s.eye[1],d=Math.hypot(dx,dy)
      if(d<radius)return s
      await face(Math.atan2(dx,dy)*180/Math.PI)
      const t=Math.min(550,Math.max(60,d/(slow?2.45:6.615)*1000))
      await p.keyboard.down('Shift');await p.keyboard.down('w')
      await p.waitForTimeout(t)
      await p.keyboard.up('w');await p.keyboard.up('Shift')
      await p.waitForTimeout(60)
    }
    throw Error(`没走到 ${x}, ${y}：${JSON.stringify(await state())}`)
  }
  // Arrive the way a visitor does: from the lawn in front of the north door.
  // Get off the bike and walk in. The client must not open by itself.
  await p.goto(pathToFileURL(resolve(page)).href+'#here_1465_-5050_180_1_570',{waitUntil:'domcontentloaded'})
  await p.locator('#go').click()
  await p.waitForSelector('#rate:visible')
  await p.waitForFunction(()=>window.__arena&&window.arenaSports&&window.__arena.ready)
  await p.keyboard.press('f')
  await p.waitForTimeout(700)
  assert.equal((await state()).active,false,'下车时还在馆外')
  await shot('01-lawn')
  // Walk through the north door into the lobby. Crossing it only switches the
  // campus walker onto the gym surface; it never opens the client.
  let s=await walkTo(146.5,-520,{until:s=>s.active})
  assert.equal(s.active,true,'步行穿过北门后应进入场馆地面')
  assert.equal(s.room,'lobby')
  assert.equal(s.open,false,'入馆时客户端不能自己打开')
  assert.equal(s.gymHidden,true,'入馆时 #gym 应保持隐藏')
  await p.waitForTimeout(800)
  s=await state()
  assert.equal(s.open,false,'走到门前不会自动打开客户端')
  assert.equal(s.wushan,null,'客户端尚未打开')
  assert.equal(s.available,true,'馆内可打开运动')
  await shot('02-lobby')
  // Walk to the main court.
  s=await walkTo(146.5,-541.25,{until:s=>s.room==='main'&&Math.hypot(s.eye[0]-146.5,s.eye[1]+541.25)<2.5})
  assert.equal(s.room,'main')
  await shot('03-court')
  const campus={eye:s.eye,yaw:s.yaw,pitch:s.pitch,view:s.view}
  assert.equal(s.gymHidden,true,'进了比赛馆也不自动打开客户端')
  // Open sports from the campus side. The client starts where the walker
  // stands, with the same heading, converted to the gym's own coordinates.
  const lift=await p.evaluate(()=>window.__arena.lift)
  assert.ok(await p.locator('#arenaSports').isVisible(),'馆内应能看到全部运动按钮')
  await p.locator('#arenaSports').click()
  await p.waitForFunction(()=>window.__arena.open&&window.__wushan?.active)
  s=await state()
  const client=await p.evaluate(()=>({pos:window.__wushan.visit.position,yaw:window.__wushan.visit.yaw,room:window.__wushan.visit.room,
    sheet:document.getElementById('gym').shadowRoot.getElementById('sheet').open,
    title:document.getElementById('gym').shadowRoot.getElementById('sheetTitle')?.textContent,
    visitHidden:document.getElementById('gym').shadowRoot.getElementById('visit').hidden}))
  assert.equal(client.sheet,true,'打开后直接进入运动选择')
  assert.equal(client.title,'全部运动')
  assert.equal(client.visitHidden,true,'不显示场馆导览界面')
  assert.equal(client.room,'main')
  const floor=client.pos[2]
  assert.ok(Math.abs(client.pos[0]-campus.eye[0])<1e-6&&Math.abs(client.pos[1]-campus.eye[1])<1e-6,
    '客户端起点应取步行器位置（x、y）')
  assert.ok(Math.abs(floor+lift-(campus.eye[2]-1.65))<1e-4,'客户端高度应换成场馆坐标')
  assert.ok(Math.abs(client.yaw-(-campus.yaw*Math.PI/180))<1e-6,'客户端朝向应为校园朝向的相反数（弧度）')
  await shot('04-sports')
  // Basketball at the main court: one practice shot.
  await click('play:basketball')
  await p.waitForFunction(()=>document.getElementById('gym').shadowRoot.getElementById('sheetTitle')?.textContent==='篮球')
  await click('start')
  await p.waitForFunction(()=>window.__session?.state?.tick>=3)
  assert.equal(await p.evaluate(()=>window.__wushan.mode),'match')
  await p.keyboard.down('j')
  await p.waitForFunction(()=>parseFloat(document.getElementById('gym').shadowRoot.querySelector('#meter b').style.left)>53)
  await p.keyboard.up('j')
  await p.waitForFunction(()=>document.getElementById('gym').shadowRoot.querySelector('#trainClock').textContent.includes('2 / 10'))
  const score=await p.locator('#trainScore').textContent()
  assert.ok(parseInt(score,10)>0,`投篮应命中得分，得到 ${score}`)
  console.log('投篮',score)
  await shot('05-shot')
  // Exit the sport: pause → 返回场馆 (sports list) → 返回校园.
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>document.getElementById('gym').shadowRoot.getElementById('sheet').open)
  await click('exit')
  await p.waitForFunction(()=>document.getElementById('gym').shadowRoot.getElementById('sheetTitle')?.textContent==='全部运动')
  assert.equal(await p.evaluate(()=>window.__wushan.mode),'visit')
  await click('leave')
  await p.waitForFunction(()=>document.getElementById('gym').hidden&&!window.__wushan.active)
  await p.waitForTimeout(400)
  s=await state()
  assert.equal(s.active,true,'交回校园后仍在场馆内')
  assert.equal(s.open,false)
  assert.equal(s.available,true)
  assert.equal(s.wushan.active,false,'客户端已停止')
  assert.equal(s.gymHidden,true,'#gym 已隐藏')
  assert.ok(Math.abs(s.eye[0]-campus.eye[0])<1e-6&&Math.abs(s.eye[1]-campus.eye[1])<1e-6&&Math.abs(s.eye[2]-campus.eye[2])<1e-6,
    '步行器回到打开运动时的位置')
  assert.ok(Math.abs(s.yaw-campus.yaw)<1e-6&&Math.abs(s.pitch-campus.pitch)<1e-6,'步行器回到打开运动时的朝向')
  await shot('06-back')
  // Walk to the north door and out; the client still must not open by itself.
  await walkTo(146.5,-518)
  await p.waitForTimeout(700)
  s=await state()
  assert.equal(s.open,false,'走到北门内侧不会自动打开客户端')
  assert.equal(s.gymHidden,true)
  await face(0)
  await p.keyboard.down('Shift');await p.keyboard.down('w')
  await p.waitForFunction(()=>!window.__arena.active)
  await p.keyboard.up('w');await p.keyboard.up('Shift')
  await p.waitForTimeout(700)
  s=await state()
  assert.equal(s.open,false,'走出北门也不会自动打开客户端')
  assert.equal(s.gymHidden,true)
  assert.equal(s.wushan.active,false)
  await shot('07-outside')
  assert.deepEqual(errors,[])
  console.log('OK 草坪步行入馆 → 竞赛馆 → 全部运动 → 投篮 → 返回校园（位置朝向一致）→ 北门不自动打开',campus.eye.map(v=>+v.toFixed(2)),+campus.yaw.toFixed(1))
}finally{
  await browser.close()
}
