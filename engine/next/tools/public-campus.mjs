// SPDX-License-Identifier: MIT
// Exercise the minified site with normal inputs, without QA globals, fixed
// timesteps, injected actions or selecting the replacement controller.
import assert from 'node:assert/strict'
import {hands,radio} from './public-inputs.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch,enterWorld,wakeControls,cleanShot,rejectedDraw} from '../../scripts/chrome.mjs'

const base=new URL(process.env.BASE||'http://127.0.0.1:4187/play.html')
const output=process.env.OUTPUT
if(output)mkdirSync(output,{recursive:true})
const browser=await launch(),report=[]
const formats={desktop:[1440,810],wide:[874,402],tall:[402,874]}
const tests=process.argv.slice(2)
async function run(mode){
  const fresh=mode==='arrival',classic=mode==='classic',drive=mode==='drive'
  const bus=mode==='radio',strike=mode==='hands'||mode==='tap'
  const touch=mode==='wide'||mode==='tall'||bus||mode==='tap'
  assert(fresh||classic||drive||strike||bus||Object.hasOwn(formats,mode))
  const [width,height]=formats[mode]||(touch?formats.wide:formats.desktop)
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,locale:'zh-CN'})
  const errors=[],loaded=new Set()
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    const fault=rejectedDraw(m.text())
    if(fault)errors.push(fault)
    if(m.text().includes('Audio clip unavailable'))errors.push(m.text())
  })
  page.on('response',r=>{
    const path=new URL(r.url()).pathname
    if(path.includes('/motion/'))loaded.add(path.split('/').pop())
    if(r.status()>=400)errors.push(r.status()+' '+path)
  })
  const url=new URL(base)
  if(classic)url.searchParams.set('movement','0')
  url.hash=bus?'shuttle.taishan9':strike?'here_7450_-5560_0_0_600':fresh?'':drive?'here_7714_-5590_284_0_600':'here_1016_-4642_0_0_600'
  const capture=async name=>{
    if(!output)return
    if(name!=='failed')await page.locator('.look-intro').waitFor({state:'detached',timeout:10500})
    await cleanShot(page,join(output,mode+'-'+name+'.png'))
  }
  const actor=()=>page.evaluate(()=>window.wushan.data().state.actor.p)
  const wait=(fn,arg,timeout=6000)=>page.waitForFunction(fn,arg,{timeout})
  const snap=()=>page.evaluate(()=>{
    const n=window.wushanNext
    if(!n)return null
    const s=n.snapshot()
    return {point:s.p,seat:s.seat,riding:s.ride,speed:s.car.speed,
      events:s.events.map(e=>e.name),frames:n.stats().frames}
  })
  try{
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    const admitted=await enterWorld(page,touch)
    assert.equal(admitted,fresh,'first visit should offer character creation only on a plain arrival')
    await page.mouse.move(-8,-8)
    const state=await page.evaluate(()=>({
      script:[...document.scripts].map(s=>s.src.split('/').at(-1)).find(n=>/^engine\./.test(n)),
      next:!!window.wushanNext,room:!!window.wushan.room(),qa:!!window.wushanNext?.game
    }))
    if(process.env.EXPECT_SCRIPT)assert.equal(state.script,process.env.EXPECT_SCRIPT)
    console.log(mode,state)
    assert.equal(state.next,!classic)
    assert(!state.qa)
    assert(state.room,'room entry unavailable')
    if(classic){
      assert.equal(loaded.size,0)
      assert.deepEqual(errors,[])
      report.push({mode,...state,loaded:[],errors})
      return
    }
    await wait(()=>window.wushanNext.stats().frames>10)
    // Before boarding, a normal arrival needs just the shared rig, contact
    // data, catalogue and current car. Never preload the fleet or source ZIP.
    const initial=await page.evaluate(()=>{
      const {movement,files}=JSON.parse(document.getElementById('wushan-build').textContent)
      const paths=['joints.wasm','motions.bin','apron.json','clearance.json.gz','fleet/index.json','car.glb']
        .map(key=>movement[key])
      return {names:paths.map(path=>path.split('/').pop()).sort(),
        bytes:paths.reduce((sum,path)=>sum+files[path].bytes,0)}
    })
    assert.deepEqual([...loaded].sort(),initial.names,'unexpected launch downloads')
    const start=await actor()
    const k=page.keyboard
    await page.waitForTimeout(480)
    if(bus||strike){
      state.inputs=bus?await radio(page):await hands(page,touch)
      console.log(mode,'control handover',state.inputs)
    }else if(fresh){
      await k.down('w')
      try{
        await wait(p=>{
          const next=wushan.data().state.actor.p
          return Math.hypot(next[0]-p[0],next[2]-p[2])>.65
        },start)
      }finally{await k.up('w')}
      await k.press('F2')
      await page.locator('#wl-glass:visible').waitFor({timeout:6000})
      assert(await page.evaluate(()=>wushan.room().visible))
    }else if(drive){
      await k.press('e')
      await wait(()=>wushanNext.snapshot().ride&&!wushanNext.snapshot().trip,undefined,15000)
      await k.down('w')
      try{await wait(()=>Math.abs(wushanNext.snapshot().car.speed)>1.6)}
      finally{await k.up('w')}
      await capture('drive')
      await k.press('e')
      await wait(()=>!wushanNext.snapshot().ride&&!wushanNext.snapshot().trip)
    }else{
      assert(Math.hypot(start[0]-101.6,start[2]-464.2)<.8,'wrong landmark')
      const event=id=>wait(id=>wushanNext.snapshot().events.some(e=>e.name===id),id)
      let release
      const jumpSelector='#touch-buttons :is([data-hold="movement:jump"],[data-action="movement:jump"])'
      if(touch){
        await wakeControls(page,true)
        const cdp=await page.context().newCDPSession(page)
        const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
        const point=async(selector,id)=>{
          const box=await page.locator(selector).first().boundingBox({timeout:3500})
          assert(box,selector)
          return {id,x:box.x+box.width/2,y:box.y+box.height/2}
        }
        const stick=await point('#stick',1),ahead={...stick,y:stick.y-43}
        const jump=await point(jumpSelector,2)
        await send('touchStart',stick)
        await send('touchMove',ahead)
        await wait(()=>!document.querySelector('#touch-buttons [data-action="movement:use"]'),null,2200)
        await send('touchStart',ahead,jump)
        await page.waitForTimeout(65)
        await send('touchEnd')
        await send('touchStart',stick)
        await send('touchMove',ahead)
        release=()=>send('touchEnd')
      }else{
        await k.down('w')
        await k.press('Space')
        release=()=>k.up('w')
      }
      // Release on contact. Waiting until the end of the catch can hold
      // forward long enough to start an automatic pull-up on slow frames.
      try{await event('ledge.begin')}
      finally{await release()}
      await event('ledge.hang')
      await capture('hang')
      assert(!(await snap()).events.includes('ledge.done'),'missed the suspended phase')
      // Releasing the stick leaves a hanging player in control. Pull up
      // using the second jump, exactly as a player would.
      if(touch)await page.locator(jumpSelector).tap({timeout:2200})
      else await k.press('Space')
      await event('ledge.done')
      await page.waitForTimeout(680)
      assert((await actor())[1]>2.45,'did not land on top')
      const {events}=await snap()
      assert(!events.includes('support.recover'))
      assert(!events.slice(events.indexOf('ledge.done')+1).includes('jump'),'extra jump after climbing')
      await capture('crest')
    }
    const end=await actor(),final=await snap()
    console.log(mode,'actor position',start,'→',end,final.events.join(' '),'motion assets',loaded.size)
    assert(![...loaded].some(name=>name.endsWith('.zip')))
    assert.deepEqual(errors,[])
    report.push({mode,...state,start,end,final,initial,loaded:[...loaded].sort(),errors})
  }catch(e){
    console.error(mode,errors,await snap().catch(()=>null))
    await capture('failed').catch(()=>{})
    throw e
  }finally{await page.close()}
}
try{
  for(const mode of tests.length?tests:['arrival','desktop','wide','tall','drive','radio','hands','tap','classic'])await run(mode)
  if(output)writeFileSync(join(output,'checks.json'),JSON.stringify(report,null,2)+'\n')
}finally{await browser.close()}
