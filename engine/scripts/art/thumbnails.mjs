// SPDX-License-Identifier: MIT
import {launch} from '../chrome.mjs'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const [html,target]=process.argv.slice(2)
if(!html||!target)throw Error('Provide a fitting room HTML and a new thumbnail directory')
const base=pathToFileURL(html)
base.searchParams.set('qa','')
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:980,height:680},reducedMotion:'reduce'})
  await page.goto(base.href)
  await page.waitForFunction(()=>window.fitting)
  mkdirSync(target,{recursive:true})
  async function render(file,mode){
    const url=await page.evaluate(mode=>window.fitting.card(mode),mode)
    assert(url.startsWith('data:image/jpeg;base64,'))
    const jpg=Buffer.from(url.split(',')[1],'base64')
    assert(jpg.length>1024&&jpg.length<32768)
    writeFileSync(join(target,file+'.jpg'),jpg,{flag:'wx'})
  }
  const ids=await page.locator('[data-person]').evaluateAll(elements=>elements.map(node=>node.dataset.person))
  assert(ids.length)
  for(const id of ids){
    await page.click('[data-person='+id+']')
    await page.waitForFunction(key=>window.fitting.inspect().id===key,id)
    await page.evaluate(()=>window.fitting.seek(0,.25))
    await render(id,'face')
    const {options,head,geometry,skeleton,pose}=await page.evaluate(()=>window.fitting.inspect())
    for(const [index,asset] of options.entries()){
      await page.evaluate(index=>window.fitting.wear(index),index)
      const after=await page.evaluate(()=>window.fitting.inspect())
      assert.equal(after.current,asset)
      assert.deepEqual([after.head,after.geometry,after.skeleton,after.pose],[head,geometry,skeleton,pose])
      assert.equal(after.active.filter(Boolean).length,1)
      await render(asset,'fabric')
    }
  }
}finally{await browser.close()}
