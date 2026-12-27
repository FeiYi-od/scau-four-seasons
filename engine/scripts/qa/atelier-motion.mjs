// SPDX-License-Identifier: MIT
// BASE=http://127.0.0.1:4187/play.html node scripts/qa/atelier-motion.mjs
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {launch,cleanShot,enterWorld,rejectedDraw} from '../chrome.mjs'

const url=new URL(process.env.BASE||'http://127.0.0.1:4187/play.html')
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname))
const out=process.env.QA_OUT
if(out)mkdirSync(out,{recursive:true})
const browser=await launch()
const stepFile=/\/models\/atelier-steps\.[0-9a-f]+\.gz$/u
try{
  for(const [width,height] of [[1440,900],[390,844],[844,390]]){
    const touch=width<1000
    const p=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,locale:'zh-CN'})
    p.setDefaultTimeout(25000)
    const failures=[],downloads=[]
    p.on('pageerror',e=>failures.push(e.message))
    p.on('console',m=>{if(rejectedDraw(m.text()))failures.push(m.text().slice(0,160))})
    p.on('request',r=>{if(stepFile.test(r.url())||r.url().includes('/mod-'))downloads.push(r.url())})
    const panel=p.locator('[data-workshop]')
    const button=cmd=>panel.locator('[data-cmd="'+cmd+'"]:visible').first()
    async function press(cmd){if(touch)await button(cmd).tap();else await button(cmd).click()}
    const open=async()=>{
      await p.evaluate(()=>wushan.portraits.open())
      await panel.locator('.preview[data-ready]').waitFor()
    }
    const pose=()=>p.evaluate(()=>{
      const a=wushan.data().state.actor
      return [a.yaw,a.pitch,wushan.actor().camera.view]
    })
    try{
      await p.goto(url.href+'#arena',{waitUntil:'domcontentloaded',timeout:60000})
      await enterWorld(p,touch)
      await p.waitForFunction(()=>!!window.wushan?.motion&&wushan.overlay()===null)
      await open()
      const before=await pose()
      assert.deepEqual(downloads,[])
      if(width===1440){
        let release
        const gate=new Promise(r=>{release=r})
        await p.route(stepFile,async route=>{await gate;await route.continue()},{times:1})
        const received=p.waitForResponse(r=>stepFile.test(r.url()))
        await press('lab-open')
        await panel.locator('[data-cmd="lab-open"][aria-busy="true"]').waitFor()
        await press('exit')
        await panel.waitFor({state:'detached'})
        release()
        await received
        await open()
        assert.equal(await panel.locator('.lab').isVisible(),false)
      }
      await press('lab-open')
      await press('move-crouch')
      await press('source-ual')
      await press('clip-play')
      const read=()=>p.evaluate(async()=>(await wushan.motion()).read())
      const crouch=await read()
      assert.equal(crouch.action,'crouch.deep')
      assert.equal(crouch.playing,false)
      await press('source-style')
      assert.equal((await read()).action,'crouch.shallow')
      await press('lab-next')
      assert.notEqual((await read()).actor,crouch.actor)
      const sample=await p.evaluate(async()=>{
        const motion=await wushan.motion()
        const rows=motion.list()
        for(const {action,source} of rows){
          const state=motion.play(action,{source,frame:30,rate:.5})
          if(state.action!==action||state.source!==source||state.playing)throw Error('mismatched recording')
        }
        return rows.length
      })
      assert.equal(sample,10)
      await p.evaluate(async()=>(await wushan.motion()).play('walk',{source:'hold',frame:38,rate:.5}))
      await p.waitForTimeout(620)
      if(out){
        await p.evaluate(()=>document.querySelector('[data-workshop]').shadowRoot.activeElement?.blur())
        await cleanShot(p,join(out,'atelier-'+width+'.png'))
      }
      const credits=await panel.locator('.lab-note a').getAttribute('href')
      assert.equal(new URL(credits,p.url()).pathname,new URL('./NOTICE.txt',p.url()).pathname)
      const notice=await p.request.get(new URL(credits,p.url()).href)
      assert.ok(notice.ok())
      const text=await notice.text()
      for(const term of ['100STYLE','Quaternius','Jonathan Foster'])assert(text.includes(term))
      assert.equal(downloads.length,1)
      assert(stepFile.test(downloads[0]))
      if(!touch)await p.keyboard.press('Escape')
      else await press('lab-close')
      await button('exit').waitFor()
      await press('exit')
      await panel.waitFor({state:'detached'})
      assert.deepEqual(await pose(),before)
      assert.deepEqual(failures,[])
      console.log(width,height,'10 actions, isolated camera, one library read, zero optional downloads')
    }finally{await p.close()}
  }
}finally{await browser.close()}
