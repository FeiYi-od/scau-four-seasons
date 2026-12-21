// SPDX-License-Identifier: MIT
// Exercise the optional art-shelf companion through the same keyboard and
// download paths used by contributors. No web server or user profile.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch,cleanShot} from '../../chrome.mjs'

const [folder,out]=process.argv.slice(2)
if(!folder||!out)throw Error('part-check.mjs ART_WITH_PARTS NEW_DIR')
mkdirSync(out)
const {items}=JSON.parse(readFileSync(join(folder,'web/components/components.json'),'utf8'))
const first=items[0]
const audit=[]
const browser=await launch()
try{
  for(const [name,width,height,web] of [['desktop',1440,970,false],['phone',390,844,false],['web',1280,900,true],['narrow',320,720,true]]){
    const errors=[],small=width<500
    const page=await browser.newPage({viewport:{width,height},hasTouch:small,isMobile:small,
      offline:true,serviceWorkers:'block',reducedMotion:small?'reduce':'no-preference',colorScheme:web?'dark':'light'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
    const snap=async title=>cleanShot(page,join(out,name+'-'+title+'.png'))
    const check=async()=>{
      const fail=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
        'dialog[open],button,input,select,a,.data,.facts,.tile,.row,#facts,.intro,.buttons,.meta')].filter(e=>
          e.clientWidth>0&&e.scrollWidth>e.clientWidth+1&&!(e instanceof HTMLInputElement)).map(e=>e.tagName+':'+e.id+'.'+e.className))
      assert.deepEqual(fail,[],name+' overflow '+fail)
    }
    const openFirst=async()=>{
      await page.locator('.tile').first().focus()
      await page.keyboard.press('Enter')
      await page.waitForSelector('#item[open]')
      assert.equal(await page.locator('#name').textContent(),first.label)
      assert.ok(await page.locator('#item .row button').evaluate(b=>b===document.activeElement))
    }
    await page.goto(pathToFileURL(resolve(folder,web?'web/index.html':'五山校园美术库.html')).href)
    await page.locator('a.part-link').click()
    await page.waitForSelector('.tile')
    assert.equal(await page.locator('.tile').count(),items.length)
    assert.equal(await page.locator('[id^="part-"]').count(),web?0:items.length+items.filter(x=>x.grove).length)
    await page.evaluate(async()=>Promise.all([...document.querySelectorAll('.tile img')].map(i=>{i.loading='eager';return i.decode()})))
    await check()
    await snap('grid')
    const tree=await page.locator('main').ariaSnapshot()
    assert.ok(tree.includes('构件排序')&&tree.includes(first.label)&&tree.includes('搜索构件'))
    await page.getByRole('button',{name:'使用方法'}).click()
    await check()
    await page.keyboard.press('Escape')
    await page.locator('#search').fill('no-match-不存在')
    await check()
    await page.getByRole('button',{name:'清除筛选'}).click()
    await page.locator('#search').fill(first.key)
    assert.ok(await page.locator('.tile[data-key="'+first.key+'"]').isVisible())
    await page.locator('#search').fill('')
    await page.locator('nav button').last().click()
    await page.selectOption('#sort','faces')
    assert.ok(await page.locator('.tile').count()>0)
    await page.locator('nav button').first().click()
    await page.selectOption('#sort','gallery')
    await openFirst()
    await check()
    await snap('detail')
    if(!web){
      await page.locator('#look').click()
      await page.waitForSelector('#camera button',{timeout:8000})
      await page.keyboard.press('Enter')
      await page.getByRole('button',{name:'放大'}).click()
      await check()
      await snap('viewer')
      await page.getByRole('button',{name:'还原视角'}).click()
    }
    const downloading=page.waitForEvent('download')
    await page.locator('.buttons button').first().evaluate((b,w)=>{if(w)b.parentElement.lastChild.click();else b.click()},web)
    const bytes=readFileSync(await (await downloading).path())
    if(web)assert.equal(JSON.parse(bytes).key,first.key)
    else assert.equal(createHash('sha256').update(bytes).digest('hex'),first.sha256)
    await page.locator('summary').click()
    await check()
    await page.keyboard.press('Escape')
    await page.waitForSelector('#item',{state:'hidden'})
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.key),first.key)
    const treeRow=items.find(x=>x.grove)
    if(treeRow){
      await page.locator('#search').fill('轻量')
      assert.equal(await page.locator('.tile').count(),items.filter(x=>x.grove).length)
      await page.locator('.tile[data-key="'+treeRow.key+'"]').click()
      assert.equal(await page.locator('#id').textContent(),treeRow.grove.key)
      await check()
      await snap('grove')
      if(!web){
        await page.locator('#look').click()
        await page.waitForSelector('#camera button',{timeout:8000})
        const pending=page.waitForEvent('download')
        await page.locator('.buttons button').first().click()
        const asset=await pending
        assert.equal(asset.suggestedFilename(),treeRow.grove.key+'.glb')
        const model=readFileSync(await asset.path())
        assert.equal(createHash('sha256').update(model).digest('hex'),treeRow.grove.sha256)
      }
      for(const [index,r] of [[0,treeRow],[1,treeRow.grove]]){
        const option=page.locator('#level button').nth(index)
        if(small)await option.tap()
        else await option.click()
        assert.equal(await option.getAttribute('aria-pressed'),'true')
        assert.equal(await page.locator('#id').textContent(),r.key)
        if(!web)await page.waitForSelector('#camera button',{timeout:10000})
        await check()
      }
      await page.keyboard.press('Escape')
      await page.locator('#search').fill('')
    }
    await page.evaluate(()=>{document.documentElement.dir='rtl';document.documentElement.style.fontSize='200%'})
    await check()
    await openFirst()
    await check()
    await page.keyboard.press('Escape')
    assert.deepEqual(errors,[])
    audit.push({name,width,height,web,parts:items.length,bytes:bytes.length,errors})
    await page.close()
  }
}finally{await browser.close()}
writeFileSync(join(out,'report.json'),JSON.stringify(audit,null,2)+'\n')
console.log('Verified component directory',audit.length,'viewports',items.length,'parts')
