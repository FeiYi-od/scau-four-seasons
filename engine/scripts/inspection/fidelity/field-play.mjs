// SPDX-License-Identifier: MIT
// The uninstrumented offline entry should also respond to ordinary controls.
import {launch,cleanShot,wakeControls} from '../../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const [file,out]=process.argv.slice(2)
const url=pathToFileURL(resolve(file)).href
const browser=await launch()
mkdirSync(out)
const errors=[],result=[]
try{
  for(const [width,height,mobile] of [[1344,790,false],[390,844,true],[844,390,true],[320,740,true]]){
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,offline:true})
    page.setDefaultTimeout(40000)
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
    await page.goto(url)
    await page.waitForFunction(()=>window.wushan?.data&&window.chairStudy?.inspect().near>0)
    await wakeControls(page,mobile)
    const start=await page.evaluate(()=>window.wushan.data().state.actor.p)
    assert.ok(Math.hypot(start[0]+1139,start[2]+461.7)<1)
    const covers=await page.evaluate(()=>{
      const r=document.getElementById('review-controls').getBoundingClientRect()
      return ['radar','quick','stick','touch-buttons'].filter(id=>{
        const d=document.getElementById(id).getBoundingClientRect()
        return d.width*d.height>0&&d.left<r.right&&d.right>r.left&&d.top<r.bottom&&d.bottom>r.top
      })
    })
    await cleanShot(page,join(out,width+'-initial.png'))
    assert.deepEqual(covers,[])
    const select=async mode=>{
      const button=page.locator('#review-controls button[value="'+mode+'"]')
      if(mobile)await button.tap()
      else await page.keyboard.press('j')
      await page.waitForFunction(mode=>window.chairStudy.inspect().mode===mode,mode)
    }
    await select('delivered')
    await select('mid')
    await select('auto')
    const touch=mobile?await page.context().newCDPSession(page):null
    if(touch){
      await wakeControls(page,true)
      const b=await page.locator('#stick').boundingBox()
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
        {x:b.x+.5*b.width,y:b.y+.18*b.height,id:1}]})
    }else await page.keyboard.down('w')
    await page.waitForFunction(p=>{
      const q=window.wushan.data().state.actor.p
      return Math.hypot(p[0]-q[0],p[2]-q[2])>1.4
    },start,{timeout:9000})
    if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else await page.keyboard.up('w')
    await cleanShot(page,join(out,width+'-walk.png'))
    await wakeControls(page,mobile)
    if(mobile)await page.locator('#quick [data-action=phone]').tap()
    else await page.keyboard.press('p')
    await page.waitForSelector('#modal:visible')
    assert.ok(await page.locator('#review-controls').isHidden())
    const end=await page.evaluate(()=>window.wushan.data().state.actor.p)
    result.push({width,height,mobile,start,end,travel:Math.hypot(start[0]-end[0],start[2]-end[2])})
    console.log(width,'moved',result.at(-1).travel.toFixed(2))
    await page.close()
    assert.deepEqual(errors,[])
  }
}finally{
  await browser.close()
  writeFileSync(join(out,'play.json'),JSON.stringify({result,errors},null,2))
}
