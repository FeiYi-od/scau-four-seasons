// SPDX-License-Identifier: MIT
// node scripts/atelier/check-edits.mjs local/portrait77/desk117.html
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'

const url=pathToFileURL(resolve(process.argv[2]??'local/atelier/index.html')).href
const browser=await launch()
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({offline:true,isMobile:mobile,hasTouch:mobile,
      viewport:mobile?{width:390,height:844}:{width:1440,height:900}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const q=selector=>page.locator(selector)
    const by=cmd=>q('[data-cmd="'+cmd+'"]')
    const act=cmd=>mobile?by(cmd).tap():by(cmd).click()
    const pressed=cmd=>by(cmd).getAttribute('aria-pressed')
    const current=(id='town.qiao')=>page.evaluate(id=>wushan.portraits(id)[0].appearance,id)
    const neck=q('.sliders input[data-axis="neckWidth"]')
    const width=async()=>Number(await neck.inputValue())
    async function drag(to){
      await neck.scrollIntoViewIfNeeded()
      const b=await neck.boundingBox()
      const x=t=>b.x+7+t*(b.width-14),y=b.y+b.height/2
      if(mobile)await page.touchscreen.tap(x(to),y)
      else{
        await page.mouse.move(x((await width()+1)/2),y)
        await page.mouse.down()
        await page.mouse.move(x(to),y,{steps:5})
        await page.mouse.up()
      }
    }
    try{
      await page.goto(url+'#town.qiao')
      await q('.preview[data-ready]').waitFor()
      const a=await current(),b=await current('town.lin')
      await act('tab-4');await act('group-0')
      assert(await by('undo').isDisabled())
      await drag(.78)
      assert.notEqual(await width(),a.neckWidth)
      assert(await by('undo').isEnabled(),'first drag must enable undo on release')
      await act('undo')
      assert.equal(await width(),a.neckWidth)
      assert(await by('redo').isEnabled())
      await drag(.22)
      assert(await by('redo').isDisabled(),'a fresh drag invalidates redo')
      const edited=await width()
      assert.notEqual(edited,a.neckWidth)
      if(!mobile){
        await neck.focus()
        await page.keyboard.press('Control+z')
        assert.equal(await width(),a.neckWidth)
        await act('redo')
        await by('compare').focus()
        await page.keyboard.down('Space')
        assert.equal(await pressed('compare'),'true')
        assert.equal(await width(),a.neckWidth)
        await neck.focus()
        await page.keyboard.up('Space')
        assert.equal(await pressed('compare'),'false')
        assert.equal(await width(),edited)
      }
      await act('vary')
      assert(await q('#vary').isVisible())
      if(mobile)await q('#who').selectOption('town.lin')
      else await act('next')
      assert.equal(await q('#who').inputValue(),'town.lin')
      assert(await q('#vary').isHidden(),'switching actors must discard a provisional roll')
      assert.equal(await q('.state').textContent(),'')
      assert.equal(await width(),b.neckWidth)
      assert(await by('apply').isDisabled())
      if(mobile)await q('#who').selectOption('town.qiao')
      else await act('previous')
      assert.equal(await width(),edited)
      assert.deepEqual(await current(),a)
      await act('apply')
      const first={...a,neckWidth:edited}
      assert.deepEqual(await current(),first)
      await act('group-2');await act('wear-kapok');await act('apply')
      await act('undo');assert.deepEqual(await current(),first)
      await act('undo');assert.deepEqual(await current(),a)
      await act('redo');assert(await by('redo').isEnabled())
      await act('redo');assert.equal(await pressed('wear-kapok'),'true')
      assert.deepEqual(await current(),a,'redo previews until Apply')
      await act('reset');await act('apply')
      assert.deepEqual(await current(),first,'resetting clothes preserves the neck edit')
      await act('tab-0');await act('group-0');await act('look-lin');await act('reset')
      assert.equal(await pressed('look-qiao'),'true')
      assert.equal(await pressed('gender-female'),'true')
      assert.deepEqual(await current('town.lin'),b)
      assert.deepEqual(errors,[])
      console.log(mobile?'touch':'desktop','first edit, compare, draft isolation, undo/redo, reset OK')
    }finally{await page.close()}
  }
}finally{await browser.close()}
