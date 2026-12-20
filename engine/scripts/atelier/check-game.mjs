// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/ node scripts/atelier/check-game.mjs
import assert from 'node:assert/strict'
import {launch,wakeControls} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.delete('capture')
url.searchParams.set('portrait','town.lin')
url.hash='atelier'
// Exercise ordinary frame and input timing, without the manual capture clock.
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const ctx=await browser.newContext({locale:'zh-CN',hasTouch:mobile,isMobile:mobile,
      viewport:mobile?{width:390,height:844}:{width:1360,height:870}})
    try{
      const page=await ctx.newPage(),errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,120))})
      page.setDefaultTimeout(25000)
      const overlay=()=>page.evaluate(()=>wushan.overlay())
      const tick=()=>page.evaluate(()=>wushan.data().state.tick)
      const locked=()=>page.evaluate(()=>document.querySelector('#game').inert&&!document.pointerLockElement)
      const frames=()=>page.evaluate(()=>new Promise(done=>{
        let n=0
        function read(){if(++n<7)requestAnimationFrame(read);else done(true)}
        read()
      }))
      const tap=async sel=>{
        const b=page.locator(sel).first()
        if(mobile)await b.tap()
        else await b.click()
      }
      const action=key=>tap('#modal:not(.stowing) button[data-action="'+key+'"]')
      const phone=async()=>{
        if(mobile){
          await wakeControls(page,true)
          await tap('#play [data-action=phone]')
        }else await page.keyboard.press('p')
        await page.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000'&&!document.querySelector('#modal').hidden)
      }
      const closet=async()=>{
        await action('closet')
        await page.waitForSelector('.wear:enabled')
      }
      const close=()=>page.evaluate(()=>wushan.portraits.close())
      const dismiss=async()=>{
        await action('dismiss')
        await page.waitForSelector('#modal',{state:'hidden'})
      }
      await page.goto(url.href)
      await page.waitForFunction(()=>window.wushan)
      await page.waitForSelector('#boot',{state:'detached'})
      assert.equal(await overlay(),'atelier')
      assert(await locked())
      const initial=await tick()
      for(const k of ['w','p','m','h'])await page.keyboard.press(k)
      await frames()
      assert.equal(await overlay(),'atelier')
      assert.equal(await tick(),initial)
      const person=await page.evaluate(()=>{
        const p=wushan.portraits,id='town.lin'
        const before=p(id)[0],candidate=p.variation(id,991,'hair')
        const after=p.vary(id,991,'hair')
        return {count:p().length,before,candidate,after}
      })
      assert.equal(person.count,12)
      assert.equal(person.before.outfit,'relay')
      assert.deepEqual(person.candidate.appearance,person.after.appearance)
      assert.equal(await tick(),initial+1)
      assert.deepEqual(await page.evaluate(()=>wushan.portraits.undo('town.lin')),person.before)
      assert.equal(await tick(),initial+2)
      await close()
      assert.equal(await overlay(),null)
      assert.equal(new URL(page.url()).hash,'')
      assert(!(await locked()))
      await page.waitForFunction(n=>wushan.data().state.tick>n+15,initial)
      await phone()
      if(mobile){
        await action('settings');await action('orientation')
        assert(await page.evaluate(()=>document.documentElement.classList.contains('landscape-turn')))
        await action('home')
      }
      await closet()
      // A preview build can start with a custom character in the wardrobe.
      if(!await page.locator('#handset [data-action="outfit:trail"]').count()){
        await action('models')
        await page.waitForSelector('.wear:enabled')
        await action('select-body:human')
        await page.waitForSelector('.wear:enabled')
        await closet()
      }
      await action('outfit:trail')
      await page.waitForSelector('.wear:enabled')
      await action('atelier')
      assert.equal(await overlay(),'atelier')
      assert(await locked())
      assert(!(await page.evaluate(()=>document.documentElement.classList.contains('landscape-turn'))))
      await close()
      assert.equal(await overlay(),'closet')
      assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('landscape-turn')),mobile)
      assert.equal(await page.locator('#handset [data-action="outfit:trail"]').getAttribute('aria-pressed'),'true')
      for(const [expected,reel] of [['weave',true],['trail',false]]){
        await action('weave-kit')
        await page.waitForSelector('.wear:enabled')
        await action('wear')
        await page.waitForFunction(o=>document.querySelector('#modal').hidden&&wushan.actor().appearance.outfit===o,expected)
        assert.equal(await page.evaluate(()=>wushan.actor().appearance.reel),reel)
        await phone();await closet()
      }
      await dismiss()
      await page.evaluate(()=>location.hash='atelier')
      await page.waitForFunction(()=>wushan.overlay()==='atelier')
      await close()
      await page.evaluate(()=>wushan.portraits.open('town.rain'))
      assert.equal(await overlay(),'atelier')
      await close()
      assert.equal(await overlay(),null)
      assert.deepEqual(errors,[])
      console.log(mobile?'touch':'desktop','· #atelier, pause, change, undo, return, outfit switch and restore OK')
    }finally{await ctx.close()}
  }
}finally{await browser.close()}
