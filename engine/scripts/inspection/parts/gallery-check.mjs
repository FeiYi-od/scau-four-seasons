// SPDX-License-Identifier: MIT
// End-to-end smoke on the shipped single file, including native touch and
// offline downloads. Runs on the published three-site baseline.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch,cleanShot} from '../../chrome.mjs'
import {safeJSON,verifyCamera,groupViews} from './gallery.mjs'

const [html,output]=process.argv.slice(2)
assert(html&&output,'gallery-check.mjs review.html scratch-output/')
mkdirSync(output)
assert.equal(JSON.parse(safeJSON(['</script>']))[0],'</script>')
assert(!safeJSON('</script>').includes('<'))
assert.throws(()=>groupViews([{site:'a',name:'a-1',variants:['a-1']}],new Map([['a-1',{site:'a'}]])),/repeated/)
assert.throws(()=>verifyCamera({name:'test',pose:{eye:[0,0,0],target:[0,0,1],fov:60}},
  {eye:[0,0,0],q:[0,0,0,1],fov:60}),/Camera mismatch/)
const browser=await launch()
try{
  for(const touch of [false,true]){
    const viewport=touch?{width:390,height:844}:{width:1440,height:935}
    const ctx=await browser.newContext({viewport,offline:true,hasTouch:touch,isMobile:touch,acceptDownloads:true})
    const page=await ctx.newPage(),errors=[]
    const device=touch?'mobile':'desktop'
    const path=n=>join(output,device+'-'+n)
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,256))})
    const go=async sel=>touch?page.tap(sel):page.click(sel)
    const shot=async name=>cleanShot(page,path(name+'.png'))
    const menu=async()=>{if(touch)await go('#menu')}
    const download=async(sel,name)=>{
      const pending=page.waitForEvent('download')
      await go(sel)
      await (await pending).saveAs(path(name+'.json'))
      return JSON.parse(readFileSync(path(name+'.json'),'utf8'))
    }
    page.setDefaultTimeout(8000)
    await page.goto(pathToFileURL(html).href)
    await page.locator('#source').evaluate(img=>img.decode())
    assert(page.url().endsWith('#hs-67'))
    assert.equal(await page.locator('#source').evaluate(n=>n.naturalWidth),1920)
    assert(await page.evaluate(()=>document.body.scrollWidth===innerWidth))
    await shot('start')
    const rect=await page.locator('#split').boundingBox()
    assert(rect)
    const y=rect.y+rect.height*.66
    if(touch){
      const cdp=await ctx.newCDPSession(page)
      for(let i=0;i<=8;i++){
        const type=i===0?'touchStart':i===8?'touchEnd':'touchMove'
        const touchPoints=i===8?[]:[{x:rect.x+rect.width*(.5+.05*i),y}]
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
      }
      await cdp.detach()
    }else{
      await page.mouse.move(rect.x+rect.width*.5,y)
      await page.mouse.down()
      await page.mouse.move(rect.x+rect.width*.85,y,{steps:10})
      await page.mouse.up()
    }
    const split=Number(await page.inputValue('#split'))
    assert(split>77&&split<94,'Drag '+split)
    for(const mode of ['source','wsp','live','split']){
      await go('[data-mode="'+mode+'"]:is(button)')
      assert.equal(await page.getAttribute('#stage','data-mode'),mode)
    }
    await go('#preview')
    assert(await page.locator('#zoom[open] #live').isVisible())
    await go('#expand')
    await page.locator('#viewerDock #viewer').waitFor()
    await go('#detail')
    assert((await page.innerText('#panelBody')).includes('site-mesh/hs.json [1720]'))
    await go('#close')
    await go('#comment')
    await page.selectOption('#choice','fix')
    await page.fill('#note','轮胎与坐垫 <复核> '+device)
    await go('#panelBody .primary')
    await page.reload()
    await page.locator('#source').waitFor()
    assert.equal(await page.innerText('#nNotes'),'1')
    await menu()
    await go('[data-site=xy]')
    await go('[data-group=xy-89]')
    await go('[data-id=xy-90]:is(button)')
    assert(page.url().endsWith('#xy-90'))
    await menu()
    await page.selectOption('#filter','isolated')
    await page.fill('#search','XY-55')
    await go('[data-group=xy-55]')
    assert(page.url().endsWith('#xy-55'))
    assert.equal(await page.getAttribute('#source','src'),null)
    assert(!await page.locator('#split').isVisible())
    assert((await page.innerText('#diagnosis')).includes('624'))
    await shot('isolated')
    await go('#export')
    const one=await download('#panelBody .primary','opinion')
    assert.equal(one.records.length,2)
    const bicycle=one.records.find(r=>r.id==='hs-67')
    assert.equal(bicycle.opinion.text,'轮胎与坐垫 <复核> '+device)
    assert.equal(bicycle.comparison.pages[0].page,'c2b4d1679051a357')
    assert.equal(bicycle.foot.status,'standing')
    assert.equal(bicycle.origin.object,1720)
    assert.equal(one.records.find(r=>r.id==='xy-55').comparison,null)
    assert.equal(one.provenance.method.route,'untested')
    const all=await download('#panelBody button:last-child','all')
    assert.equal(all.records.length,145)
    assert.equal(all.records.filter(r=>r.comparison).length,144)
    assert(!JSON.stringify(all).includes('/Users/'))
    if(!touch){
      const decoded=await page.evaluate(async()=>{
        const images=document.querySelectorAll('script[type="application/octet-stream"]')
        for(const item of images){
          const img=new Image()
          img.src=item.textContent
          await img.decode()
          if(!img.naturalHeight)throw Error(item.id)
          img.removeAttribute('src')
        }
        return images.length
      })
      assert.equal(decoded,289)
    }
    assert.deepEqual(errors,[])
    await ctx.close()
    console.log(device,'offline OK',split+'%',all.records.length,'records')
  }
}finally{await browser.close()}
