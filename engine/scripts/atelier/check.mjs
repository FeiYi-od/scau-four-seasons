// SPDX-License-Identifier: MIT
// node scripts/atelier/check.mjs [local/atelier/index.html]
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'

const url=process.argv[2]?pathToFileURL(resolve(process.argv[2])):new URL('../../local/atelier/index.html',import.meta.url)
const file=await readFile(url,'utf8')
for(const notice of ['Young Man in White T-Shirt','MakeHuman Community','creativecommons.org/publicdomain/zero/1.0',
  'three.js authors','Copyright (c) 2026 KevinYoung-Kw',"connect-src blob:"])
  assert(file.includes(notice),notice)
assert(!file.includes('<script src='))
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const ctx=await browser.newContext({offline:true,hasTouch:mobile,isMobile:mobile,
      viewport:mobile?{width:390,height:844}:{width:1280,height:850}})
    try{
      const page=await ctx.newPage(),errors=[],requests=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('request',r=>{
        if(![url.href,'blob:','data:'].some(path=>r.url().startsWith(path)))requests.push(r.url().slice(0,80))
      })
      page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))})
      const ready=async()=>{
        await page.waitForFunction(()=>window.wushan||document.querySelector('[role=alert]'))
        assert(await page.evaluate(()=>!!window.wushan),await page.locator('body').innerText().then(t=>t.slice(0,200)))
      }
      await page.goto(url.href+'#town.lin')
      await ready()
      const state=await page.evaluate(()=>{
        const p=wushan.portraits,id='town.lin',row=p(id)[0]
        const trial=p.variation(id,790,'hair')
        const untouched=p(id)[0].overlay
        const result=p.vary(id,790,'hair')
        return {count:p().length,kit:row.outfit,shirt:p('town.qiao')[0].outfit,
          trial:trial.appearance,result:result.appearance,untouched,warning:wushan.warning}
      })
      assert.equal(state.count,12)
      assert.equal(state.kit,'relay')
      assert.equal(state.shirt,'sprig')
      assert.equal(state.untouched,null)
      assert.equal(state.warning,'')
      assert.deepEqual(state.trial,state.result)
      await page.reload()
      await ready()
      const after=await page.evaluate(()=>{
        const p=wushan.portraits,id='town.lin'
        const persisted=p(id)[0].appearance,original=p.reset(id).overlay
        const restored=p.undo(id).appearance,undone=p.undo(id).overlay
        return {persisted,original,restored,undone,more:p.canUndo(id)}
      })
      assert.deepEqual(after,{persisted:state.result,original:null,restored:state.result,undone:null,more:false})
      await page.reload()
      await ready()
      assert.equal(await page.evaluate(()=>wushan.portraits('town.lin')[0].overlay),null)
      const act=async cmd=>{
        const target=page.locator('[data-cmd="'+cmd+'"]').first()
        if(mobile)await target.tap()
        else await target.click()
      }
      const current=()=>page.evaluate(()=>wushan.portraits('town.lin')[0].appearance)
      const before=await current()
      await act('gender-female')
      await act('tab-0');await act('group-3')
      const gallery=await page.evaluate(()=>wushan.portraits.catalogue())
      assert.equal(gallery.designs.length,18)
      assert.equal(await page.locator('[data-cmd^=preset-]').count(),gallery.designs.length)
      await act('preset-pear');await act('apply')
      const pear=gallery.designs.find(v=>v.id==='pear').model
      assert.deepEqual(await current(),pear)
      await act('tab-0');await act('group-3')
      await act('preset-iris')
      await act('apply')
      const first=await current()
      assert.equal(first.look,'ning')
      await act('pins');await act('pin-hair');await act('pin-face');await act('done')
      if(mobile)await act('roll')
      else await page.keyboard.press('r')
      assert.deepEqual(await current(),first)
      await act('apply')
      const second=await current()
      for(const k of ['look','jaw','eyes','bridge','style','dye','fringe'])assert.equal(first[k],second[k])
      assert.notEqual(first.attire,second.attire)
      await act('undo')
      assert.deepEqual(await current(),first)
      await act('pins');await act('unpin');await act('done')
      await act('gender-male')
      await act('tab-3')
      const cuts=await page.locator('[data-cmd^=cut-]').count()
      assert.equal(cuts,gallery.styles.length)
      assert.equal(await page.locator('[data-cmd^=dye-]').count(),gallery.dyes.length)
      await act('cut-ivy');await act('dye-sand');await act('apply')
      const styled=await current()
      assert.equal(styled.style,'ivy')
      assert.equal((await current()).dye,'sand')
      for(let i=0;i<5;i++)await act('roll')
      await act('apply')
      const next=await current()
      assert.equal(next.bodyFrame,1)
      assert.notDeepEqual(next,before)
      await page.reload();await ready()
      assert.deepEqual(await current(),next)
      for(const expected of [styled,first,pear,before]){
        await act('undo');assert.deepEqual(await current(),expected)
      }
      assert.deepEqual(errors,[])
      assert.deepEqual(requests,[])
      console.log(mobile?'touch':'desktop','· file: offline · 12 roles · '+cuts+' hair · gender, face + hair locks, outfit, repeated rolls, save, reload, undo OK')
    }finally{await ctx.close()}
  }
}finally{await browser.close()}
