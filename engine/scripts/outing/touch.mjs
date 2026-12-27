// SPDX-License-Identifier: MIT
// Exercise real tap targets, including the transition out of the flight HUD.
// Requires a local build of the campus. Screenshots go to QA_OUT if provided.
import {launch,enterWorld,settleCapture,cleanShot,rejectedDraw,wakeControls} from '../chrome.mjs'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const url=new URL(process.argv[2]||process.env.BASE||'http://127.0.0.1:4391/play.html')
const out=process.env.QA_OUT,id='wushan.breakout'
if(out)mkdirSync(out,{recursive:true})
url.searchParams.set('capture','1')
url.searchParams.set('flight','1')
url.hash='arena'
const browser=await launch(),errors=[]
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'})
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
page.on('console',e=>{const fault=rejectedDraw(e.text());if(fault)errors.push(fault)})
page.setDefaultTimeout(90000)
const state=()=>page.evaluate(id=>wushan.mods.status().apps.find(a=>a.id===id).session,id)
const tap=async key=>{
  const item=page.locator('#outing-bag button[data-bag="'+key+'"]:visible').last()
  await item.tap({timeout:9000})
}
// Render the exit and deployment at 30 fps so the real IK springs have
// time to reach the brake grips. Long skips are for navigating the lobby.
async function airFrames(steps){
  await page.evaluate(steps=>{
    for(let n=steps;n>0;n-=3)wushan.renderSteps(Math.min(3,n))
  },steps)
  return (await state()).match
}
async function step(n){
  await page.evaluate(n=>{
    while(n>0){wushan.renderSteps(Math.min(540,n));n-=540}
    wushan.renderSteps(0)
  },n)
  return (await state()).match
}
async function check(name,width,keys){
  await settleCapture(page)
  if(out)await cleanShot(page,join(out,name+'-'+width+'.png'))
  for(const key of keys){
    const visible=await page.locator('#outing-bag button[data-bag="'+key+'"]:visible').last().evaluate(b=>{
      const r=b.getBoundingClientRect(),el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return b.contains(el)&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
    })
    assert.ok(visible,name+' '+width+' '+key+' not reachable')
  }
  console.log(width,name,keys.join(' / '))
}
// Exercise small phones on the very same frame. Buttons and stick targets
// stay reachable; non-interactive counters must not sit under a control.
async function targets(width,height,label='targets'){
  await page.setViewportSize({width,height})
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  await settleCapture(page)
  await wakeControls(page,true)
  const collisions=await page.evaluate(()=>{
    const issues=[],regions=[]
    const selector=['#stick','#touch-buttons button','.wo-hud button','.wo-left section','.wo-off','.wo-feed span',
      '.wo-flight .wo-heading','.wo-flight .wo-read','.wo-flight .wo-sink','.wo-flight .wo-waypoint',
      '.wo-flight .wo-phase strong','.wo-director>div'].join(',')
    for(const b of document.querySelectorAll(selector)){
      const r=b.getBoundingClientRect(),name=b.dataset.action||b.dataset.bag||b.id||b.className||b.textContent
      if(!r.width||!r.height||getComputedStyle(b).visibility==='hidden')continue
      if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)issues.push(name+' off screen')
      if(b.tagName==='BUTTON'){
        if(r.width<43||r.height<43)issues.push(name+' small')
        if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push(name+' covered')
      }
      for(const [label,q] of regions){
        const dx=Math.min(r.right,q.right)-Math.max(r.left,q.left),dy=Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)
        if(dx>2&&dy>2)issues.push(name+' / '+label+' overlap '+Math.ceil(dx)+' × '+Math.ceil(dy))
      }
      regions.push([name,r])
    }
    const point=document.querySelector('.wo-waypoint span')
    if(point?.clientWidth&&point.scrollWidth>point.clientWidth+1)issues.push('landing name truncated')
    return issues
  })
  if(out)await cleanShot(page,join(out,label+'-'+width+'.png'))
  assert.deepEqual(collisions,[],width+' × '+height+' '+collisions.join(', '))
  console.log(width,height,label)
}
try{
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:120000})
  await enterWorld(page,true)
  await settleCapture(page)
  await page.evaluate(id=>wushan.mods.install(id),id)
  for(const [width,height] of [[390,844],[740,360]]){
    await page.setViewportSize({width,height})
    await page.evaluate(id=>{wushan.renderSteps(0);wushan.mods.launch(id)},id)
    await page.waitForSelector('.wo-lobby .wo-chart image',{state:'attached'})
    await tap('brief')
    await tap('drop:south')
    await tap('back')
    assert.equal((await state()).drop.key,'south')
    // Keep the nearest boxes and the wind angle reproducible.
    await page.evaluate(()=>{
      const original=crypto.getRandomValues.bind(crypto)
      crypto.getRandomValues=a=>{
        if(!(a instanceof Uint32Array)||a.length!==1)return original(a)
        delete crypto.getRandomValues
        a[0]=2748282824
        return a
      }
    })
    await tap('start')
    let m=await step(90)
    assert.equal(m.phase,'flight')
    await check('boarding',width,['pause','map','jump'])
    await tap('pause')
    assert.equal((await state()).screen,'pause')
    await tap('back')
    assert.equal((await state()).screen,'play')
    await step(Math.floor(m.line.release*90)-96)
    await tap('jump')
    m=await airFrames(260)
    assert.equal(m.phase,'fall')
    await check('fall',width,['pause','map','jump','perspective'])
    await tap('perspective')
    await step(6)
    assert.equal((await state()).firstPerson,true)
    await check('dive-eye',width,['perspective','jump'])
    await tap('jump')
    m=await airFrames(185)
    assert.equal(m.phase,'glide')
    assert.equal(m.descent.inflation,1)
    await check('glide-eye',width,['pause','map','perspective'])
    const eye=await page.evaluate(()=>{
      const f=wushan.renderSteps(0)
      return {left:f.screen.handL,right:f.screen.handR,cam:f.camera.eye,elbow:f.joints.elbowR,
        wrist:f.joints.handR,head:f.joints.head}
    })
    assert(eye.left[0]<-.4&&eye.right[0]>.4)
    for(const [x,y,z] of [eye.left,eye.right])assert(Math.abs(x)<1.12&&Math.abs(y)<.85&&z>0&&z<1,JSON.stringify(eye))
    const samples=width===390?[[320,568],[360,740],[393,852],[430,932],[390,844]]:[[568,320],[667,375],[844,390],[1024,768],[740,360]]
    for(const size of samples)await targets(...size,'inside')
    await tap('perspective')
    await step(6)
    assert.equal((await state()).firstPerson,false)
    await check('glide',width,['pause','map','perspective'])
    await wakeControls(page,true)
    const pad=await page.locator('#stick').boundingBox()
    assert.ok(pad)
    const steer=await page.context().newCDPSession(page)
    const start={id:1,x:pad.x+pad.width/2,y:pad.y+pad.height/2}
    try{
      await steer.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
      await steer.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...start,x:start.x+pad.width*.3}]})
      await step(30)
      await steer.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }finally{await steer.detach()}
    m=await step(12)
    assert.ok(!m.assisted&&Math.abs(m.descent.bank)>.1)
    await check('manual',width,['pause','map','rejoin'])
    for(const size of samples)await targets(...size,'guided')
    await tap('rejoin')
    m=await step(12)
    assert.ok(m.assisted)
    assert.deepEqual(m.landing,m.drop.p)
    assert.equal(await page.locator('[data-bag=rejoin]:visible').count(),0)
    await tap('map')
    assert.equal((await state()).screen,'map')
    await tap('back')
    assert.equal((await state()).screen,'play')
    if(width===740){
      await page.keyboard.press('c')
      await step(7)
      assert.equal((await state()).firstPerson,true)
    }
    for(let i=0;i<10&&m.phase==='glide';i++){
      m=width===740?await airFrames(540):await step(540)
    }
    assert.equal(m.phase,'play')
    if(width===740){
      await airFrames(75)
      await check('initial-first',width,['pause','map'])
      await page.keyboard.press('c')
      assert.equal((await state()).firstPerson,false)
    }
    await page.evaluate(()=>{for(let i=0;i<9;i++)wushan.renderSteps(6)})
    await wakeControls(page,true)
    await check('landed',width,['pause','map','pack','vehicle','heal','armor','holster'])
    for(const size of samples)await targets(...size)
    await tap('holster')
    assert.equal((await step(48)).armed,false)
    await tap('holster')
    assert.equal((await step(48)).armed,true)
    await wakeControls(page,true)
    const loaded=(await state()).match
    const shoot=page.locator('#touch-buttons [data-action=activate]')
    await shoot.tap({timeout:6000})
    assert.equal((await step(36)).clip,loaded.clip-1,'tap did not fire')
    await wakeControls(page,true)
    const stick=await page.locator('#stick').boundingBox()
    assert.ok(stick)
    const cdp=await page.context().newCDPSession(page)
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    const point={id:1,x:stick.x+stick.width/2,y:stick.y+stick.height/2}
    await touch('touchStart',point)
    await touch('touchMove',{...point,y:point.y-stick.height*.36})
    const moved=await step(46)
    await touch('touchEnd')
    await cdp.detach()
    const distance=Math.hypot(moved.player.p[0]-loaded.player.p[0],moved.player.p[2]-loaded.player.p[2])
    assert.ok(distance>.1,'touch stick did not move')
    console.log(width,'fired, walked',distance.toFixed(2))
    const distanceTo=b=>Math.hypot(...b.p.map((x,i)=>x-moved.player.p[i]))
    const closest=moved.boxes.filter(b=>b.left>0).sort((x,y)=>distanceTo(x)-distanceTo(y))[0]
    assert.ok(closest&&distanceTo(closest)<12)
    // Turn towards the supply using the ordinary look command, then walk
    // with the touch stick. No inventory, camera position or player edits.
    const search=await page.context().newCDPSession(page)
    const {p:[x,,z]}=moved.player
    await page.evaluate(yaw=>wushan.command({type:'look',yaw,pitch:-.21}),Math.atan2(x-closest.p[0],z-closest.p[2]))
    try{
      await search.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      await search.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,y:point.y-stick.height*.36}]})
      for(let n=0;n<26;n++)if((await step(9)).prompt?.op==='search')break
      await search.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }finally{await search.detach()}
    const reached=await step(18)
    assert.equal(reached.prompt?.op,'search')
    for(const size of samples)await targets(...size,'search')
    await tap('use')
    assert.equal((await state()).screen,'search')
    await check('supplies',width,['gather','back'])
    await tap('gather')
    const full=await state()
    assert.ok(Object.keys(full.match.bag).length>0)
    if(full.screen==='search')await tap('back')
    await tap('pack')
    assert.equal((await state()).screen,'pack')
    await tap('back')
    await tap('pause')
    await tap('quit')
    await tap('abandon')
    assert.equal((await state()).screen,'report')
    await check('report',width,['campus','lobby'])
    await tap('campus')
    assert.equal(await page.locator('#outing-bag').count(),0)
  }
  assert.deepEqual(errors,[])
}catch(e){
  console.error('screen',await state().then(s=>s.screen).catch(()=>null))
  if(out)await cleanShot(page,join(out,'failure.png')).catch(()=>{})
  throw e
}finally{await browser.close()}
