// SPDX-License-Identifier: MIT
// node scripts/atelier/check-steps.mjs workshop.html [new-proof-directory]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'
const url=pathToFileURL(resolve(process.argv[2])).href
const out=process.argv[3]
if(out)await mkdir(out)
const browser=await launch()
try{
  for(const [width,height] of [[1440,900],[390,844],[844,390]]){
    const touch=width<1000
    const p=await browser.newPage({offline:true,hasTouch:touch,isMobile:touch,viewport:{width,height}})
    const errors=[],q=s=>p.locator(s).first()
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push(r.url().slice(0,110))})
    p.setDefaultTimeout(7000)
    async function press(cmd){
      const button=q('[data-cmd="'+cmd+'"]:visible')
      if(touch)await button.tap()
      else await button.click()
    }
    async function snap(tag){
      if(!out)return
      await p.mouse.move(-10,-10)
      await p.evaluate(()=>document.querySelector('[data-workshop]').shadowRoot.activeElement?.blur())
      await p.waitForTimeout(470)
      await p.screenshot({path:out+'/'+width+'-'+tag+'.png'})
    }
    const read=()=>p.evaluate(()=>window.wushan.motion.read())
    try{
      await p.goto(url+'#motion')
      await q('.preview[data-ready]').waitFor()
      await p.waitForFunction(()=>window.wushan?.motion)
      const rows=await p.evaluate(()=>window.wushan.motion.list())
      assert.equal(rows.length,10)
      assert.deepEqual(rows.filter(x=>x.key==='crouch').map(x=>x.action),['crouch.shallow','crouch.deep'])
      for(const {action,source} of rows){
        const state=await p.evaluate(({action,source})=>window.wushan.motion.play(action,{frame:35,rate:.5,source}),{action,source})
        assert.equal(state.action,action);assert.equal(state.source,source);assert.equal(state.playing,false)
        await p.waitForFunction(()=>document.querySelector('[data-workshop]').shadowRoot.querySelector('#phase').textContent.endsWith('036'))
      }
      await press('move-crouch')
      assert.equal(await p.locator('.libraries button').count(),2)
      await press('source-style')
      await p.evaluate(()=>window.wushan.motion.play('crouch.shallow',{frame:36}))
      await press('angle-90')
      await snap('shallow')
      await press('source-ual')
      const deep=await read()
      assert.equal(deep.action,'crouch.deep')
      assert.equal(deep.playing,false)
      assert.equal(deep.frame,54)
      await snap('deep')
      await press('clip-next');assert.equal((await read()).frame,55)
      await press('clip-bones');assert.equal((await read()).lines,true)
      await press('move-pivot');await press('clip-flip');assert.equal((await read()).side,1)
      await press('move-crouch');assert.equal((await read()).action,'crouch.deep')
      await press('rate-0.25');assert.equal((await read()).rate,.25)
      const actor=(await read()).actor
      await press('lab-next')
      assert.notEqual((await read()).actor,actor)
      await press('lab-close');await q('.edit').waitFor({state:'visible'})
      await press('lab-open');await q('.lab').waitFor({state:'visible'})
      const blocked=await p.evaluate(()=>{
        const api=window.wushan.motion
        const before=api.pause()
        let n=0
        for(const args of [['crouch.mid'],['crouch.deep',{source:'style'}],['run',{rate:-3}],['walk',{frame:240}]]){
          try{api.play(...args)}catch{n++}
        }
        return n===4&&JSON.stringify(before)===JSON.stringify(api.read())
      })
      assert(blocked)
      await p.goto(url+'#crouch.deep')
      await p.reload()
      await p.waitForFunction(()=>window.wushan?.motion?.read()?.action==='crouch.deep')
      assert.deepEqual(errors,[])
      console.log(width+'x'+height,'10 presets, 2 crouches, matching lead foot, pause/seek, model, editor, API and direct link OK')
    }catch(err){
      console.log(errors)
      throw err
    }finally{await p.close()}
  }
}finally{await browser.close()}
