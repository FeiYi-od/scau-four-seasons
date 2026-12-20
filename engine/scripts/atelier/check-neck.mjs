// SPDX-License-Identifier: MIT
// node scripts/atelier/check-neck.mjs workshop.html [screenshots]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../chrome.mjs'

const url=pathToFileURL(resolve(process.argv[2])).href,out=process.argv[3]
if(out)await mkdir(out,{recursive:false})
const browser=await launch()
try{
  for(const [name,width,height] of [['desk',1440,930],['touch',390,844],['landscape',844,390],['small',320,665]]){
    const touch=name!=='desk',page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,offline:true})
    const errors=[]
    page.setDefaultTimeout(6500)
    page.on('pageerror',e=>errors.push(e.message))
    const q=s=>page.locator(s)
    const btn=k=>q('[data-cmd="'+k+'"]')
    const act=k=>touch?btn(k).tap():btn(k).click()
    const pose=k=>q('#motion').selectOption(k)
    const neck=async()=>assert.equal(await btn('view-3').getAttribute('aria-pressed'),'true')
    const shot=async label=>{
      if(!out)return
      await page.mouse.move(-8,-8)
      await page.evaluate(()=>document.querySelector('[data-workshop]').shadowRoot.activeElement?.blur())
      await page.waitForTimeout(680)
      await page.screenshot({path:resolve(out,name+'-'+label+'.png')})
    }
    const seek=async n=>{
      await q('#seek').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))},n)
      await page.waitForFunction(n=>document.querySelector('[data-workshop]').shadowRoot.querySelector('#phase').textContent.endsWith(String(n+1).padStart(3,'0')),n)
    }
    try{
      await page.goto(url+'#neck')
      await q('.preview[data-ready]').waitFor()
      await neck()
      await q('[data-cmd="angle-90"][aria-pressed=true]').waitFor()
      const rect=await q('.sliderwall').boundingBox(),slider=await q('input[data-axis="neckLength"]').boundingBox()
      assert.ok(slider.y>=rect.y-1&&slider.y+slider.height<=rect.y+rect.height+1,'neck control must be visible')
      const id=await q('.identity').boundingBox(),lens=await q('.camera').boundingBox()
      if(id)assert.ok(id.x+id.width<lens.x,'camera covers title at '+width)
      await act('tab-0');await act('group-3');await act('preset-dew')
      await pose('pose')
      await act('tab-4');await act('group-2');await act('wear-pine')
      await act('view-3');await act('angle-90');await neck()
      await q('[data-cmd="angle-90"][aria-pressed=true]').waitFor()
      await act('group-0')
      await neck();await shot('profile')
      assert.equal(await btn('angle-90').getAttribute('aria-pressed'),'true')
      await act('group-2');await act('wear-mist')
      await neck();await shot('hood')
      await act('group-0')
      await pose('walk');await seek(35);await act('view-3');await neck()
      if(!touch)await shot('walk')
      await pose('turn');await neck()
      await seek(160)
      assert.match(await q('#phase').textContent(),/低头/)
      await shot('nod')
      await act('clip-next')
      await page.waitForFunction(()=>document.querySelector('[data-workshop]').shadowRoot.querySelector('#seek').value==='161')
      if(name==='desk'||name==='touch'){
        await seek(198);await shot('lift')
        await act('angle-0');await seek(91);await shot('turn')
        await pose('pose');await act('angle--90')
        await act('bare');await act('clay');await shot('clay')
      }
      assert.deepEqual(errors,[])
      console.log(name,'neckline, angle retention, paused walk, turn and nod OK')
    }finally{await page.close()}
  }
}finally{await browser.close()}
