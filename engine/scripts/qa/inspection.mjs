// SPDX-License-Identifier: MIT
import {launch,cleanShot} from '../chrome.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const root=resolve(process.argv[2]||'local/inspection/output')
const out=process.env.QA_OUT||join(root,'check')
mkdirSync(out,{recursive:true})
const browser=await launch()
const report=JSON.parse(readFileSync(join(root,'review.json'),'utf8'))
const results=[]
try{
  for(const [width,height] of [[1440,970],[390,844],[834,1100]]){
    const mobile=width<900,errors=[],requests=[]
    const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN',reducedMotion:'reduce'})
    p.setDefaultTimeout(9000)
    p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240))})
    p.on('request',r=>{if(r.url().startsWith('http'))requests.push(r.url())})
    await p.goto(pathToFileURL(join(root,'index.html')).href)
    await p.waitForFunction(()=>document.querySelector('#poster').naturalWidth>0)
    const press=async id=>mobile?await p.locator(id).tap():await p.locator(id).click()
    async function save(suffix){
      const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      assert.equal(overflow,0,'horizontal overflow at '+width)
      await cleanShot(p,join(out,width+'-'+suffix+'.png'))
    }
    await save('opening')
    if(await p.locator('#play:visible').count()){
      await press('#play')
      await p.waitForFunction(()=>document.querySelector('#vid').currentTime>.1)
      await p.evaluate(()=>{const v=document.querySelector('#vid');v.pause();v.currentTime=2.1})
      await p.waitForFunction(()=>document.querySelector('#vid').readyState>=2)
    }
    for(let i=1;i<report.review.length;i++){
      await press('#next')
      assert.equal(await p.innerText('#headline'),report.review[i].title)
      await p.locator('#poster').evaluate(img=>img.decode())
    }
    await press('#prev');await press('#next');await press('#next')
    await press('#source summary')
    assert((await p.innerText('#files')).includes('architecture'))
    const download=p.waitForEvent('download')
    await press('#saveShot')
    assert.equal(JSON.parse(readFileSync(await (await download).path(),'utf8')).review.key,'steps')
    await press('#locate')
    assert((await p.innerText('#focus')).includes('西园'))
    await press('#reset')
    for(let i of [2,3,1]){
      await press('#filters button:nth-child('+(i+1)+')')
      assert.equal(await p.locator('#list button').count(),[0,report.tracks.length,report.clusters.length,report.seams.length][i])
      await press('#list button:nth-child(2)')
      await press('#zoomIn');await press('#zoomOut')
      const dl=p.waitForEvent('download');await press('#export')
      const data=JSON.parse(readFileSync(await (await dl).path(),'utf8'))
      assert.equal(data.layer,i)
      assert.equal(data.meta.source,report.meta.source)
      await press('#reset')
      if(i===2){
        await p.evaluate(()=>document.querySelector('#atlas').scrollIntoView())
        assert(!(await p.innerText('#list')).includes('undefined'))
        await save('atlas')
      }
    }
    await p.locator('#query').fill('田家炳')
    const found=await p.locator('#list button').count()
    assert(found>0)
    await p.locator('#query').fill('!unmatched!')
    assert.equal(await p.locator('#list button').count(),0)
    await press('#reset');await press('#filters button:first-child')
    await p.locator('#district').selectOption({label:'华山'})
    await press('#reset');await press('#list button:nth-child(2)');await press('#show')
    assert.equal(await p.innerText('#headline'),report.review[1].title)
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
    results.push({width,height,found,errors,requests})
    console.log('review',width,height,'ok')
    await p.close()
  }
}finally{await browser.close()}
writeFileSync(join(out,'verified.json'),JSON.stringify(results,null,2)+'\n')
