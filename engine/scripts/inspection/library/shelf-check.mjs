// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch,cleanShot} from '../../chrome.mjs'

const [shelf,output]=process.argv.slice(2)
if(!shelf||!output)throw Error('shelf-check.mjs <export folder> <new QA output>')
const catalogue=JSON.parse(await readFile(join(shelf,'美术资源索引.json'),'utf8'))
const files=JSON.parse(await readFile(join(shelf,'全项目文件表.json'),'utf8'))
const file=pathToFileURL(resolve(shelf,'五山校园美术库.html')).href
assert.deepEqual(catalogue.issues,[],'Stale catalogue dependencies')
const expected=catalogue.rows.filter(r=>['model','tree','cover','finish','apron','flight'].includes(r.kind)&&r.id!=='floor.authored').map(r=>r.id).sort()
const digest=body=>createHash('sha256').update(body).digest('hex')
await mkdir(output,{recursive:false})
const browser=await launch()
try{
  for(const [mode,width,height] of [['desktop',1460,930],['mobile',390,844]]){
    const phone=mode==='mobile'
    const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,
      serviceWorkers:'block',offline:true,acceptDownloads:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External '+r.url())})
    page.setDefaultTimeout(6000)
    const click=selector=>phone?page.locator(selector).tap():page.locator(selector).click()
    const shot=async name=>{
      await page.evaluate(()=>Promise.all([...document.images].filter(im=>im.getBoundingClientRect().top<innerHeight).map(im=>im.decode())))
      await cleanShot(page,join(output,mode+'-'+name+'.png'))
    }
    const select=async key=>phone?page.selectOption('#mobile',key):click('nav button:has-text("'+key+'")')
    await page.goto(file)
    // These three exports travel together. Two revisions can have identical counts.
    const bundle=await page.evaluate(()=>[JSON.stringify(data),JSON.stringify(files),Object.keys(photos).sort()])
    assert.equal(digest(bundle[0]),digest(JSON.stringify(catalogue)),'HTML and campus index differ')
    assert.equal(digest(bundle[1]),digest(JSON.stringify(files)),'HTML and file inventory differ')
    assert.deepEqual(bundle[2],expected,'Missing or unexpected previews')
    const results=page.locator('#grid button[data-id]')
    assert.equal(await results.count(),catalogue.rows.length)
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    await shot('home')
    await page.fill('#search','启林南 37')
    await click('#grid [data-id="model.qilin37"]')
    assert.match(await page.textContent('#detail'),/qilin_south_37_miniscene\.blend/)
    await shot('model')
    await click('#detail [data-id="apron.q37"]')
    await click('#detail [data-id="path.stone"]')
    assert.match(await page.textContent('#detail'),/landscape-kit\.json/)
    await click('#back')
    assert.equal(await page.innerText('#detail .id'),'apron.q37')
    await click('.remove')
    await page.fill('#search','不存在的素材~')
    await click('#empty button:last-child')
    await select(phone?'tree':'树木')
    assert.equal(await results.count(),catalogue.counts.tree)
    await page.selectOption('#sort','usage')
    await shot('trees')
    await click('#export')
    const [download]=await Promise.all([page.waitForEvent('download'),click('#detail .solid')])
    const selected=JSON.parse(await readFile(await download.path(),'utf8'))
    assert.equal(selected.rows.length,catalogue.counts.tree)
    assert.ok(selected.rows.every(row=>row.kind==='tree'))
    await page.keyboard.press('Escape')
    await select(phone?'file':'全项目文件')
    assert.equal(await results.count(),files.assets.length)
    const id=catalogue.rows.find(r=>r.id==='model.qilin37').files[0].id
    await page.fill('#search',id)
    assert.equal(await results.count(),1)
    await click('#grid [data-id]')
    await click('#detail [data-id="model.qilin37"]')
    await click('.remove')
    await page.fill('#search','blender/south-linfeng.json.gz')
    assert.equal(await results.count(),1)
    await click('#grid [data-id]')
    await click('#detail [data-id="model.linfeng"]')
    assert.match(await page.textContent('#detail'),/同源 Blender 调查/)
    assert.match(await page.textContent('#detail'),/districts\/south-linfeng\.json\.gz/)
    await shot('sources')
    await click('.remove')
    await click('#brand')
    // Render every detail at both sizes. Check decoded previews and
    // overflowing metadata even for layers that have no thumbnail.
    const bad=await page.evaluate(async()=>{
      const failed=[]
      for(const b of document.querySelectorAll('#grid [data-id]')){
        b.click()
        const d=document.querySelector('#detail')
        const im=d.querySelector('figure img')
        if(photos[b.dataset.id]&&!im)failed.push(b.dataset.id)
        if(im)await im.decode()
        if(!d.querySelector('#title')||d.scrollWidth>d.clientWidth+1)failed.push(b.dataset.id)
        document.querySelector('.remove').click()
      }
      return failed
    })
    assert.deepEqual(bad,[])
    assert.deepEqual(errors,[])
    console.log(mode,catalogue.rows.length,'details, search, usage links, file ID and JSON download OK')
    await page.close()
  }
}finally{await browser.close()}
