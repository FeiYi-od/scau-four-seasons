// SPDX-License-Identifier: MIT
// Exercise the standalone HTML built with all four exterior passes.
import {launch} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const br=await launch(),errors=[]
const dest=process.env.QA_OUT||'local/light-table-check'
mkdirSync(dest,{recursive:true})
try{
for(const [name,width,height] of [['desk',1480,958],['phone',390,844],['small',360,715],['wide',844,390],['tablet',1024,768],['narrow',320,640],['laptop',1280,720],['land',667,375],['tab-portrait',820,1180]]){
 const touch=width<930
 const p=await br.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch})
 p.on('pageerror',x=>errors.push(x.message))
 const target=process.argv[2]||'local/light-table/index.html'
 const url=/^https?:\/\//.test(target)?target:pathToFileURL(resolve(target)).href
 p.setDefaultTimeout(6500)
 await p.goto(url,{timeout:40000})
 await p.waitForFunction(()=>document.querySelector('#fresh').naturalWidth>0)
 const clean=async title=>{
   await p.mouse.move(-20,-20)
   await p.evaluate(async()=>{document.activeElement?.blur();await Promise.all([...document.images].map(img=>img.decode()))})
   await p.waitForTimeout(250)
   await p.screenshot({path:dest+'/'+title+'.png',animations:'disabled'})
 }
 const info=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,
   ...['#pane','figure','header'].map(s=>{const b=document.querySelector(s).getBoundingClientRect();return [b.width,b.height].map(Math.round)})])
 console.log(name,JSON.stringify(info))
 await clean(name)
 assert(info[0]<=width&&info[1]<=height+1,'overflow '+name+' '+info)
 const start=await p.locator('#slider').boundingBox()
 const click=async el=>await (touch?el.tap():el.click())
 const md=p.locator('#modes button')
 await click(md.last())
 assert.equal(await p.locator('#slider').inputValue(),'0')
 await click(md.first())
 assert.equal(await p.locator('#slider').inputValue(),'100')
 await click(md.nth(1))
 assert.equal(await p.locator('#slider').inputValue(),'26')
 const y=start.y+start.height/2
 if(touch)await p.touchscreen.tap(start.x+start.width*.715,y)
 else {
   await p.mouse.move(start.x+start.width*.26,y)
   await p.mouse.down()
   await p.mouse.move(start.x+start.width*.715,y,{steps:9})
   await p.mouse.up()
 }
 const end=Number(await p.locator('#slider').inputValue())
 assert(Math.abs(end-72)<6,name+' slider='+end)
 await click(p.locator('.browse button').first())
 assert.equal(await p.locator('.count strong').textContent(),String(await p.locator('nav button').count()))
 await click(p.locator('.browse button').last())
 assert.equal(await p.locator('.count strong').textContent(),'01')
 if(await p.locator('nav').isVisible())await click(p.locator('nav button').nth(9))
 else {await p.locator('#modes button').nth(1).focus();for(let i=0;i<9;i++)await p.keyboard.press('ArrowRight')}
 await click(p.locator('#format button').nth(width<height?0:1))
 await click(p.locator('#expand'))
 if(['desk','phone','wide'].includes(name))await clean('expand-'+name)
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('#expand').getAttribute('aria-pressed'),'false')
 assert.equal(await p.locator('#format button').nth(width<height?0:1).getAttribute('aria-pressed'),'true')
 await p.keyboard.press('ArrowRight')
 assert.equal(await p.locator('.count strong').textContent(),'11')
 assert.deepEqual(errors,[])
 await p.close()
}
}finally{await br.close()}
