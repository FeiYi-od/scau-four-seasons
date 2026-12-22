// SPDX-License-Identifier: MIT
// Author-side offline verification of the comparison, including narrow displays.
import {mkdirSync,readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {launch,cleanShot} from '../../chrome.mjs'

const [input,out]=process.argv.slice(2)
if(!input||!out)throw Error('trial-check.mjs TRIAL NEW_DIR')
const report=JSON.parse(readFileSync(join(input,'trial.json'),'utf8'))
assert(report.trial&&report.schema===1)
mkdirSync(out)
const browser=await launch()
try{
  for(const [width,height] of [[1280,900],[390,844],[320,720]]){
    const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500,offline:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
    await page.goto(pathToFileURL(resolve(input,'index.html')).href)
    await page.evaluate(async()=>{for(const im of document.images){im.loading='eager';await im.decode()}})
    const bounds=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const shot=name=>cleanShot(page,join(out,width+'-'+name+'.png'))
    await bounds()
    assert.equal(await page.locator('figure').count(),report.sectors.length)
    await shot('focus')
    if(report.against?.samples){
      const slider=page.locator('input')
      await slider.focus()
      await page.keyboard.press('ArrowRight')
      assert.equal(await slider.inputValue(),'51')
      for(const kind of ['old','new','both','delta']){
        const control=page.locator('[data-mode='+kind+']')
        if(width<500)await control.tap()
        else{await control.focus();await page.keyboard.press('Enter')}
        assert.equal(await control.getAttribute('aria-pressed'),'true')
        assert.equal(await slider.isVisible(),kind==='both')
        assert.equal(await page.locator('#earlier').isVisible(),['old','both'].includes(kind))
        assert.equal(await page.locator('#delta').isVisible(),kind==='delta')
        await bounds()
      }
      await shot('changes')
    }
    const pick=page.locator('.pick')
    if(width<500)await pick.tap()
    else await pick.click()
    const [x0,z0,x1,z1]=report.against?.box??report.focus
    const values=async select=>(await page.locator(select).textContent()).match(/-?\d+(?:\.\d+)?/g)?.map(Number)
    const coord=async()=>values('output')
    const [x,z]=await coord()
    assert(x>x0&&x<x1&&z>z0&&z<z1)
    // A one-pixel tap on a long strip can be wider than a survey cell.
    // Test the nearest grid centre, a one-cell move, and an exact jump.
    assert.equal((x-x0)*8%1,.5)
    assert.equal((z-z0)*8%1,.5)
    const step=page.locator('[data-dx="1"]')
    if(width<500)await step.tap()
    else await step.click()
    assert.deepEqual(await coord(),[x+.125,z])
    await pick.press('Home')
    const pair=await coord()
    assert.deepEqual(pair,[(x0+x1)/2+.0625,(z0+z1)/2+.0625])
    await pick.press('ArrowUp')
    assert.deepEqual(await coord(),[pair[0],pair[1]-.125])
    const top=report.against?.largest
    if(top){
      await page.locator('#peak').click()
      assert.deepEqual(await coord(),[top.x,top.z])
      if((x1-x0)*(z1-z0)<=65536){
        await page.waitForFunction(()=>document.querySelector('#level').textContent.includes('→'))
        const [before,after,diff]=await values('#level')
        assert(Math.abs(before-top.before)<.00051&&Math.abs(after-top.after)<.00051&&Math.abs(diff-top.delta)<=.00101)
      }
      await shot('point')
    }
    await pick.press('Escape')
    assert(!await page.locator('#pin').isVisible())
    for(const summary of await page.locator('summary').all()){await summary.click();await bounds()}
    assert.deepEqual(errors,[])
    console.log(width,'px',report.sectors.length,'sectors, centre',pair)
    await page.close()
  }
}finally{await browser.close()}
