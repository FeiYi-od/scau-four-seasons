// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {launch} from '../../chrome.mjs'
const folder=process.argv[2],file=join(folder,'comparison.html')
const root=join(folder,process.argv[3]??'views')
mkdirSync(root)
const report={sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),devices:[]}
const browser=await launch()
try{
  for(const [label,width,height,hasTouch] of [['wide',1480,860,false],['short',1080,672,false],['tablet',834,1080,true],['phone',390,844,true]]){
    const page=await browser.newPage({locale:'zh-CN',viewport:{width,height},hasTouch,isMobile:hasTouch,acceptDownloads:true})
    const errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,180));console.error(errors.at(-1))}})
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    await page.context().setOffline(true)
    await page.goto(pathToFileURL(file).href)
    const input=locator=>hasTouch?locator.tap():locator.click()
    const click=selector=>input(page.locator(selector))
    const settle=async()=>{
      await page.mouse.move(-9,-9)
      await page.evaluate(async()=>{
        document.activeElement?.blur()
        await document.fonts.ready
        for(let i=0;i<3;i++)await new Promise(r=>requestAnimationFrame(r))
      })
    }
    async function inspect(){
      await settle()
      const frame=await page.evaluate(()=>{
        const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
        if(!gl||canvas.hidden)throw Error('no WebGL canvas')
        const pixels=new Uint8Array(canvas.width*canvas.height*4)
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        let hash=13,opaque=0
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i+3]>170)opaque++
          hash=(Math.imul(hash,277)+pixels[i]+pixels[i+1]*3+pixels[i+2]*5)|0
        }
        return {width:document.body.scrollWidth,height:document.body.scrollHeight,gl:gl.getError(),hash,opaque,
          tab:document.querySelector('nav [aria-pressed=true]').textContent}
      })
      assert.equal(frame.gl,0)
      assert(frame.width<=width&&frame.opaque>500,label+' '+JSON.stringify(frame))
      assert.deepEqual(errors,[])
      return frame
    }
    const snap=name=>page.screenshot({path:join(root,label+'-'+name+'.png'),fullPage:true})
    const first=await inspect();await snap('start')
    const clicks=[]
    for(let i=0;i<3;i++){
      await input(page.locator('nav button').nth(i))
      const set=new Set()
      for(const sel of ['#mid','#near']){
        await click(sel)
        const shot=await inspect();set.add(shot.hash);clicks.push(shot.hash)
        if(i===1&&sel==='#near')await snap('near')
      }
      if(hasTouch)for(const id of [0,1,2]){
        await click('[data-col="'+id+'"]')
        const shot=await inspect()
        if(id!==2){set.add(shot.hash);clicks.push(shot.hash)}
        else if(i===0)await snap('new')
      }
      assert.equal(set.size,hasTouch?4:2)
    }
    const before=await inspect()
    const r=await page.locator('canvas').boundingBox(),x=r.x+r.width*.49,y=r.y+r.height*.5
    if(hasTouch){
      const cdp=await page.context().newCDPSession(page)
      for(const type of ['touchStart','touchMove','touchEnd']){
        const touchPoints=type==='touchEnd'?[]:[{x:x+(type==='touchMove'?92:0),y}]
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
      }
    }else{
      await page.mouse.move(x,y);await page.mouse.down()
      await page.mouse.move(x+92,y+8,{steps:6});await page.mouse.up()
    }
    const rotated=await inspect();assert.notEqual(rotated.hash,before.hash)
    await click('#reset');assert.equal((await inspect()).hash,before.hash)
    await click('#wire');assert.notEqual((await inspect()).hash,before.hash)
    await click('#method');await settle();await snap('method')
    const [download]=await Promise.all([page.waitForEvent('download'),click('#report')])
    assert.equal(download.suggestedFilename(),'西园桌椅减面对照.json')
    assert.deepEqual(JSON.parse(readFileSync(await download.path())),JSON.parse(readFileSync(join(folder,'metrics.json'))))
    await click('#close')
    report.devices.push({label,width,height,first,clicks,rotated:rotated.hash,errors})
    console.log(label,first.width,first.height,first.opaque,clicks.length)
    await page.close()
  }
  writeFileSync(join(root,'verified.json'),JSON.stringify(report,null,2))
}finally{await browser.close()}
